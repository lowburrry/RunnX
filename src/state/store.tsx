/**
 * App state: one reducer over the core building blocks, saved on the device
 * and synced to Supabase (see ./cloud.ts). Screens only use the hooks.
 */
import AsyncStorage from '@/lib/storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { addDays, mondayOf, todayISO, weekday } from '@/domain/dates';
import { computeStreak, levelFor, openWorkoutsOn, trainingRuns, weekResults, xpForRun, type XpBreakdown } from '@/domain/habitEngine';
import { addWorkout, copyWeek, createBlock, defaultRange, extendPlan, moveWorkout, reframe, removeWorkout, resizeWorkout, swapWorkout, type VariantPick } from '@/domain/planEngine';
import { compassStage } from '@/domain/compass';
import { hardRunBefore, isHardRun, upcomingClash } from '@/domain/hardDays';
import type { Paced } from '@/domain/mileage';
import { knownEasyPace, placeRunner, profileFromPlacement, toSample, updateProfile, type AbilityProfile, type RunSample } from '@/domain/abilityEngine';
import { withQuests } from '@/domain/quests';
import { clearMockSync } from '@/domain/syncEngine';
import { accountEmail, supabase } from '@/lib/supabase';
import type { CloudState } from '@/data/cloudSync';
import { clearRoutes } from '@/data/routes';
import { loadCloud, saveCloud, type SyncStatus } from '@/state/cloud';
import { clearRun } from '@/state/liveRun';
import { switchReviewOwner } from '@/state/raceReviews';
import type { FinishedRun, Friend, Goal, LeagueMember, Plan, PlannedWorkout, Quest, Range, Runner, RunnerMode, RunSource, TimeSlot, WatchBrand, WorkoutType } from '@/domain/types';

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
  time: TimeSlot;
  times?: Partial<Record<number, TimeSlot>>;
  race?: Goal['race'];
  watches: WatchBrand[];
  reminders: boolean;
  /**
   * The runner's own first runs: which run on which weekday (0 = Monday), this
   * week (0) or next (1). Empty when they skipped planning; so is `days`.
   */
  firstWeek: { day: number; week?: 0 | 1; type: WorkoutType; range?: Range; variant?: VariantPick }[];
}

export interface RunResult {
  runId: string;
  workoutId?: string;
  xp: XpBreakdown;
  laterHardDayXpRemoved?: number;
  levelBefore: number;
  levelAfter: number;
  weekDone: number;
  weekTarget: number;
  weekJustKept: boolean;
  streak: number;
}

export interface State {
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
  /** Suggested sessions the runner turned down, by the start date of their week. */
  dismissedIdeas: Record<string, string[]>;
  /** Extra distances (km) to track personal bests for, besides the standard ones. */
  prDistances: number[];
  /** RunnX's memory of the runner's ability, recalibrated from every run. */
  profile: AbilityProfile | null;
  lastResult?: RunResult;
  /** The quest just collected, for its celebration. */
  lastQuest?: { id: string; xp: number; levelBefore: number; levelAfter: number };
  /** Start date of the last protected week whose animation was shown. */
  seenProtected?: string;
}

/** Finished runs as the ability engine reads them. */
export function runSamples(runs: FinishedRun[], plan: Plan | null): RunSample[] {
  return runs.map((r) => toSample(r, plan?.workouts.find((w) => w.id === r.plannedWorkoutId)?.type));
}

export interface CustomWorkout extends VariantPick {
  type: WorkoutType;
}

type Action =
  | { type: 'hydrate'; state: State }
  | { type: 'onboard'; answers: OnboardingAnswers }
  | {
      type: 'finishRun';
      /** Made by the caller when it stores something next to the run, such as its route. */
      id?: string;
      /** The planned workout it completes. Ignored unless that is planned on the run's own day. */
      workoutId?: string;
      /** What it was, for a run outside the plan. */
      kind?: WorkoutType;
      distanceKm: number;
      durationMin: number;
      source: RunSource;
      showUp?: boolean;
      /** For runs logged later; today when omitted. */
      date?: string;
      details?: Partial<Pick<FinishedRun, 'startedAt' | 'movingMin' | 'elevationGainM' | 'elevationLossM' | 'splits' | 'steps' | 'hasRoute' | 'notes' | 'avgHr' | 'maxHr' | 'cadence' | 'effort' | 'isRace'>>;
    }
  | { type: 'updateWorkout'; id: string; patch: Partial<Pick<PlannedWorkout, 'title' | 'purpose' | 'range' | 'steps' | 'variantId' | 'xpMultiplier' | 'date'>> }
  | { type: 'startChallenge'; race: NonNullable<Goal['race']> }
  | { type: 'endChallenge' }
  | { type: 'openStage'; stage: number }
  | { type: 'rateEffort'; runId: string; effort: number }
  | { type: 'move'; id: string; date: string }
  | { type: 'addRun'; weekIndex: number; date: string; workoutType: WorkoutType; range?: Range; variant?: VariantPick }
  | { type: 'resize'; id: string; range: Range }
  | { type: 'removeRun'; id: string }
  | { type: 'copyWeek'; from: number; to: number }
  | { type: 'swap'; id: string; to: WorkoutType }
  | { type: 'saveCustomWorkout'; workout: CustomWorkout }
  | { type: 'removeCustomWorkout'; id: string }
  | { type: 'dismissIdea'; week: string; id: string }
  | { type: 'restoreIdeas'; week: string }
  | { type: 'addPrDistance'; km: number }
  | { type: 'removePrDistance'; km: number }
  | { type: 'setReminders'; on: boolean }
  | { type: 'toggleInjuryPause' }
  | { type: 'questTick'; id: string }
  | { type: 'completeQuest'; id: string }
  | { type: 'refresh' }
  | { type: 'claimQuest'; id: string }
  | { type: 'setSchedule'; days: number[]; times: Partial<Record<number, TimeSlot>> }
  | { type: 'seeProtector'; week: string }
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
  dismissedIdeas: {},
  prDistances: [],
  profile: null,
};

function modeFor(a: OnboardingAnswers): RunnerMode {
  if (a.mode) return a.mode;
  if (a.experience === 'none') return 'beginner';
  if (a.experience === 'some') return 'improver';
  return 'self-planner';
}

/** Weeks frozen by an injury pause, including every week since a pause that's still on. */
function frozenWeeks(state: State, today: string): number[] {
  const since = state.runner.injuryPaused && state.runner.pausedSince;
  if (!since || !state.plan) return state.pausedWeeks;
  const during = state.plan.weeks.filter((w) => addDays(w.startDate, 6) >= since && w.startDate <= today).map((w) => w.index);
  return [...new Set([...state.pausedWeeks, ...during])];
}

const LEVEL_RANK: Record<RunnerMode, number> = { beginner: 0, improver: 1, 'self-planner': 2 };
const LEVEL_UP_DAYS = 28;
const LEVEL_UP_MIN_RUNS = 6;

/** Raises the runner's level once four weeks of real runs show it. Never lowers it. */
function recalibrateLevel(runner: Runner, runs: FinishedRun[], today: string): Runner {
  const recent = runs.filter((r) => !r.demo && r.date > addDays(today, -LEVEL_UP_DAYS) && r.date <= today);
  const first = runs.filter((r) => !r.demo).reduce((m, r) => (r.date < m ? r.date : m), today);
  if (recent.length < LEVEL_UP_MIN_RUNS || first > addDays(today, -(LEVEL_UP_DAYS - 7))) return runner;
  const weeks = LEVEL_UP_DAYS / 7;
  const placed = placeRunner({
    weeklyKm: recent.reduce((s, r) => s + r.distanceKm, 0) / weeks,
    runsPerWeek: recent.length / weeks,
    longestRecentRunKm: Math.max(...recent.map((r) => r.distanceKm)),
    canRun30MinNonstop: runner.canJog10 || recent.some((r) => r.durationMin >= 30 && r.distanceKm > 0 && r.avgPaceSecPerKm <= 480),
  });
  if (LEVEL_RANK[placed.mode] <= LEVEL_RANK[runner.mode]) return runner;
  return {
    ...runner,
    mode: placed.mode,
    experience: placed.experience,
    canJog10: true,
    levelReason: `Moved up from your last four weeks of running. ${placed.reason}`,
    onBeginnerPath: runner.onBeginnerPath ?? runner.mode === 'beginner',
  };
}

/** Run sizes follow what the runner actually does, starting from what they told us. */
const sizingOf = (s: State): Runner & Paced => ({
  ...s.runner,
  easyPaceSec: knownEasyPace(s.profile),
  weeklyKm: s.profile?.weeklyKmBaseline || s.runner.weeklyKm,
  longestRecentKm: s.profile?.longestRecentKm || s.runner.longestRecentKm,
});

const onPath = (r: Runner) => r.onBeginnerPath ?? r.mode === 'beginner';
/** Absolute beginners don't build a plan until they unlock it: a weekly run count is enough. */
const buildsWeeks = (r: Runner, stage: number) => !onPath(r) || stage >= 1;
const stageOf = (s: State, keptWeeks: number, today: string) => compassStage({ runner: s.runner, level: levelFor(s.runner.xp).level, keptWeeks, runs: s.runs, plan: s.plan, today });
const finishQuest = (quests: Quest[], id: string) => quests.map((q) => (q.id === id ? { ...q, progress: q.goal } : q));

/**
 * Older versions seeded three weeks of made-up runs before the first real week.
 * They no longer count anywhere, so a saved state from then drops them.
 */
function dropDemo(state: State, today: string): State {
  if (!state.plan || !state.runs.some((r) => r.demo)) return { ...state, friends: [], league: [] };
  const SEEDED = 3;
  const plan = state.plan;
  const runs = state.runs.filter((r) => !r.demo);
  const weeks = plan.weeks.slice(SEEDED).map((w) => ({ ...w, index: w.index - SEEDED }));
  const next: Plan = {
    ...plan,
    startDate: weeks[0]?.startDate ?? plan.startDate,
    weeks,
    phases: plan.phases.filter((p) => p.endWeek >= SEEDED).map((p) => ({ ...p, startWeek: Math.max(0, p.startWeek - SEEDED), endWeek: p.endWeek - SEEDED })),
    workouts: plan.workouts
      .filter((w) => w.weekIndex >= SEEDED)
      .map((w) => ({ ...w, weekIndex: w.weekIndex - SEEDED, finishedRunId: runs.some((r) => r.id === w.finishedRunId) ? w.finishedRunId : undefined })),
    blockStart: state.goal.race ? 0 : undefined,
  };
  const { runner } = state;
  const placed = profileFromPlacement({ weeklyKm: runner.weeklyKm ?? 0, runsPerWeek: runner.runsPerWeekNow ?? 0, longestRecentRunKm: runner.longestRecentKm, canRun30MinNonstop: runner.canJog10 }, next.startDate);
  const demoXp = state.runs.reduce((t, r) => t + (r.demo ? r.xp : 0), 0);
  return {
    ...state,
    plan: next,
    runs,
    runner: { ...runner, xp: Math.max(0, runner.xp - demoXp) },
    profile: runs.length ? updateProfile(placed, runSamples(runs, next), today) : placed,
    pausedWeeks: state.pausedWeeks.filter((i) => i >= SEEDED).map((i) => i - SEEDED),
    seenProtected: undefined,
    lastResult: undefined,
    friends: [],
    league: [],
  };
}

/** Adds weeks to a plan that is about to run out. */
function rollOn(state: State, today: string): State {
  const plan = state.plan && extendPlan(state.plan, state.runner, state.goal, today);
  return plan === state.plan ? state : { ...state, plan };
}

function reducer(state: State, action: Action): State {
  const today = todayISO();
  switch (action.type) {
    case 'hydrate': {
      const restored = dropDemo({ ...initialState, ...action.state, quests: action.state.onboarded ? withQuests(action.state.quests) : [] }, today);
      if (restored.plan) restored.plan = clearMockSync(restored.plan);
      return rollOn(restored, today);
    }
    case 'refresh':
      return rollOn(state, today);
    case 'reset':
      return initialState;
    case 'onboard': {
      const a = action.answers;
      const mode = modeFor(a);
      const goal: Goal = { why: a.why, habit: { runsPerWeek: a.runsPerWeek, days: a.days, time: a.time, times: a.times }, race: a.race };
      const runner: Runner = {
        ...initialState.runner,
        name: a.name || 'Runner',
        mode,
        experience: a.experience,
        weeklyKm: a.weeklyKm,
        runsPerWeekNow: a.runsPerWeekNow,
        longestRecentKm: a.longestRecentKm,
        levelReason: a.levelReason,
        onBeginnerPath: mode === 'beginner',
        canJog10: a.canJog10,
        watches: a.watches,
        reminders: a.reminders,
      };
      const start = mondayOf(today);
      let plan = createBlock({ runner, goal, startDate: start });
      for (const r of a.firstWeek) {
        const week = plan.weeks[r.week ?? 0];
        if (week) plan = addWorkout(plan, week.index, addDays(week.startDate, r.day), r.type, r.range ?? defaultRange(r.type, runner, goal), goal, r.variant);
      }
      // Joining mid-week: the first week only asks for what still fits.
      const fits = a.firstWeek.filter((r) => !r.week).length || Math.ceil((7 - weekday(today)) / 2);
      plan = { ...plan, weeks: plan.weeks.map((w) => (w.index === 0 ? { ...w, targetRuns: Math.max(1, Math.min(w.targetRuns, fits)) } : w)) };
      return {
        ...state,
        onboarded: true,
        profile: profileFromPlacement({ weeklyKm: a.weeklyKm, runsPerWeek: a.runsPerWeekNow, longestRecentRunKm: a.longestRecentKm, canRun30MinNonstop: a.canJog10 }, today),
        runner,
        goal,
        plan,
        runs: [],
        quests: withQuests().map((q) => (q.id === 'plan' && a.firstWeek.length) || (q.id === 'schedule' && a.days.length) ? { ...q, progress: q.goal } : q),
        seenProtected: undefined,
        lastQuest: undefined,
        friends: [],
        league: [],
        pausedWeeks: [],
        lastResult: undefined,
      };
    }
    case 'finishRun': {
      if (!state.plan) return state;
      const plan = state.plan;
      const results = weekResults(plan, state.runs, today, frozenWeeks(state, today));
      const { streak, keptTotal } = computeStreak(results.filter((r) => r.week.startDate <= today && addDays(r.week.startDate, 6) < today));
      const date = action.date && action.date <= today ? action.date : today;
      const current = results.find((r) => r.week.startDate <= date && addDays(r.week.startDate, 6) >= date);
      const workout = openWorkoutsOn(plan, date).find((w) => w.id === action.workoutId);
      const run: FinishedRun = {
        ...action.details,
        id: action.id ?? `run-${Date.now()}`,
        source: action.source,
        date,
        distanceKm: action.distanceKm,
        durationMin: action.durationMin,
        avgPaceSecPerKm: action.distanceKm ? Math.round((action.durationMin * 60) / action.distanceKm) : 0,
        plannedWorkoutId: workout?.id,
        kind: action.showUp ? 'showup' : workout?.type ?? action.kind,
        xp: 0,
      };
      const hardDay = isHardRun(run, plan) &&
        buildsWeeks(state.runner, stageOf(state, keptTotal + (current?.status === 'kept' ? 1 : 0), today).stage);
      const hardDays = hardDay && workout?.type !== 'timetrial' && !!hardRunBefore(date, state.runs, plan);
      const nextDay = addDays(date, 1);
      let laterHardDayXpRemoved = 0;
      const previousRuns = hardDay ? state.runs.map((r) => {
        if (r.date !== nextDay || !r.xp || !isHardRun(r, plan) ||
          plan.workouts.some((w) => w.id === r.plannedWorkoutId && w.type === 'timetrial')) return r;
        laterHardDayXpRemoved += r.xp;
        return { ...r, xp: 0 };
      }) : state.runs;
      const xpWeek = current && laterHardDayXpRemoved && nextDay <= addDays(current.week.startDate, 6)
        ? { ...current, xp: current.xp - laterHardDayXpRemoved }
        : current;
      const extra = !workout && trainingRuns(plan.workouts.filter((w) => w.weekIndex === current?.week.index)).length > 0;
      const xp = xpForRun(workout && action.showUp ? { ...workout, type: 'showup', xpMultiplier: undefined } : workout, action, streak, xpWeek, hardDays ? 'hard-days' : extra ? 'extra' : undefined);
      run.xp = xp.total;
      const levelBefore = levelFor(state.runner.xp).level;
      const newXp = Math.max(0, state.runner.xp - laterHardDayXpRemoved + xp.total);
      const weekDone = (current?.done ?? 0) + 1;
      const weekTarget = current?.week.targetRuns ?? 3;
      const runs = [...previousRuns, run];
      return {
        ...state,
        runs,
        profile: updateProfile(state.profile, runSamples(runs, plan), today),
        runner: recalibrateLevel({ ...state.runner, xp: newXp }, runs, today),
        plan: { ...plan, workouts: plan.workouts.map((w) => (w.id === workout?.id ? { ...w, finishedRunId: run.id, syncStatus: 'done' } : w)) },
        quests: finishQuest(state.quests, 'run').map((q) => (q.id === 'week' && q.progress < q.goal && current?.status === 'in-progress' ? { ...q, goal: weekTarget, progress: Math.min(weekTarget, weekDone) } : q)),
        lastResult: {
          runId: run.id,
          workoutId: workout?.id,
          xp,
          laterHardDayXpRemoved: laterHardDayXpRemoved || undefined,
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
        quests: finishQuest(state.quests, 'effort'),
      };
    }
    case 'move':
      if (!state.plan || action.date < today || state.plan.workouts.some((w) => w.id === action.id && w.finishedRunId)) return state;
      return {
        ...state,
        plan: moveWorkout(state.plan, action.id, action.date),
        quests: finishQuest(state.quests, 'move'),
      };
    case 'swap':
      if (!state.plan) return state;
      return { ...state, plan: swapWorkout(state.plan, action.id, action.to, sizingOf(state)) };
    case 'addRun':
      if (!state.plan) return state;
      return {
        ...state,
        plan: addWorkout(state.plan, action.weekIndex, action.date, action.workoutType, action.range ?? defaultRange(action.workoutType, sizingOf(state), state.goal), state.goal, action.variant),
        quests: finishQuest(state.quests, 'plan'),
      };
    case 'resize':
      if (!state.plan) return state;
      return { ...state, plan: resizeWorkout(state.plan, action.id, action.range) };
    case 'removeRun':
      if (!state.plan) return state;
      return { ...state, plan: removeWorkout(state.plan, action.id) };
    case 'copyWeek':
      if (!state.plan) return state;
      return {
        ...state,
        plan: copyWeek(state.plan, action.from, action.to, state.goal),
        quests: finishQuest(state.quests, 'plan'),
      };
    case 'saveCustomWorkout':
      return { ...state, customWorkouts: [...state.customWorkouts.filter((c) => c.id !== action.workout.id), action.workout] };
    case 'removeCustomWorkout':
      return { ...state, customWorkouts: state.customWorkouts.filter((c) => c.id !== action.id) };
    case 'dismissIdea': {
      const upcoming = Object.entries(state.dismissedIdeas).filter(([week]) => week >= mondayOf(today));
      return { ...state, dismissedIdeas: { ...Object.fromEntries(upcoming), [action.week]: [...(state.dismissedIdeas[action.week] ?? []), action.id] } };
    }
    case 'restoreIdeas':
      return { ...state, dismissedIdeas: { ...state.dismissedIdeas, [action.week]: [] } };
    case 'addPrDistance':
      return state.prDistances.includes(action.km) ? state : { ...state, prDistances: [...state.prDistances, action.km].sort((x, y) => x - y) };
    case 'removePrDistance':
      return { ...state, prDistances: state.prDistances.filter((k) => k !== action.km) };
    case 'setReminders':
      return { ...state, runner: { ...state.runner, reminders: action.on } };
    case 'toggleInjuryPause': {
      const paused = !state.runner.injuryPaused;
      const idx = state.plan?.weeks.find((w) => w.startDate <= today && addDays(w.startDate, 6) >= today)?.index;
      return {
        ...state,
        runner: { ...state.runner, injuryPaused: paused, pausedSince: paused ? today : undefined },
        pausedWeeks: idx === undefined ? state.pausedWeeks : paused ? [...state.pausedWeeks, idx] : frozenWeeks(state, today).filter((i) => i !== idx || state.runner.pausedSince !== today),
      };
    }
    case 'updateWorkout': {
      if (!state.plan) return state;
      const plan = state.plan;
      const patch = action.patch;
      return {
        ...state,
        plan: { ...plan, workouts: plan.workouts.map((w) => (w.id === action.id ? { ...w, ...patch } : w)).sort((x, y) => x.date.localeCompare(y.date)) },
        quests: finishQuest(state.quests, 'customize'),
      };
    }
    case 'startChallenge': {
      if (!state.plan) return state;
      const goal: Goal = { ...state.goal, race: action.race };
      return { ...state, goal, plan: reframe(state.plan, state.runner, goal, today), quests: finishQuest(state.quests, 'challenge') };
    }
    case 'endChallenge': {
      if (!state.plan) return state;
      const goal: Goal = { ...state.goal, race: undefined };
      return { ...state, goal, plan: reframe(state.plan, state.runner, goal, today) };
    }
    case 'openStage':
      return { ...state, runner: { ...state.runner, openedStage: Math.max(state.runner.openedStage ?? 0, action.stage) } };
    case 'completeQuest':
      return state.quests.some((q) => q.id === action.id && q.progress < q.goal) ? { ...state, quests: finishQuest(state.quests, action.id) } : state;
    case 'questTick':
      return { ...state, quests: state.quests.map((q) => (q.id === action.id ? { ...q, progress: Math.min(q.goal, q.progress + 1) } : q)) };
    case 'claimQuest': {
      const quest = state.quests.find((q) => q.id === action.id);
      if (!quest || quest.claimed || quest.progress < quest.goal) return state;
      const xp = state.runner.xp + quest.xp;
      return {
        ...state,
        runner: { ...state.runner, xp },
        quests: state.quests.map((q) => (q.id === quest.id ? { ...q, claimed: true } : q)),
        lastQuest: { id: quest.id, xp: quest.xp, levelBefore: levelFor(state.runner.xp).level, levelAfter: levelFor(xp).level },
      };
    }
    case 'setSchedule': {
      const days = [...action.days].sort((x, y) => x - y);
      const firstTime = state.goal.habit.days.length === 0;
      const runsPerWeek = days.length || state.goal.habit.runsPerWeek;
      return {
        ...state,
        goal: { ...state.goal, habit: { ...state.goal.habit, days, times: action.times, runsPerWeek } },
        // Future weeks follow the new count. The current one only when no days were set before.
        plan: state.plan && {
          ...state.plan,
          weeks: state.plan.weeks.map((w) =>
            w.startDate > today || (firstTime && addDays(w.startDate, 6) >= today)
              ? { ...w, targetRuns: w.isRecovery || w.phase === 'taper' ? Math.max(1, runsPerWeek - 1) : runsPerWeek }
              : w,
          ),
        },
        quests: finishQuest(state.quests, 'schedule'),
      };
    }
    case 'seeProtector':
      return { ...state, seenProtected: action.week };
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
    if (action.type === 'reset') {
      clearRun();
      clearRoutes().catch(() => {});
    }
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
          return { ...base, ...cloud, onboarded: true };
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
      if (s !== 'active') return;
      apply({ type: 'refresh' });
      retry();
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
        clearRun();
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
    const results = plan ? weekResults(plan, state.runs, today, frozenWeeks(state, today)) : [];
    const past = results.filter((r) => addDays(r.week.startDate, 6) < today);
    const streakInfo = computeStreak(past);
    const current = results.find((r) => r.week.startDate <= today && addDays(r.week.startDate, 6) >= today);
    const streak = streakInfo.streak + (current?.status === 'kept' ? 1 : 0);
    const keptTotal = streakInfo.keptTotal + (current?.status === 'kept' ? 1 : 0);
    const level = levelFor(state.runner.xp);
    const beginnerPath = onPath(state.runner);
    const compass = stageOf(state, keptTotal, today);
    const { stage } = compass;
    const todayWorkouts = plan?.workouts.filter((w) => w.date === today) ?? [];
    const nextWorkout = plan?.workouts.find((w) => w.date > today && !w.finishedRunId);
    const protectors = streakInfo.protectorsLeft;
    const canBuild = buildsWeeks(state.runner, stage);
    const lastProtected = streakInfo.results.filter((r) => r.status === 'protected').at(-1)?.week.startDate;
    // Run sizes follow the recalibrated weekly distance once there's history.
    const sizing = sizingOf(state);
    return {
      today,
      sizing,
      canBuild,
      checkInput: { plan: plan!, goal: state.goal, runner: { ...state.runner, easyPaceSec: sizing.easyPaceSec }, runs: state.runs, stage, simple: !canBuild, today },
      results: [...streakInfo.results, ...results.filter((r) => addDays(r.week.startDate, 6) >= today)],
      current,
      streak,
      keptTotal,
      level,
      stage,
      compass,
      beginnerPath,
      /** Start date of a week a protector just saved and whose animation hasn't been shown. */
      protectorUsed: lastProtected && lastProtected > (state.seenProtected ?? '') ? lastProtected : undefined,
      protectors,
      todayWorkouts,
      nextWorkout,
      /** A hard workout planned right after a hard run, today or tomorrow. */
      hardClash: upcomingClash(state.runs, plan, today),
    };
  }, [state]);
}
