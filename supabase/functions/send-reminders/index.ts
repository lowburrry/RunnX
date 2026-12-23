// @ts-nocheck This file runs on Deno, outside the app's TypeScript setup.
/**
 * Sends reminders. Two callers:
 *   the schedule (secret key)  goes through every runner and sends what's due
 *   a signed-in runner         gets one test nudge on their own device
 * Who gets what is decided in ../_shared/reminders.ts. Setup is in README.md.
 */
// eslint-disable-next-line import/no-unresolved -- Resolved by this function's Deno import map.
import { withSupabase } from '@supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';
// eslint-disable-next-line import/no-unresolved -- Resolved by this function's Deno import map.
import webpush from 'web-push';

import { decideReminder, mayBeDue, type ReminderInput, type ReminderLog } from '../_shared/reminders.ts';

interface Device {
  endpoint: string;
  user_id: string;
  p256dh: string;
  auth: string;
}

interface Settings {
  user_id: string;
  time_zone: string;
  run_day: boolean;
  streak: boolean;
  quiet_until: number;
  last_seen_at: string;
  created_at: string;
}

type Training = Pick<ReminderInput, 'habit' | 'plan' | 'runs' | 'paused' | 'pausedWeeks' | 'beginner'> & { savedAt: string };

/** The parts of a saved app state that reminders need. */
interface StateRow {
  user_id: string;
  updated_at: string;
  runner: { mode: string; onBeginnerPath?: boolean; injuryPaused?: boolean } | null;
  habit: Training['habit'] | null;
  weeks: NonNullable<Training['plan']>['weeks'] | null;
  workouts: NonNullable<Training['plan']>['workouts'] | null;
  runs: Training['runs'] | null;
  paused: number[] | null;
}

const PAGE = 500;
const BATCH = 25;
/** A nudge that can't be delivered within the hour is out of date. */
const TTL_SECONDS = 3600;
const LOG_DAYS = 35;

/** Addresses come from the browser, so only real push services are ever called. */
const PUSH_HOSTS = ['googleapis.com', 'push.apple.com', 'push.services.mozilla.com', 'notify.windows.com'];
const isPushService = (endpoint: string) => {
  const { protocol, hostname } = new URL(endpoint);
  return protocol === 'https:' && PUSH_HOSTS.some((h) => hostname.endsWith(`.${h}`));
};

const isMissingTable = (error: { code?: string } | null) => error?.code === 'PGRST205' || error?.code === '42P01';

function must<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/** Sends to one device. False when it didn't get through; devices that are gone are removed. */
async function push(db: SupabaseClient, device: Device, message: { title: string; body: string; kind: string }): Promise<boolean> {
  try {
    if (!isPushService(device.endpoint)) return false;
    const request = await webpush.generateRequestDetails(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(message),
      { TTL: TTL_SECONDS, vapidDetails: { subject: env('VAPID_SUBJECT'), publicKey: env('VAPID_PUBLIC_KEY'), privateKey: env('VAPID_PRIVATE_KEY') } },
    );
    const response = await fetch(request.endpoint, { method: 'POST', headers: request.headers, body: request.body, redirect: 'error', signal: AbortSignal.timeout(10_000) });
    await response.body?.cancel();
    if (response.status === 404 || response.status === 410) must(await db.from('push_devices').delete().eq('endpoint', device.endpoint));
    else if (!response.ok) console.error('Push service answered', response.status);
    return response.ok;
  } catch (error) {
    console.error('Push failed:', error instanceof Error ? error.message : error);
    return false;
  }
}

/** Each runner's plan and runs, from runner_state or, where that table is missing, the older tables. */
async function loadTraining(db: SupabaseClient, users: string[]): Promise<Map<string, Training>> {
  const found = new Map<string, Training>();
  const states = await db
    .from('runner_state')
    .select('user_id, updated_at, runner:state->runner, habit:state->goal->habit, weeks:state->plan->weeks, workouts:state->plan->workouts, runs:state->runs, paused:state->pausedWeeks')
    .in('user_id', users);
  if (states.error && !isMissingTable(states.error)) throw new Error(states.error.message);
  for (const s of (states.data ?? []) as unknown as StateRow[]) {
    if (!s.runner || !s.habit || !s.weeks) continue;
    found.set(s.user_id, {
      habit: s.habit,
      plan: { weeks: s.weeks, workouts: s.workouts ?? [] },
      runs: s.runs ?? [],
      paused: !!s.runner.injuryPaused,
      pausedWeeks: s.paused ?? [],
      beginner: s.runner.onBeginnerPath ?? s.runner.mode === 'beginner',
      savedAt: s.updated_at,
    });
  }

  if (!states.error) return found;
  for (const id of users) {
    const [profile, plan, runs] = await Promise.all([
      db.from('profiles').select('mode, injury_paused, goal, paused_weeks, updated_at').eq('id', id).maybeSingle().then(must),
      db.from('plans').select('id, weeks').eq('user_id', id).eq('is_current', true).maybeSingle().then(must),
      db.from('runs').select('date, demo').eq('user_id', id).then(must),
    ]);
    if (!profile || !plan) continue;
    const workouts = must(await db.from('planned_workouts').select('date, type, finished_run_id').eq('user_id', id).eq('plan_id', plan.id));
    found.set(id, {
      habit: profile.goal.habit,
      plan: { weeks: plan.weeks, workouts: workouts.map((w) => ({ date: w.date, type: w.type, finishedRunId: w.finished_run_id ?? undefined })) },
      runs,
      paused: profile.injury_paused,
      pausedWeeks: profile.paused_weeks ?? [],
      beginner: profile.mode === 'beginner',
      savedAt: profile.updated_at,
    });
  }
  return found;
}

async function remind(db: SupabaseClient, settings: Settings, training: Training, log: ReminderLog[], devices: Device[], now: Date): Promise<boolean> {
  const reminder = decideReminder({
    ...training,
    now,
    timeZone: settings.time_zone,
    settings: { runDay: settings.run_day, streak: settings.streak, quietUntil: settings.quiet_until },
    lastSeen: new Date(Math.max(Date.parse(settings.last_seen_at), Date.parse(training.savedAt))),
    since: new Date(settings.created_at),
    log,
    seed: settings.user_id,
  });
  if (!reminder) return false;

  // Written before sending, so two overlapping checks can never both send.
  const entry = { user_id: settings.user_id, date: reminder.date };
  const claim = await db.from('reminder_log').insert({ ...entry, kind: reminder.kind, line: reminder.line });
  if (claim.error?.code === '23505') return false;
  must(claim);
  const results = await Promise.all(devices.map((d) => push(db, d, { title: reminder.title, body: reminder.body, kind: reminder.kind })));
  if (results.some(Boolean)) return true;
  must(await db.from('reminder_log').delete().match(entry));
  return false;
}

async function sendDue(db: SupabaseClient, now: Date) {
  let sent = 0;
  let failed = 0;
  for (let from = 0; ; from += PAGE) {
    const page: Settings[] = must(
      await db.from('reminder_settings').select('*').or('run_day.eq.true,streak.eq.true').order('user_id').range(from, from + PAGE - 1),
    );
    const due = page.filter((s) => {
      try {
        return mayBeDue(now, s.time_zone, s.quiet_until);
      } catch {
        return false;
      }
    });
    for (let n = 0; n < due.length; n += BATCH) {
      const group = due.slice(n, n + BATCH);
      const devices: Device[] = must(await db.from('push_devices').select('*').in('user_id', group.map((s) => s.user_id)));
      const reachable = group.filter((s) => devices.some((d) => d.user_id === s.user_id));
      if (reachable.length === 0) continue;
      const ids = reachable.map((s) => s.user_id);
      const since = new Date(now.getTime() - LOG_DAYS * 86400000).toISOString().slice(0, 10);
      const [training, log] = await Promise.all([
        loadTraining(db, ids),
        db.from('reminder_log').select('user_id, date, kind, line').in('user_id', ids).gte('date', since).then(must),
      ]);
      const results = await Promise.allSettled(
        reachable.map((s) => {
          const mine = training.get(s.user_id);
          return mine ? remind(db, s, mine, log.filter((e) => e.user_id === s.user_id), devices.filter((d) => d.user_id === s.user_id), now) : false;
        }),
      );
      for (const r of results) {
        if (r.status === 'rejected') {
          failed++;
          console.error('Reminder failed:', r.reason);
        } else if (r.value) sent++;
      }
    }
    if (page.length < PAGE) break;
  }
  must(await db.from('reminder_sender').upsert({ id: true, last_run_at: now.toISOString() }));
  return { sent, failed };
}

async function sendTest(db: SupabaseClient, userId: string, endpoint: unknown) {
  const devices: Device[] = must(await db.from('push_devices').select('*').eq('user_id', userId).eq('endpoint', String(endpoint)));
  const message = { title: 'Nudges are working', body: 'This is what a run-day nudge looks like.', kind: 'test' };
  return { sent: devices.length > 0 && (await push(db, devices[0], message)) };
}

export default {
  fetch: withSupabase({ auth: ['secret', 'user'] }, async (request, ctx) => {
    // Without these nothing can be sent, and the app must not think the sender is alive.
    for (const name of ['VAPID_SUBJECT', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY']) env(name);
    if (ctx.authMode === 'secret') return Response.json(await sendDue(ctx.supabaseAdmin, new Date()));
    const { endpoint } = await request.json().catch(() => ({}));
    return Response.json(await sendTest(ctx.supabaseAdmin, ctx.userClaims!.id, endpoint));
  }),
};
