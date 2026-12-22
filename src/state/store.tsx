/**
 * App state: one reducer over the core building blocks, saved on the device
 * and synced to Supabase (see ./cloud.ts). Screens only use the hooks.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { addDays, mondayOf, todayISO } from '@/domain/dates';
import { computeStreak, levelFor, matchRun, weekCap, protectorsEarned, unlockedStage, weekResults, xpForRun, type XpBreakdown } from '@/domain/habitEngine';
import { addWorkout, copyWeek, createBlock, defaultRange, moveWorkout, removeWorkout, resizeWorkout, swapWorkout, type VariantPick } from '@/domain/planEngine';
import { profileFromPlacement, updateProfile, type AbilityProfile, type RunSample } from '@/domain/abilityEngine';
import { applySync } from '@/domain/syncEngine';
import { accountEmail, supabase } from '@/lib/supabase';
import type { CloudState } from '@/data/cloudSync';
import { loadCloud, saveCloud, type SyncStatus } from '@/state/cloud';
import { switchReviewOwner } from '@/state/raceReviews';
import type { FinishedRun, Friend, Goal, LeagueMember, Plan, Quest, Range, Runner, RunnerMode, RunSource, WatchBrand, WorkoutType } from '@/domain/types';

export interface OnboardingAnswers {
  name: string;
  why: Goal['why'];
  experience: Runner['experience'];
  /** Level decided from the answers below; runners can't change it later. */
  mode?: RunnerMode;
  levelReason?: string;
  weeklyKm: number;
  runsPerWeekNow: number;
  longestRecentKm?: number;
  canJog10: boolean;
  injury: boolean;
  runsPerWeek: number;
  days: number[];
  time: Goal['habit']['time'];
  race?: Goal['race'];
  watches: WatchBrand[];
  reminders: boolean;
  /** The runner's own first week: which run on which weekday (0 = Monday). */
  firstWeek: { day: number; type: WorkoutType; range?: Range; variant?: VariantPick }[];
}

export interface RunResult {
  runId: string;
  workoutId?: string;
  xp: XpBreakdown;
  levelBefore: number;
  levelAfter: number;
  weekDone: number;
  weekTarget: number;
  weekJustKept: boolean;
  streak: number;
}

interface State {
  version: 1;
  onboarded: boolean;
  runner: Runner;
  goal: Goal;
  plan: Plan | null;
  runs: FinishedRun[];
  quests: Quest[];
  friends: Friend[];
  league: LeagueMember[];
  pausedWeeks: number[];
  /** Workouts the runner made themselves, by category. */
  customWorkouts: CustomWorkout[];
  /** Extra distances (km) to track personal bests for, besides the standard ones. */
  prDistances: number[];
  /** RunnX's memory of the runner's ability, recalibrated from every run. */
  profile: AbilityProfile | null;
  lastResult?: RunResult;
}

/** Finished runs as the ability engine reads them. */
export function runSamples(runs: FinishedRun[], plan: Plan | null): RunSample[] {
  return runs.map((r) => ({
    date: r.date,
    distanceKm: r.distanceKm,
    durationMin: r.durationMin,
    avgHr: r.avgHr,
    maxHr: r.maxHr,
    cadence: r.cadence,
    effort: r.effort,
    isRace: r.isRace,
    workoutType: plan?.workouts.find((w) => w.id === r.plannedWorkoutId)?.type,
  }));
}

export interface CustomWorkout extends VariantPick {
  type: WorkoutType;
}

type Action =
  | { type: 'hydrate'; state: State }
  | { type: 'onboard'; answers: OnboardingAnswers }
  | { type: 'finishRun'; workoutId?: string; distanceKm: number; durationMin: number; source: RunSource; showUp?: boolean }
  | { type: 'rateEffort'; runId: string; effort: number }
  | { type: 'move'; id: string; date: string }
  | { type: 'addRun'; weekIndex: number; date: string; workoutType: WorkoutType; range?: Range; variant?: VariantPick }
  | { type: 'resize'; id: string; range: Range }
  | { type: 'removeRun'; id: string }
  | { type: 'copyWeek'; from: number; to: number }
  | { type: 'swap'; id: string; to: WorkoutType }
  | { type: 'saveCustomWorkout'; workout: CustomWorkout }
  | { type: 'removeCustomWorkout'; id: string }
  | { type: 'addPrDistance'; km: number }
  | { type: 'removePrDistance'; km: number }
  | { type: 'toggleWatch'; brand: WatchBrand }
  | { type: 'setReminders'; on: boolean }
  | { type: 'toggleInjuryPause' }
  | { type: 'questTick'; id: string }
  | { type: 'reset' };

const STORAGE_KEY = 'runnx/state/v1';
/** When the local copy last changed (device clock), to decide which copy is newer. */
const CHANGED_KEY = 'runnx/state/v1/changedAt';
const OWNER_KEY = 'runnx/state/v1/owner';
const CLOUD_SAVE_DELAY_MS = 1500;

const initialState: State = {
  version: 1,
  onboarded: false,
  runner: { name: 'Runner', mode: 'beginner', experience: 'none', canJog10: false, xp: 0, protectors: 0, watches: [], reminders: false, injuryPaused: false },
  goal: { why: 'habit', habit: { runsPerWeek: 3, days: [1, 3, 6], time: 'evening' } },
  plan: null,
  runs: [],
  quests: [],
  friends: [],
  league: [],
  pausedWeeks: [],
  customWorkouts: [],
  prDistances: [],
  profile: null,
};

function modeFor(a: OnboardingAnswers): RunnerMode {
  if (a.mode) return a.mode;
  if (a.experience === 'none') return 'beginner';
  if (a.experience === 'some') return 'improver';
  return 'self-planner';
}

function starterQuests(watches: WatchBrand[]): Quest[] {
  return [
    { id: 'plan', title: 'Plan next week before Sunday', icon: 'create', progress: 0, goal: 1, xp: 10 },
    { id: 'week', title: 'Run on all your planned days', icon: 'calendar', progress: 0, goal: 3, xp: 15 },
    { id: 'effort', title: 'Rate your effort after a run', icon: 'happy', progress: 0, goal: 1, xp: 5 },
    { id: 'move', title: 'Move a run using the check-in', icon: 'swap-horizontal', progress: 0, goal: 1, xp: 5 },
    { id: 'watch', title: 'Connect your watch', icon: 'watch', progress: watches.length ? 1 : 0, goal: 1, xp: 10 },
  ];
}

const FRIENDS: Friend[] = [
  { id: 'f1', name: 'Maya', color: '#A855F7', goal: 4, doneThisWeek: 2, sharedStreak: 6 },
  { id: 'f2', name: 'Jonas', color: '#0EA5E9', goal: 2, doneThisWeek: 0, sharedStreak: 3 },
];

function league(name: string): LeagueMember[] {
  const others = [
    ['Aisha', '#F59E0B', 100], ['Leo', '#22C55E', 100], ['Priya', '#3B82F6', 83], ['Tom', '#EF4444', 75], ['Sofia', '#A855F7', 67],
    ['Ken', '#14B8A6', 67], ['Nina', '#F97316', 50], ['Ollie', '#64748B', 33], ['Zara', '#E11D48', 33],
  ] as const;
  return [
    ...others.map(([n, c, p], i) => ({ id: `l${i}`, name: n, color: c, completion: p })),
    { id: 'me', name, color: '#FF6B2C', completion: 0, isMe: true },
  ];
}

/**
 * Seeds three past weeks of demo runs so the streak, progress and league
 * screens have something to show in the preview. Marked demo: true.
 */
function seedDemoRuns(plan: Plan, today: string): FinishedRun[] {
  const runs: FinishedRun[] = [];
  // Absolute beginners have no planned runs: a few free runs on any days.
  if (plan.workouts.length === 0) {
    for (const week of plan.weeks) {
      [1, 3, 5, 6, 2].slice(0, week.targetRuns).forEach((d, i) => {
        const date = addDays(week.startDate, d);
        if (date >= today) return;
        const mins = 18 + ((week.index + i) % 3) * 3;
        const km = Math.round((mins / 7.5) * 10) / 10;
        runs.push({ id: `demo-${date}`, source: 'app', date, distanceKm: km, durationMin: mins, avgPaceSecPerKm: Math.round((mins * 60) / km), effort: 2, xp: 0, demo: true });
      });
    }
    return runs;
  }
  for (const w of plan.workouts) {
    if (w.date >= today) continue;
    const km = w.range.unit === 'km' ? (w.range.min + w.range.max) / 2 : ((w.range.min + w.range.max) / 2) / 7;
    const mins = w.range.unit === 'min' ? (w.range.min + w.range.max) / 2 : km * 6.2;
    const hard = ['tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'hills'].includes(w.type);
    runs.push({
      id: `demo-${w.id}`, source: 'watch', date: w.date, distanceKm: Math.round(km * 10) / 10, durationMin: Math.round(mins), avgPaceSecPerKm: Math.round((mins * 60) / km),
      avgHr: (hard ? 162 : 142) - w.weekIndex, maxHr: 190, cadence: 166 + w.weekIndex, effort: hard ? 4 : 2, xp: 0, plannedWorkoutId: w.id, demo: true,
    });
  }
  return runs;
}

function withXp(plan: Plan, runs: FinishedRun[], today: string): { runs: FinishedRun[]; xp: number } {
  let total = 0;
  let streak = 0;
  const out: FinishedRun[] = [];
  for (const week of plan.weeks) {
    const end = addDays(week.startDate, 6);
    const wr = runs.filter((r) => r.date >= week.startDate && r.date <= end);
    const cap = weekCap(plan.workouts.filter((w) => w.weekIndex === week.index), week.targetRuns);
    let earned = 0;
    for (const r of wr) {
      const w = plan.workouts.find((p) => p.id === r.plannedWorkoutId);
      const xp = xpForRun(w, r, streak, earned, cap).total;
      earned += xp;
      out.push({ ...r, xp });
    }
    total += earned;
    if (end < today && wr.length >= week.targetRuns) streak++;
  }
  return { runs: out, xp: total };
}

function reducer(state: State, action: Action): State {
  const today = todayISO();
  switch (action.type) {
    case 'hydrate':
      return { ...initialState, ...action.state };
    case 'reset':
      return initialState;
    case 'onboard': {
      const a = action.answers;
      const mode = modeFor(a);
      const goal: Goal = { why: a.why, habit: { runsPerWeek: a.runsPerWeek, days: a.days, time: a.time }, race: a.race };
      const runner: Runner = {
        ...initialState.runner,
        name: a.name || 'Runner',
        mode,
        experience: a.experience,
        weeklyKm: a.weeklyKm,
        runsPerWeekNow: a.runsPerWeekNow,
        longestRecentKm: a.longestRecentKm,
        levelReason: a.levelReason,
        canJog10: a.canJog10,
        watches: a.watches,
        reminders: a.reminders,
      };
      // Demo: the block starts three weeks back, and those weeks repeat the
      // runner's first week, so the streak and progress screens have history.
      const start = addDays(mondayOf(today), -21);
      let plan = createBlock({ runner, goal, startDate: start });
      for (let w = 0; w <= 3; w++) {
        for (const r of a.firstWeek) plan = addWorkout(plan, w, addDays(plan.weeks[w].startDate, r.day), r.type, r.range ?? defaultRange(r.type, runner, goal), goal, r.variant);
      }
      const seeded = withXp(plan, seedDemoRuns(plan, today), today);
      plan = { ...plan, workouts: plan.workouts.map((w) => ({ ...w, finishedRunId: seeded.runs.find((r) => r.plannedWorkoutId === w.id)?.id })) };
      plan = applySync(plan, today, a.watches);
      const start0 = profileFromPlacement({ weeklyKm: a.weeklyKm, runsPerWeek: a.runsPerWeekNow, longestRecentRunKm: a.longestRecentKm, canRun30MinNonstop: a.canJog10 }, start);
      const samples = runSamples(seeded.runs, plan);
      let profile = start0;
      for (let w = 1; w <= 3; w++) {
        const upTo = addDays(start, w * 7 - 1);
        profile = updateProfile(profile, samples.filter((s) => s.date <= upTo), upTo);
      }
      profile = updateProfile(profile, samples, today);
      return {
        ...state,
        onboarded: true,
        profile,
        runner: { ...runner, xp: seeded.xp },
        goal,
        plan,
        runs: seeded.runs,
        quests: starterQuests(a.watches),
        friends: FRIENDS,
        league: league(runner.name),
        pausedWeeks: [],
        lastResult: undefined,
      };
    }
    case 'finishRun': {
      if (!state.plan) return state;
      const plan = state.plan;
      const results = weekResults(plan, state.runs, today, state.pausedWeeks);
      const { streak } = computeStreak(results.filter((r) => r.week.startDate <= today && addDays(r.week.startDate, 6) < today), state.runner.protectors);
      const current = results.find((r) => r.week.startDate <= today && addDays(r.week.startDate, 6) >= today);
      const taken = new Set(state.runs.map((r) => r.plannedWorkoutId).filter(Boolean) as string[]);
      const workout = matchRun(plan, { date: today, plannedWorkoutId: action.workoutId }, taken);
      const xp = xpForRun(action.showUp ? { ...(workout ?? plan.workouts[0]), type: 'showup', xpMultiplier: undefined } : workout, action, streak, current?.xp ?? 0, current?.xpCap ?? 45);
      const run: FinishedRun = {
        id: `run-${Date.now()}`,
        source: action.source,
        date: today,
        distanceKm: action.distanceKm,
        durationMin: action.durationMin,
        avgPaceSecPerKm: action.distanceKm ? Math.round((action.durationMin * 60) / action.distanceKm) : 0,
        plannedWorkoutId: workout?.id,
        xp: xp.total,
      };
      const levelBefore = levelFor(state.runner.xp).level;
      const newXp = state.runner.xp + xp.total;
      const weekDone = (current?.done ?? 0) + 1;
      const weekTarget = current?.week.targetRuns ?? 3;
      const runs = [...state.runs, run];
      return {
        ...state,
        runs,
        profile: updateProfile(state.profile, runSamples(runs, plan), today),
        runner: { ...state.runner, xp: newXp },
        plan: { ...plan, workouts: plan.workouts.map((w) => (w.id === workout?.id ? { ...w, finishedRunId: run.id, syncStatus: 'done' } : w)) },
        quests: state.quests.map((q) => (q.id === 'week' ? { ...q, goal: weekTarget, progress: Math.min(weekTarget, weekDone) } : q)),
        league: state.league.map((m) => (m.isMe ? { ...m, completion: Math.round((weekDone / weekTarget) * 100) } : m)),
        lastResult: {
          runId: run.id,
          workoutId: workout?.id,
          xp,
          levelBefore,
          levelAfter: levelFor(newXp).level,
          weekDone,
          weekTarget,
          weekJustKept: weekDone === weekTarget,
          streak: streak + (weekDone >= weekTarget ? 1 : 0),
        },
      };
    }
    case 'rateEffort': {
      const runs = state.runs.map((r) => (r.id === action.runId ? { ...r, effort: action.effort } : r));
      return {
        ...state,
        runs,
        profile: updateProfile(state.profile, runSamples(runs, state.plan), today),
        quests: state.quests.map((q) => (q.id === 'effort' ? { ...q, progress: q.goal } : q)),
      };
    }
    case 'move':
      if (!state.plan) return state;
      return {
        ...state,
        plan: applySync(moveWorkout(state.plan, action.id, action.date), today, state.runner.watches),
        quests: state.quests.map((q) => (q.id === 'move' ? { ...q, progress: q.goal } : q)),
      };
    case 'swap':
      if (!state.plan) return state;
      return { ...state, plan: applySync(swapWorkout(state.plan, action.id, action.to, state.runner), today, state.runner.watches) };
    case 'addRun':
      if (!state.plan) return state;
      return {
        ...state,
        plan: applySync(addWorkout(state.plan, action.weekIndex, action.date, action.workoutType, action.range ?? defaultRange(action.workoutType, { ...state.runner, weeklyKm: state.profile?.weeklyKmBaseline || state.runner.weeklyKm }, state.goal), state.goal, action.variant), today, state.runner.watches),
        quests: state.quests.map((q) => (q.id === 'plan' ? { ...q, progress: q.goal } : q)),
      };
    case 'resize':
      if (!state.plan) return state;
      return { ...state, plan: applySync(resizeWorkout(state.plan, action.id, action.range), today, state.runner.watches) };
    case 'removeRun':
      if (!state.plan) return state;
      return { ...state, plan: applySync(removeWorkout(state.plan, action.id), today, state.runner.watches) };
    case 'copyWeek':
      if (!state.plan) return state;
      return {
        ...state,
        plan: applySync(copyWeek(state.plan, action.from, action.to, state.goal), today, state.runner.watches),
        quests: state.quests.map((q) => (q.id === 'plan' ? { ...q, progress: q.goal } : q)),
      };
    case 'saveCustomWorkout':
      return { ...state, customWorkouts: [...state.customWorkouts.filter((c) => c.id !== action.workout.id), action.workout] };
    case 'removeCustomWorkout':
      return { ...state, customWorkouts: state.customWorkouts.filter((c) => c.id !== action.id) };
    case 'addPrDistance':
      return state.prDistances.includes(action.km) ? state : { ...state, prDistances: [...state.prDistances, action.km].sort((x, y) => x - y) };
    case 'removePrDistance':
      return { ...state, prDistances: state.prDistances.filter((k) => k !== action.km) };
    case 'toggleWatch': {
      const has = state.runner.watches.includes(action.brand);
      const watches = has ? state.runner.watches.filter((b) => b !== action.brand) : [...state.runner.watches, action.brand];
      return {
        ...state,
        runner: { ...state.runner, watches },
        plan: state.plan ? applySync(state.plan, today, watches) : null,
        quests: state.quests.map((q) => (q.id === 'watch' ? { ...q, progress: watches.length ? 1 : 0 } : q)),
      };
    }
    case 'setReminders':
      return { ...state, runner: { ...state.runner, reminders: action.on } };
    case 'toggleInjuryPause': {
      const paused = !state.runner.injuryPaused;
      const idx = state.plan?.weeks.find((w) => w.startDate <= today && addDays(w.startDate, 6) >= today)?.index;
      return {
        ...state,
        runner: { ...state.runner, injuryPaused: paused },
        pausedWeeks: idx === undefined ? state.pausedWeeks : paused ? [...state.pausedWeeks, idx] : state.pausedWeeks.filter((i) => i !== idx),
      };
    }
    case 'questTick':
      return { ...state, quests: state.quests.map((q) => (q.id === action.id ? { ...q, progress: Math.min(q.goal, q.progress + 1) } : q)) };
  }
}

interface Ctx {
  state: State;
  dispatch: (a: Action) => void;
  ready: boolean;
  /** Cloud save status, for a small indicator. */
  sync: SyncStatus;
  /** Email of the signed-in account, or null when the data lives on this device only. */
  account: string | null;
}

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, apply] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncStatus>('connecting');
  const [userId, setUserId] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  /** Bumped to try the cloud again: back online, back in the foreground, or signed out. */
  const [attempt, setAttempt] = useState(0);
  /** Set when the state was just replaced by the cloud copy, so it isn't stamped as a local change. */
  const fromCloud = useRef(false);
  const first = useRef(true);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const changedAt = useRef<string | null>(null);
  const revision = useRef(0);
  /** The user the data on this device belongs to. */
  const owner = useRef<string | null>(null);
  /** An account that was just signed in to and whose data hasn't loaded yet. */
  const switchingTo = useRef<string | null>(null);
  const wasOnboarded = useRef(false);

  const dispatch = useCallback((action: Action) => {
    revision.current += 1;
    changedAt.current = new Date().toISOString();
    apply(action);
  }, []);

  // The device copy first, so the app opens instantly and works offline.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [raw, changed, ownerId] = await Promise.all([AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(CHANGED_KEY), AsyncStorage.getItem(OWNER_KEY)]);
        changedAt.current = changed;
        owner.current = ownerId;
        if (raw) {
          const parsed = JSON.parse(raw) as State;
          if (parsed.version === 1) apply({ type: 'hydrate', state: parsed });
        }
      } catch {}
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Then the cloud copy: it wins on a fresh install, on sign-in, or when it is newer
  // and nothing was changed here while it was loading.
  useEffect(() => {
    if (!ready || userId) return;
    let cancelled = false;
    (async () => {
      const startedAt = revision.current;
      const signedIn = switchingTo.current;
      try {
        const restore = (cloud: CloudState): State => {
          const base = signedIn ? initialState : stateRef.current;
          return { ...base, ...cloud, onboarded: true, friends: FRIENDS, league: league(cloud.runner.name) };
        };
        const cloud = await loadCloud<State>(restore, signedIn ?? undefined);
        if (cancelled) return;
        if (!cloud) return setSync('off');
        const row = cloud.row;
        const newer = !!row && (!changedAt.current || Date.parse(row.updatedAt) > Date.parse(changedAt.current));
        if (row && row.state.version === 1 && (signedIn || (newer && revision.current === startedAt))) {
          fromCloud.current = true;
          apply({ type: 'hydrate', state: row.state });
        }
        switchingTo.current = null;
        owner.current = cloud.userId;
        AsyncStorage.setItem(OWNER_KEY, cloud.userId).catch(() => {});
        setUserId(cloud.userId);
        setSync(cloud.status);
      } catch (e) {
        console.warn('[cloud] load failed', e);
        if (!cancelled) setSync('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, userId, attempt]);

  useEffect(() => {
    const retry = () => setAttempt((n) => n + 1);
    const foreground = AppState.addEventListener('change', (s) => {
      if (s === 'active') retry();
    });
    const web = Platform.OS === 'web' ? window : null;
    web?.addEventListener('online', retry);
    return () => {
      foreground.remove();
      web?.removeEventListener('online', retry);
    };
  }, []);

  // Accounts: on sign-in the account's saved data replaces this device's copy;
  // on sign-out the device starts fresh. Converting an anonymous runner keeps the same user.
  useEffect(() => {
    if (!supabase || !ready) return;
    accountEmail().then(setAccount).catch(() => {});
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      setAccount(user && !user.is_anonymous ? user.email ?? null : null);
      if (event === 'SIGNED_IN' && user && !user.is_anonymous && user.id !== owner.current) {
        switchReviewOwner(owner.current, user.id).catch(() => {});
        owner.current = user.id;
        switchingTo.current = user.id;
        setUserId(null);
        setAttempt((n) => n + 1);
      }
      if (event === 'SIGNED_OUT') {
        switchReviewOwner(owner.current, null).catch(() => {});
        owner.current = null;
        switchingTo.current = null;
        wasOnboarded.current = false;
        changedAt.current = null;
        AsyncStorage.multiRemove([OWNER_KEY, CHANGED_KEY]).catch(() => {});
        fromCloud.current = true;
        apply({ type: 'reset' });
        setUserId(null);
        setTimeout(() => setAttempt((n) => n + 1), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [ready]);

  // Save every change on the device right away.
  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
    if (first.current) {
      first.current = false;
      return;
    }
    if (fromCloud.current) {
      fromCloud.current = false;
      return;
    }
    AsyncStorage.setItem(CHANGED_KEY, new Date().toISOString()).catch(() => {});
  }, [state, ready]);

  // Save to the cloud shortly after changes settle.
  useEffect(() => {
    if (state.onboarded) wasOnboarded.current = true;
    // Never clear the cloud copy unless this runner explicitly started over.
    if (!userId || (!state.onboarded && !wasOnboarded.current)) return;
    const t = setTimeout(() => {
      setSync('saving');
      saveCloud(userId, state, state.version)
        .then(setSync)
        .catch((e) => {
          console.warn('[cloud] save failed', e);
          setSync('error');
        });
    }, CLOUD_SAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [state, userId, attempt]);

  return <StoreContext.Provider value={{ state, dispatch, ready, sync, account }}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside StoreProvider');
  return ctx;
}

/** Derived view of the runner's week, streak and level. */
export function useDerived() {
  const { state } = useStore();
  return useMemo(() => {
    const today = todayISO();
    const plan = state.plan;
    const results = plan ? weekResults(plan, state.runs, today, state.pausedWeeks) : [];
    const past = results.filter((r) => addDays(r.week.startDate, 6) < today);
    const streakInfo = computeStreak(past, protectorsEarned(past.filter((r) => r.status === 'kept').length));
    const current = results.find((r) => r.week.startDate <= today && addDays(r.week.startDate, 6) >= today);
    const streak = streakInfo.streak + (current?.status === 'kept' ? 1 : 0);
    const keptTotal = streakInfo.keptTotal + (current?.status === 'kept' ? 1 : 0);
    const level = levelFor(state.runner.xp);
    const stage = state.runner.mode === 'beginner' ? unlockedStage(level.level, keptTotal) : 5;
    const todayWorkouts = plan?.workouts.filter((w) => w.date === today) ?? [];
    const nextWorkout = plan?.workouts.find((w) => w.date > today && !w.finishedRunId);
    const protectors = streakInfo.protectorsLeft;
    // Absolute beginners don't build a plan until they unlock it: a weekly run count is enough.
    const canBuild = state.runner.mode !== 'beginner' || stage >= 1;
    // Run sizes follow the recalibrated weekly distance once there's history.
    const sizing = { ...state.runner, weeklyKm: state.profile?.weeklyKmBaseline || state.runner.weeklyKm };
    return {
      today,
      sizing,
      canBuild,
      checkInput: { plan: plan!, goal: state.goal, runner: state.runner, runs: state.runs, stage, simple: !canBuild },
      results: [...streakInfo.results, ...results.filter((r) => addDays(r.week.startDate, 6) >= today)],
      current,
      streak,
      keptTotal,
      level,
      stage,
      protectors,
      todayWorkouts,
      nextWorkout,
    };
  }, [state]);
}
