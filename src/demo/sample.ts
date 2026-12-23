/**
 * The demo's sample runner, built fresh around today's date with the app's own
 * plan, habit and ability engines, so it follows the same rules as a real one.
 * To change the story, edit HISTORY and AHEAD.
 */
import { profileFromPlacement, toSample, updateProfile, type AbilityProfile } from '@/domain/abilityEngine';
import { expandSteps, stepSeconds } from '@/domain/catalog';
import { addDays, fromISO, mondayOf, weekday } from '@/domain/dates';
import { computeStreak, weekResults, xpForRun } from '@/domain/habitEngine';
import { addWorkout, createBlock, reframe } from '@/domain/planEngine';
import { withQuests } from '@/domain/quests';
import { emptyReview, summariseBlock, type RaceReview } from '@/domain/raceReview';
import type { FinishedRun, Goal, Plan, PlannedWorkout, Runner, StepResult, WorkoutStep } from '@/domain/types';
import { variantById } from '@/domain/workoutLibrary';
import type { RouteData } from '@/data/routes';
import type { State } from '@/state/store';

interface SampleWeek {
  /** Distances for the first easy run, the second easy run and the long run. */
  easy?: number;
  steady?: number;
  long?: number;
  /** A session from the workout library, on the week's second run day. */
  quality?: string;
  race?: { km: number; sec: number; day: 'quality' | 'long'; title: string };
  /** An unplanned easy run, on the day before the quality session. */
  extra?: number;
  /** Only the first runs of the week happened. */
  ran?: number;
}

/** Finished weeks, oldest first. The first eight lead to a 10K, the rest start the half marathon block. */
const HISTORY: SampleWeek[] = [
  { easy: 5, quality: 'pickups-6x30s', steady: 5, long: 8 },
  { easy: 5, quality: 'tempo-15', steady: 5, long: 8.5 },
  { easy: 5, race: { km: 5, sec: 1548, day: 'quality', title: 'Parkrun 5K' }, steady: 5.5, long: 9 },
  { easy: 5, steady: 5, long: 8 },
  { easy: 5.5, quality: 'thr-4x5', steady: 5.5, long: 9.5 },
  { easy: 5.5, quality: 'tempo-15', steady: 5.5, long: 10, ran: 2 },
  { easy: 5, quality: '10k-5x1km', steady: 5, long: 9.5 },
  { easy: 5, quality: 'strides-6x20s', race: { km: 10, sec: 3158, day: 'long', title: 'Race day: 10K' } },
  { easy: 5, quality: 'pickups-6x30s', steady: 5.5, long: 9 },
  { easy: 5.5, quality: 'tempo-30-steady', steady: 5.5, long: 10 },
  { easy: 6, quality: 'thr-3x8', steady: 5.5, long: 11, extra: 3.5 },
  { easy: 6, quality: 'prog-40', long: 9.5 },
];
/** This week and next week. */
const AHEAD: SampleWeek[] = [
  { easy: 6, quality: 'thr-5x1km', steady: 6, long: 11.5 },
  { easy: 6.5, quality: 'vo2-5x3', steady: 6, long: 12 },
];
const TEN_K_WEEKS = 8;
const HALF_WEEKS = 12;

const CLAIMED = ['run', 'streaks', 'schedule', 'tip', 'effort', 'week', 'ability', 'plan', 'catalog', 'move', 'challenge', 'friend', 'league', 'manual'];
const TO_COLLECT = ['review', 'block'];

const NOTES: Record<number, string> = {
  2: 'Went out too fast, hung on. Happy with that!',
  6: 'Legs felt springy. Ready for race day.',
  10: 'Longest run in a while. Kept it chatty the whole way.',
};

/** Seconds per km at each effort, for a runner with a 10K of about 52 minutes. */
const PACE: Record<WorkoutStep['intensity'], number> = { 1: 450, 2: 388, 3: 340, 4: 322, 5: 298 };
const KM = { '10k': 10, half: 21.1 };

/** Small, repeatable variation, so the same day always gives the same runs. */
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

interface Piece {
  km: number;
  sec: number;
  step?: WorkoutStep;
}

function steadyPieces(km: number, pace: number, seed: number): Piece[] {
  return Array.from({ length: Math.ceil(km) }, (_, i) => {
    const part = Math.min(1, km - i);
    return { km: part, sec: part * pace * (1 + noise(seed + i) * 0.025) };
  });
}

function stepPieces(steps: WorkoutStep[], fitness: number, seed: number): Piece[] {
  return expandSteps(steps).map((step, i) => {
    const pace = PACE[step.intensity] * fitness * (1 + noise(seed + i) * 0.015);
    const sec = stepSeconds(step, pace);
    return { km: sec / pace, sec, step };
  });
}

/** Where a run was after each stretch, as [km, seconds]. */
function timeline(pieces: Piece[]): [number, number][] {
  const out: [number, number][] = [[0, 0]];
  for (const p of pieces) out.push([out.at(-1)![0] + p.km, out.at(-1)![1] + p.sec]);
  return out;
}

function secondsAt(line: [number, number][], km: number): number {
  const i = Math.max(1, line.findIndex(([d]) => d >= km));
  const [a, b] = [line[i - 1], line[i]];
  return b[0] === a[0] ? b[1] : a[1] + ((b[1] - a[1]) * (km - a[0])) / (b[0] - a[0]);
}

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

/** An invented loop, drawn to the run's length. It isn't a real place. */
function routeFor(km: number, line: [number, number][], seed: number): RouteData {
  const metres = km * 1000;
  const wobble = 0.22 + Math.abs(noise(seed)) * 0.16;
  const shape = Array.from({ length: 121 }, (_, i): [number, number] => {
    const t = (i / 120) * Math.PI * 2;
    const r = 1 + wobble * Math.sin(3 * t + seed) + 0.1 * Math.sin(5 * t + seed * 2);
    return [r * Math.sin(t) * 0.7, r * Math.cos(t)];
  });
  const around = shape.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - shape[i][0], p[1] - shape[i][1]), 0);
  const degrees = metres / around / 111320;
  const count = Math.floor(metres / 100);
  return {
    lines: [shape.map(([y, x]) => [round(1.3 + y * degrees, 5), round(103.9 + x * degrees, 5)])],
    series: Array.from({ length: count + 1 }, (_, i) => {
      const at = i * 100;
      return [at, round(secondsAt(line, at / 1000), 1), round(9 + 5 * Math.sin(at / 900 + seed) + 2 * Math.sin(at / 310), 1)];
    }),
    gapM: 0,
  };
}

export interface Sample {
  state: State;
  reviews: RaceReview[];
  routes: Record<string, RouteData>;
}

export function buildSample(today: string): Sample {
  const thisMonday = mondayOf(today);
  const start = addDays(thisMonday, -7 * HISTORY.length);
  const wd = weekday(today);
  // Run days are chosen so there is always a run planned today.
  const [easyDay, qualityDay, steadyDay, longDay] = wd % 2 ? [1, 3, 5, 6] : wd === 6 ? [1, 3, 5, 6] : [0, 2, 4, 6];
  const days = [easyDay, qualityDay, steadyDay, longDay];

  const habit: Goal['habit'] = { runsPerWeek: 4, days, time: 'evening', times: { 5: 'morning', 6: 'morning' } };
  const tenK: Goal = { why: 'race', habit, race: { distance: '10k', kind: 'race', name: 'Riverside 10K', targetTime: '53:00', date: addDays(start, TEN_K_WEEKS * 7 - 1) } };
  const half: Goal = { why: 'race', habit, race: { distance: 'half', kind: 'race', name: 'City Half Marathon', targetTime: '1:58:00', date: addDays(start, (TEN_K_WEEKS + HALF_WEEKS) * 7 - 1) } };
  const runner: Runner = {
    name: 'Alex', mode: 'improver', experience: 'some', weeklyKm: 22, runsPerWeekNow: 4, longestRecentKm: 8,
    levelReason: 'You run most weeks and can keep going for 30 minutes.',
    onBeginnerPath: false, canJog10: true, xp: 0, protectors: 0, watches: [], reminders: true, injuryPaused: false,
  };

  let plan: Plan = createBlock({ runner, goal: tenK, startDate: start });
  plan = reframe(plan, runner, half, addDays(start, TEN_K_WEEKS * 7));

  const add = (index: number, day: number, type: PlannedWorkout['type'], km: number, variantId?: string, title?: string) => {
    const v = variantId ? variantById(variantId) : undefined;
    const goal = index < TEN_K_WEEKS ? tenK : half;
    const date = addDays(plan.weeks[index].startDate, day);
    const exact = type === 'timetrial';
    plan = addWorkout(plan, index, date, v?.type ?? type, { min: exact ? km : km - 0.5, max: exact ? km : km + 0.5, unit: 'km' }, goal, v);
    if (title) plan = { ...plan, workouts: plan.workouts.map((w) => (w.date === date ? { ...w, title } : w)) };
  };
  [...HISTORY, ...AHEAD].forEach((w, i) => {
    if (w.easy) add(i, easyDay, 'easy', w.easy);
    if (w.quality) add(i, qualityDay, 'easy', 0, w.quality);
    if (w.race?.day === 'quality') add(i, qualityDay, 'timetrial', w.race.km, undefined, w.race.title);
    if (w.steady) add(i, steadyDay, 'easy', w.steady);
    if (w.long) add(i, longDay, 'long', w.long);
  });

  let runs: FinishedRun[] = [];
  let xp = 0;
  let profile: AbilityProfile = profileFromPlacement({ weeklyKm: 22, runsPerWeek: 4, longestRecentRunKm: 8, canRun30MinNonstop: true }, start);
  const routes: Record<string, RouteData> = {};
  const samples = () => runs.map((r) => toSample(r, plan.workouts.find((w) => w.id === r.plannedWorkoutId)?.type));

  const finish = (week: number, date: string, pieces: Piece[], workout?: PlannedWorkout, more: Partial<FinishedRun> = {}) => {
    const seed = runs.length + 1;
    const line = timeline(pieces);
    const [distance, seconds] = line.at(-1)!;
    const distanceKm = round(distance, 2);
    const durationMin = round(seconds / 60, 2);
    const results = weekResults(plan, runs, date);
    const { streak } = computeStreak(results.filter((r) => addDays(r.week.startDate, 6) < date));
    const current = results.find((r) => r.week.index === week)!;
    const earned = xpForRun(workout, { distanceKm, durationMin }, streak, current.xp, current.xpCap, workout ? undefined : 'extra');
    const byHand = more.source === 'manual';
    const began = fromISO(date);
    began.setHours(weekday(date) >= 5 ? 7 : 18, 20 + Math.round(noise(seed) * 18));
    const steps = pieces.some((p) => p.step)
      ? pieces.map((p): StepResult => ({ label: p.step!.label, kind: p.step!.kind, intensity: p.step!.intensity, sec: Math.round(p.sec), distanceKm: round(p.km, 2) }))
      : undefined;
    const climb = Math.round(distanceKm * (4 + noise(seed + 9)));
    const run: FinishedRun = {
      id: `demo-run-${seed}`,
      source: 'app',
      date,
      distanceKm,
      durationMin,
      avgPaceSecPerKm: Math.round(seconds / distance),
      plannedWorkoutId: workout?.id,
      kind: workout?.type ?? 'easy',
      xp: earned.total,
      ...(!byHand && {
        startedAt: began.toISOString(),
        elevationGainM: climb,
        elevationLossM: climb,
        hasRoute: true,
        steps,
        splits: Array.from({ length: Math.ceil(distanceKm) }, (_, i) => ({
          km: round(Math.min(1, distanceKm - i), 2),
          sec: Math.round(secondsAt(line, Math.min(distance, i + 1)) - secondsAt(line, i)),
        })),
      }),
      ...more,
    };
    if (!byHand) routes[run.id] = routeFor(distanceKm, line, seed);
    runs = [...runs, run];
    xp += run.xp;
    if (workout) plan = { ...plan, workouts: plan.workouts.map((w) => (w.id === workout.id ? { ...w, finishedRunId: run.id, syncStatus: 'done' } : w)) };
  };

  [...HISTORY, AHEAD[0]].forEach((w, i) => {
    const monday = plan.weeks[i].startDate;
    const fitness = 1.05 - 0.05 * Math.min(1, i / 9);
    const seed = i * 40;
    const planned = plan.workouts.filter((x) => x.weekIndex === i).slice(0, w.ran);
    const extraDate = addDays(monday, qualityDay - 1);
    for (let day = 0; day < 7; day++) {
      const date = addDays(monday, day);
      if (date >= today) break;
      if (w.extra && date === extraDate) finish(i, date, steadyPieces(w.extra + 0.12, 402 * fitness, seed + 30), undefined, { effort: 1, notes: 'Lovely evening, so I went out for a short one.' });
      const workout = planned.find((x) => x.date === date);
      if (!workout) continue;
      if (workout.type === 'timetrial') {
        const { km, sec } = w.race!;
        finish(i, date, steadyPieces(km + 0.03, sec / km, seed + day), workout, { isRace: true, effort: 5, notes: NOTES[i] });
      } else if (workout.range.unit === 'min') {
        finish(i, date, stepPieces(workout.steps, fitness, seed + day), workout, { effort: workout.type === 'strides' ? 2 : 4, notes: NOTES[i] });
      } else {
        const km = (workout.range.min + workout.range.max) / 2 + 0.06 + noise(seed + day) * 0.3;
        const long = workout.type === 'long';
        const byHand = i === 4 && day === steadyDay;
        finish(i, date, steadyPieces(km, (long ? 396 : 388) * fitness, seed + day), workout, { effort: long ? 3 : 2, ...(byHand && { source: 'manual', notes: 'Left my phone at home.' }), ...(long && NOTES[i] && !w.race && { notes: NOTES[i] }) });
      }
    }
    const end = addDays(monday, 6);
    profile = updateProfile(profile, samples(), end < today ? end : today);
  });

  const quests = withQuests().map((q) => {
    const goal = q.id === 'week' ? habit.runsPerWeek : q.goal;
    if (CLAIMED.includes(q.id)) return { ...q, goal, progress: goal, claimed: true };
    return TO_COLLECT.includes(q.id) ? { ...q, progress: q.goal } : q;
  });
  xp += quests.reduce((sum, q) => sum + (q.claimed ? q.xp : 0), 0);

  const past = weekResults(plan, runs, today).filter((r) => addDays(r.week.startDate, 6) < today);
  const seenProtected = computeStreak(past).results.filter((r) => r.status === 'protected').at(-1)?.week.startDate;

  const state: State = {
    version: 1,
    onboarded: true,
    runner: { ...runner, xp },
    goal: half,
    plan,
    runs,
    quests,
    friends: [],
    league: [],
    pausedWeeks: [],
    customWorkouts: [{
      id: 'custom-demo-canal', type: 'intervals', name: 'Canal repeats', summary: 'Four relaxed fast stretches along the canal.', xpMultiplier: 1,
      steps: [
        { kind: 'warmup', label: 'Easy warm-up', value: 12, unit: 'min', intensity: 2 },
        { kind: 'run', label: 'Fast', value: 3, unit: 'min', intensity: 4, repeat: 4 },
        { kind: 'recover', label: 'Easy jog', value: 2, unit: 'min', intensity: 1, repeat: 4 },
        { kind: 'cooldown', label: 'Easy cool-down', value: 10, unit: 'min', intensity: 2 },
      ],
    }],
    dismissedIdeas: {},
    prDistances: [8],
    profile,
    seenProtected,
  };
  return { state, routes, reviews: [tenKReview(plan, runs, tenK)] };
}

function tenKReview(plan: Plan, runs: FinishedRun[], goal: Goal): RaceReview {
  const { date, name } = goal.race!;
  const run = runs.find((r) => r.date === date)!;
  const total = Math.round((run.durationMin * 60 * KM['10k']) / run.distanceKm);
  const first = Math.round(total * 0.507);
  return {
    ...emptyReview({ id: 'rr_demo10k', date, distanceKm: KM['10k'], name, createdAt: `${addDays(date, 1)}T10:00:00.000Z`, blockSummary: summariseBlock(plan, runs, date) }),
    race: { name: name!, date, distanceKm: KM['10k'], location: 'Riverside Park', resultSec: total, placing: '214th' },
    goals: [
      { label: 'A', description: 'Under 52 minutes', achieved: false },
      { label: 'B', description: 'Under 53 minutes', achieved: true },
      { label: 'C', description: 'Enjoy it and finish strong', achieved: true },
    ],
    splits: [{ label: 'First 5 km', timeSec: first }, { label: 'Last 5 km', timeSec: total - first }],
    training: 'Eight weeks, four runs most weeks. I lost a week to a cold and didn’t try to make it up. The kilometre repeats two weeks before gave me the most confidence.',
    preRace: 'Slept well, had porridge and a banana two hours before. Jogged ten minutes and did a few strides.',
    raceStory: 'Held back for the first two kilometres while everyone flew past. Settled in with a small group until 6 km. The bridge at 7 km hurt. Picked people off from 8 km and had something left for the finish.',
    postRace: 'Starting slower worked. Next time I want a few more long runs behind me. Half marathon next!',
    rating: 4,
  };
}
