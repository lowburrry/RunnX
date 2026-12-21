/**
 * Cloud sync: the device stays the source of truth (it works offline), and
 * every change is mirrored to Supabase. On a fresh install for a signed-in
 * runner, the saved state is pulled back down.
 *
 * Tables: profiles, plans, planned_workouts, runs (see supabase/migrations).
 * Row-level security limits each runner to their own rows.
 */
import type { FinishedRun, Goal, Plan, PlannedWorkout, Quest, Runner } from '@/domain/types';

import { supabase } from './supabase';

export type SyncStatus = 'off' | 'connecting' | 'syncing' | 'synced' | 'error';

/** The part of the app state that is stored in the cloud. */
export interface CloudState {
  runner: Runner;
  goal: Goal;
  plan: Plan | null;
  runs: FinishedRun[];
  quests: Quest[];
  pausedWeeks: number[];
}

/** Signs in (anonymously the first time) and returns the user id. */
export async function ensureUser(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: anon, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return anon.user?.id ?? null;
}

const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

function workoutRow(userId: string, planId: string, w: PlannedWorkout) {
  return {
    user_id: userId,
    id: w.id,
    plan_id: planId,
    week_index: w.weekIndex,
    date: w.date,
    type: w.type,
    title: w.title,
    purpose: w.purpose,
    range: w.range,
    steps: w.steps,
    sync_status: w.syncStatus,
    finished_run_id: w.finishedRunId ?? null,
    moved_from: w.movedFrom ?? null,
    swapped_from: w.swappedFrom ?? null,
  };
}

function runRow(userId: string, r: FinishedRun) {
  return {
    user_id: userId,
    id: r.id,
    source: r.source,
    date: r.date,
    distance_km: r.distanceKm,
    duration_min: r.durationMin,
    avg_pace_sec_per_km: Math.round(r.avgPaceSecPerKm),
    avg_hr: r.avgHr ?? null,
    effort: r.effort ?? null,
    planned_workout_id: r.plannedWorkoutId ?? null,
    xp: r.xp,
    demo: !!r.demo,
  };
}

/** Mirrors the state to Supabase: upserts what's there, deletes what's gone. */
export async function pushState(userId: string, s: CloudState): Promise<void> {
  if (!supabase) return;
  const { runner, goal, plan } = s;
  fail(
    (
      await supabase.from('profiles').upsert({
        id: userId,
        name: runner.name,
        mode: runner.mode,
        experience: runner.experience,
        can_jog10: runner.canJog10,
        xp: runner.xp,
        protectors: runner.protectors,
        watches: runner.watches,
        reminders: runner.reminders,
        injury_paused: runner.injuryPaused,
        goal,
        quests: s.quests,
        paused_weeks: s.pausedWeeks,
      })
    ).error,
  );

  if (plan) {
    fail((await supabase.from('plans').update({ is_current: false }).eq('user_id', userId).neq('id', plan.id)).error);
    fail(
      (
        await supabase.from('plans').upsert({
          user_id: userId,
          id: plan.id,
          source: plan.source,
          start_date: plan.startDate,
          phases: plan.phases,
          weeks: plan.weeks,
          is_current: true,
        })
      ).error,
    );
    const rows = plan.workouts.map((w) => workoutRow(userId, plan.id, w));
    if (rows.length) fail((await supabase.from('planned_workouts').upsert(rows)).error);
    const { data: existing, error } = await supabase.from('planned_workouts').select('id').eq('user_id', userId).eq('plan_id', plan.id);
    fail(error);
    const keep = new Set(plan.workouts.map((w) => w.id));
    const gone = (existing ?? []).map((r) => r.id as string).filter((id) => !keep.has(id));
    if (gone.length) fail((await supabase.from('planned_workouts').delete().eq('user_id', userId).in('id', gone)).error);
  }

  if (s.runs.length) fail((await supabase.from('runs').upsert(s.runs.map((r) => runRow(userId, r)))).error);
}

/** Loads the runner's saved state, or null if they have none yet. */
export async function pullState(userId: string): Promise<CloudState | null> {
  if (!supabase) return null;
  const { data: p, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  fail(error);
  if (!p) return null;

  const { data: planRow, error: e2 } = await supabase.from('plans').select('*').eq('user_id', userId).eq('is_current', true).maybeSingle();
  fail(e2);
  let plan: Plan | null = null;
  if (planRow) {
    const { data: ws, error: e3 } = await supabase.from('planned_workouts').select('*').eq('user_id', userId).eq('plan_id', planRow.id).order('date');
    fail(e3);
    plan = {
      id: planRow.id,
      source: planRow.source,
      startDate: planRow.start_date,
      phases: planRow.phases,
      weeks: planRow.weeks,
      workouts: (ws ?? []).map((w) => ({
        id: w.id,
        weekIndex: w.week_index,
        date: w.date,
        type: w.type,
        title: w.title,
        purpose: w.purpose,
        range: w.range,
        steps: w.steps,
        syncStatus: w.sync_status,
        finishedRunId: w.finished_run_id ?? undefined,
        movedFrom: w.moved_from ?? undefined,
        swappedFrom: w.swapped_from ?? undefined,
      })),
    };
  }

  const { data: rs, error: e4 } = await supabase.from('runs').select('*').eq('user_id', userId).order('date');
  fail(e4);
  return {
    runner: {
      name: p.name,
      mode: p.mode,
      experience: p.experience,
      canJog10: p.can_jog10,
      xp: p.xp,
      protectors: p.protectors,
      watches: p.watches,
      reminders: !!p.reminders,
      injuryPaused: p.injury_paused,
    },
    goal: p.goal,
    plan,
    quests: p.quests ?? [],
    pausedWeeks: p.paused_weeks ?? [],
    runs: (rs ?? []).map((r) => ({
      id: r.id,
      source: r.source,
      date: r.date,
      distanceKm: Number(r.distance_km),
      durationMin: Number(r.duration_min),
      avgPaceSecPerKm: r.avg_pace_sec_per_km,
      avgHr: r.avg_hr ?? undefined,
      effort: r.effort ?? undefined,
      plannedWorkoutId: r.planned_workout_id ?? undefined,
      xp: r.xp,
      demo: r.demo || undefined,
    })),
  };
}

/** "Start over": removes the runner's saved data. */
export async function clearState(userId: string): Promise<void> {
  if (!supabase) return;
  fail((await supabase.from('runs').delete().eq('user_id', userId)).error);
  fail((await supabase.from('plans').delete().eq('user_id', userId)).error);
  fail((await supabase.from('profiles').delete().eq('id', userId)).error);
}
