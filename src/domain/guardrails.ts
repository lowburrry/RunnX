/**
 * The RunnX codebook: the running rules (A1 to G5) that shape the plans
 * runners build for themselves. RunnX never writes the plan; these rules
 * check it and teach why. Spec: "Training philosophy and guardrails".
 *
 * Rules are data. Each rule stores its code, area, tier, evidence label,
 * reason and source, plus an optional check. Rules without a check are
 * applied by the app itself (named in `appliedBy`) or taught as lessons.
 *
 * Tiers:
 *   absolute   can't be broken: a change that breaks one isn't saved, fixes are offered
 *   guideline  shows a warning with the reason; the runner may keep their choice
 *   tip        a short lesson at the moment it matters
 */
import { CATALOG, MIN_EASY_KM, expandSteps, stepSeconds } from './catalog';
import { addDays, daysBetween, mondayOf } from './dates';
import { kmOf, mileageOf, minPerKm, type Paced, type WeekMileage } from './mileage';
import { sizesFor, type Sizing } from './planEngine';
import type { FinishedRun, Goal, PhaseName, Plan, PlannedWorkout, RaceDistance, Range, Runner, Week, WorkoutType } from './types';

export type Tier = 'absolute' | 'guideline' | 'tip';
export type Evidence = 'Strong' | 'Moderate' | 'Limited' | 'Coaching practice';

export const AREAS = {
  A: 'Intensity and recovery',
  B: 'Load and progression',
  C: 'Block structure',
  D: 'Long runs',
  E: 'Taper and racing',
  F: 'Health and body',
  G: 'Beginners',
} as const;
export type Area = keyof typeof AREAS;

/** A fix the app can apply for the runner. */
export type Fix = 'remove' | 'easy' | 'shorten';

export interface Finding {
  ruleId: string;
  tier: Tier;
  /** limit: something in the week breaks the rule. missing: something the week still needs. */
  kind: 'limit' | 'missing';
  message: string;
  workoutId?: string;
  /** The longest this run may be, in minutes, when shortening it is a fix. */
  maxMinutes?: number;
  /** The same in the run's own unit, such as "5 km". */
  maxText?: string;
  fixes?: Fix[];
}

/** What the rules need to know about the runner, including what they told us before any run was logged. */
export type CheckRunner = Paced & Pick<Runner, 'experience' | 'mode'> & Partial<Pick<Runner, 'weeklyKm' | 'runsPerWeekNow' | 'longestRecentKm' | 'onBeginnerPath'>>;

type Hit = Omit<Finding, 'ruleId' | 'tier'>;

export interface RuleContext {
  plan: Plan;
  goal: Goal;
  runner: CheckRunner;
  runs: FinishedRun[];
  stage: number;
  /** The runner's easy minutes per km, to compare runs planned by time and by distance. */
  perKm: number;
  /** The week's distance next to what the runner usually covers. */
  mileage?: WeekMileage;
  week: Week;
  weekInPhase: number;
  workouts: PlannedWorkout[];
  previous?: { week: Week; workouts: PlannedWorkout[] };
}

export interface Rule {
  id: string;
  area: Area;
  title: string;
  tier: Tier;
  evidence: Evidence;
  why: string;
  /** How to follow it in practice, in plain words. */
  how?: string;
  source?: string;
  phases?: PhaseName[];
  /** Goal distances the rule applies to; all when omitted. */
  distances?: RaceDistance[];
  /** Safety codes that hold for absolute beginners on the weekly run count too. */
  beginnerSafe?: boolean;
  /** Where the app applies the rule when it isn't a check on the week. */
  appliedBy?: string;
  check?(ctx: RuleContext): Hit[];
}

// Helpers -------------------------------------------------------------------

const QUALITY: WorkoutType[] = ['hills', 'tempo', 'threshold', 'intervals', 'vo2max', 'racepace'];
export const isHard = (w: Pick<PlannedWorkout, 'type'>) => QUALITY.includes(w.type);
export const isLong = (w: Pick<PlannedWorkout, 'type'>) => w.type === 'long' || w.type === 'longpace';
const notRace = (w: PlannedWorkout) => w.type !== 'timetrial';

/** Rough minutes for a workout at the runner's easy pace: the common unit for comparing runs. */
export function minutesOf(w: Pick<PlannedWorkout, 'range'>, perKm: number): number {
  const mid = (w.range.min + w.range.max) / 2;
  return w.range.unit === 'min' ? mid : mid * perKm;
}
const maxMinutesOf = (w: Pick<PlannedWorkout, 'range'>, perKm: number) => (w.range.unit === 'min' ? w.range.max : w.range.max * perKm);
const volume = (ws: PlannedWorkout[], perKm: number) => ws.filter(notRace).reduce((s, w) => s + minutesOf(w, perKm), 0);
/** Minutes spent at hard effort (intensity 3 and up) inside a workout's steps. */
export function hardMinutes(w: Pick<PlannedWorkout, 'steps'>): number {
  return expandSteps(w.steps)
    .filter((s) => s.intensity >= 3)
    .reduce((t, s) => t + stepSeconds(s, s.intensity >= 4 ? 300 : 330) / 60, 0);
}
const weekHard = (ws: PlannedWorkout[]) => ws.filter(notRace).reduce((s, w) => s + hardMinutes(w), 0);
const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayName = (iso: string) => DAY[(new Date(`${iso}T12:00:00`).getDay() + 6) % 7];
const pct = (n: number) => `${Math.round(n * 100)}%`;
const whole = (km: number) => `${Math.round(km)} km`;
const capText = (w: Pick<PlannedWorkout, 'range'>, minutes: number, perKm: number) => (w.range.unit === 'min' ? `${Math.floor(minutes)} min` : `${Math.floor((minutes / perKm) * 10) / 10} km`);

/** D2: the most of a week its long run should take. Small weeks lean on it more, and so do half and marathon blocks. */
export function longShare(runs: number, weekKm: number, phase: PhaseName, race?: RaceDistance): number {
  const base = runs <= 2 ? 0.6 : weekKm < 20 ? 0.5 : runs === 3 ? 0.4 : 0.35;
  return phase === 'taper' ? base : Math.max(base, race === 'marathon' ? 0.5 : race === 'half' ? 0.45 : 0);
}

/** C2: the shortest block that leaves room to build and taper safely. */
export const MIN_BLOCK_WEEKS: Record<RaceDistance, number> = { '5k': 6, '10k': 8, half: 10, marathon: 14 };
/** E4: easy or off days after a race. */
export const RECOVERY_DAYS: Record<RaceDistance, number> = { '5k': 3, '10k': 3, half: 7, marathon: 14 };

/**
 * B1: the longest run in the 30 days before a date, in minutes: runs done,
 * plus runs planned in earlier weeks (a week's own runs don't set its bar).
 * What the runner told us at sign-up holds for the first 30 days. 0 if there is none.
 */
export function longestBefore(plan: Plan, runs: FinishedRun[], date: string, weekIndex: number, runner?: CheckRunner): number {
  const from = addDays(date, -30);
  const perKm = minPerKm(runner);
  const planned = plan.workouts.filter((o) => o.weekIndex < weekIndex && o.date >= from && notRace(o) && !o.finishedRunId).map((o) => maxMinutesOf(o, perKm));
  const done = runs.filter((r) => r.date >= from && r.date < date).map((r) => Math.max(r.durationMin, r.distanceKm * perKm));
  const stated = runner && runner.experience !== 'none' && daysBetween(plan.startDate, date) <= 37 ? Math.max(sizesFor(runner).long.max, runner.longestRecentKm ?? 0) * perKm : 0;
  return Math.max(0, stated, ...planned, ...done);
}

/** Shrinks a range so its top end keeps within a number of minutes. */
export function capRange(range: Range, maxMinutes: number, perKm: number): Range {
  if (maxMinutes <= 0) return range;
  const cap = range.unit === 'min' ? Math.floor(maxMinutes) : Math.floor((maxMinutes / perKm) * 10) / 10;
  if (range.max <= cap) return range;
  const span = range.max - range.min;
  return { ...range, max: cap, min: Math.max(range.unit === 'min' ? 10 : 1, Math.round((cap - span) * 10) / 10) };
}

/** Kilometres that still fit a week's range, or its hard limit once the range is full. Undefined when no run fits either. */
export function roomLeft(input: CheckInput, weekIndex: number): number | undefined {
  const m = input.simple ? undefined : mileageOf(input, weekIndex);
  if (!m?.range || !m.limit) return undefined;
  return [m.range.max, m.limit].map((km) => km - m.total).find((km) => km >= MIN_EASY_KM);
}

/** A safe size for a new run on a date: the default, trimmed to the longest-run rule (B1) and to the distance left in the week. */
export function safeRange(input: CheckInput, weekIndex: number, date: string, range: Range): Range {
  const perKm = minPerKm(input.runner);
  const longest = longestBefore(input.plan, input.runs ?? [], date, weekIndex, input.runner);
  const room = roomLeft(input, weekIndex);
  const safe = longest > 0 ? capRange(range, longest * 1.1, perKm) : range;
  return room ? capRange(safe, room * perKm, perKm) : safe;
}

/** Sizes runs for one week of the plan, so that a week of them lands in its range. */
export function sizingFor(input: CheckInput, weekIndex: number, sizing: Sizing): Sizing {
  const { plan, goal, runner, runs = [] } = input;
  const aim = mileageOf(input, weekIndex)?.aim;
  if (!aim) return sizing;
  const week = plan.weeks[weekIndex];
  const usualRuns = goal.habit.runsPerWeek || goal.habit.days.length || 3;
  return {
    ...sizing,
    weeklyKm: aim,
    runsPerWeekNow: week.isRecovery || week.phase === 'taper' ? week.targetRuns : usualRuns,
    longestRecentKm: longestBefore(plan, runs, week.startDate, weekIndex, runner) / minPerKm(runner) || sizing.longestRecentKm,
  };
}

/** Estimates aren't exact, so half a kilometre never tips a week over. */
const SLACK_KM = 0.5;
/** A full week under this share of its range is notably low. */
const LOW_SHARE = 0.75;
/** Under this usual distance there is little room for race sessions, and easy running does more. */
const SMALL_WEEK_KM = 20;
const smallWeek = (m?: WeekMileage) => (m?.usual ?? 0) < SMALL_WEEK_KM;
const rangeKm = (r: { min: number; max: number }) => `${r.min} to ${r.max} km`;

/** The fixes for a week that is too big: take its last run out, or shorten it to fit the range, or only the limit if the range would cut it by more than half. */
function trimToFit(workouts: PlannedWorkout[], m: WeekMileage, perKm: number): Pick<Finding, 'workoutId' | 'fixes' | 'maxMinutes' | 'maxText'> {
  const last = [...workouts].reverse().find((w) => notRace(w) && !w.finishedRunId);
  if (!last) return {};
  const size = kmOf(last, perKm);
  const rooms = [m.range?.max ?? 0, m.limit ?? 0].map((km) => km - (m.total - size)).filter((km) => km >= MIN_EASY_KM);
  const room = rooms.find((km) => km >= size / 2) ?? rooms.at(-1);
  if (!room || CATALOG[last.type].hard) return { workoutId: last.id, fixes: ['remove'] };
  return { workoutId: last.id, fixes: ['shorten', 'remove'], maxMinutes: room * perKm, maxText: capText(last, room * perKm, perKm) };
}

/** How long bones and tendons need to catch up with a new runner's fitness. */
const NEW_RUNNER_WEEKS = 12;

/** Weeks with running in them before this one: those already run, plus the ones planned since the last run. */
function weeksOfRunning(plan: Plan, runs: FinishedRun[], week: Week): number {
  const done = runs.map((r) => r.date).filter((d) => d < week.startDate);
  const last = done.reduce((a, b) => (a > b ? a : b), '');
  const planned = plan.workouts.filter((w) => w.weekIndex < week.index && w.date > last).map((w) => w.date);
  return new Set([...done, ...planned].map(mondayOf)).size;
}

// The codebook ----------------------------------------------------------------

const H22 = 'Haugen 2022';

export const RULES: Rule[] = [
  // A. Intensity and recovery
  {
    id: 'A1', area: 'A', tier: 'absolute', evidence: 'Strong',
    title: 'About 80% of weekly running time is easy, and never less than 75%',
    why: 'Successful endurance runners at every level train mostly easy, with hard work on top. Polarized and pyramidal splits performed about the same for trained runners.',
    source: 'Haugen 2022; Seiler 2024; Oliveira 2024',
    check: ({ workouts, perKm }) => {
      const total = volume(workouts, perKm);
      const hard = weekHard(workouts);
      if (total <= 0 || hard / total <= 0.25) return [];
      const last = [...workouts].reverse().find(isHard);
      return [{ kind: 'limit', workoutId: last?.id, fixes: ['easy', 'remove'], message: `About ${pct(hard / total)} of this week is hard. At least 75% has to be easy: add an easy run or make a session easy.` }];
    },
  },
  {
    id: 'A2', area: 'A', tier: 'absolute', evidence: 'Coaching practice',
    title: 'At most 2 hard sessions a week, long run not counted. 3 only for experienced runners in the race-specific phase',
    why: 'Top runners do 1 to 2 interval sessions plus a long run each week, the rest easy.',
    source: H22,
    check: ({ workouts, runner, week }) => {
      const hard = workouts.filter(isHard);
      const limit = runner.experience === 'lots' && week.phase === 'peak' ? 3 : 2;
      return hard.length > limit
        ? [{ kind: 'limit', workoutId: hard[limit].id, fixes: ['easy', 'remove'], message: `${hard.length} hard sessions this week. ${limit} is the most your body can absorb (the long run doesn’t count).` }]
        : [];
    },
  },
  {
    id: 'A3', area: 'A', tier: 'absolute', evidence: 'Moderate',
    title: 'Never two hard days in a row: at least one easy or rest day between hard sessions',
    why: 'Recovery takes 24 to 48 hours after threshold work and at least 48 hours after high-intensity work.',
    source: 'Stanley 2013',
    check: ({ plan, workouts }) => {
      const out: Hit[] = [];
      for (const w of workouts.filter(isHard)) {
        const next = plan.workouts.find((o) => o.date === addDays(w.date, 1) && isHard(o));
        if (next) out.push({ kind: 'limit', workoutId: next.id, fixes: ['easy', 'remove'], message: `${dayName(w.date)} and ${dayName(next.date)} are both hard. Put an easy or rest day between them.` });
      }
      return out;
    },
  },
  {
    id: 'A4', area: 'A', tier: 'absolute', evidence: 'Coaching practice',
    title: 'No hard session the day after a long run',
    why: 'A long run is a hard day for recovery purposes.',
    check: ({ plan, workouts }) => {
      const out: Hit[] = [];
      for (const w of workouts.filter(isLong)) {
        const next = plan.workouts.find((o) => o.date === addDays(w.date, 1) && isHard(o));
        if (next) out.push({ kind: 'limit', workoutId: next.id, fixes: ['easy', 'remove'], message: `${dayName(next.date)}'s session comes the day after your long run. Make it easy or move it.` });
      }
      return out;
    },
  },
  {
    id: 'A5', area: 'A', tier: 'tip', evidence: 'Coaching practice',
    title: 'Easy runs stay conversational',
    why: 'Easy runs done too fast eat into the recovery that hard days need.',
    check: ({ workouts, week }) =>
      week.index === 0 && workouts.some((w) => w.type === 'easy') ? [{ kind: 'limit', message: 'Easy means you could hold a conversation. If you can’t, slow down.' }] : [],
  },
  {
    id: 'A6', area: 'A', tier: 'absolute', evidence: 'Coaching practice',
    title: 'Every quality session starts with a 10 to 15 min easy warm-up and ends with a cool-down',
    why: 'Standard practice before fast running.',
    appliedBy: 'Built into every quality workout',
    check: ({ workouts }) => {
      const bad = workouts.filter(isHard).find((w) => {
        const warm = w.steps.find((s) => s.kind === 'warmup');
        return !warm || stepSeconds(warm) < 600 || !w.steps.some((s) => s.kind === 'cooldown');
      });
      return bad ? [{ kind: 'limit', workoutId: bad.id, fixes: ['remove'], message: `${CATALOG[bad.type].label} needs a 10 to 15 min easy warm-up and a cool-down.` }] : [];
    },
  },
  {
    id: 'A7', area: 'A', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Threshold work per session: about 20 to 50 min continuous, or up to about 10% of weekly distance as intervals',
    why: 'Top runners do 20 to 50 min threshold runs and 30 to 75 min of threshold intervals. Scaled down for recreational runners.',
    source: H22,
    check: ({ workouts }) => {
      const big = workouts.find((w) => (w.type === 'tempo' || w.type === 'threshold') && hardMinutes(w) > 50);
      return big ? [{ kind: 'limit', workoutId: big.id, message: `${Math.round(hardMinutes(big))} min of threshold work is a lot for one session. Keep it to about 20 to 50.` }] : [];
    },
  },
  {
    id: 'A8', area: 'A', tier: 'guideline', evidence: 'Coaching practice',
    title: 'VO2max interval work per session is at most about 8% of weekly distance, and never over 10 km',
    why: 'A common coaching limit (Jack Daniels’ system).',
    check: ({ workouts, perKm }) => {
      const weekKm = volume(workouts, perKm) / perKm;
      const big = workouts.find((w) => (w.type === 'vo2max' || w.type === 'intervals') && hardMinutes(w) / 5 > Math.min(10, Math.max(3, weekKm * 0.08)));
      return big ? [{ kind: 'limit', workoutId: big.id, message: 'That’s a big dose of fast running for this week. Keep hard intervals to about 8% of weekly distance.' }] : [];
    },
  },

  // B. Load and progression
  {
    id: 'B1', area: 'B', tier: 'absolute', evidence: 'Moderate', beginnerSafe: true,
    title: 'No single run more than 10% longer than your longest run in the past 30 days',
    why: 'In 5,205 runners, runs 10 to 30% longer had a 64% higher overuse-injury rate, and runs over 100% longer more than doubled it.',
    source: 'Frandsen 2025',
    check: ({ plan, runs, runner, workouts, perKm }) => {
      const out: Hit[] = [];
      for (const w of workouts.filter(notRace)) {
        const longest = longestBefore(plan, runs, w.date, w.weekIndex, runner);
        if (longest > 0 && maxMinutesOf(w, perKm) > longest * 1.1 + 0.5) {
          const cap = Math.floor(longest * 1.1);
          const maxText = capText(w, cap, perKm);
          out.push({
            kind: 'limit', workoutId: w.id, maxMinutes: cap, maxText, fixes: ['shorten', 'remove'],
            message: `${dayName(w.date)}'s run is up to ${pct(maxMinutesOf(w, perKm) / longest - 1)} longer than your longest run in the last 30 days. Keep it to ${maxText} or less.`,
          });
        }
      }
      return out;
    },
  },
  {
    id: 'B2', area: 'B', tier: 'absolute', evidence: 'Limited',
    title: 'Weekly distance stays within about 30% of what you usually run',
    why: 'Legs need weeks to get used to more distance. How big a jump is too big isn’t settled. Two studies saw more injuries after jumps of more than 20 to 30%, one of them possibly by chance, and the largest study found no link with week-to-week change. So this is a wide safety line, not a target. Very small weeks get 3 km of room instead.',
    source: 'Nielsen 2014; Damsted 2019; Frandsen 2025',
    check: ({ workouts, mileage: m, perKm }) => {
      if (!m?.usual || !m.limit || m.kind === 'taper' || m.total <= m.limit + SLACK_KM) return [];
      return [{ kind: 'limit', ...trimToFit(workouts, m, perKm), message: `About ${whole(m.total)} is a big jump from the ${whole(m.usual)} you usually run. Keep this week to ${whole(m.limit)} at most.` }];
    },
  },
  {
    id: 'B3', area: 'B', tier: 'guideline', evidence: 'Coaching practice',
    title: 'A lighter week, 20 to 40% less distance, every 3 to 4 weeks',
    why: 'Coaches use these weeks to let the training sink in. There is little direct research.',
    source: 'Pfitzinger & Douglas, Advanced Marathoning',
    phases: ['base', 'build', 'peak'],
    check: ({ mileage: m }) =>
      m?.kind === 'lighter' && m.usual && m.limit && m.total > Math.max(m.usual * 0.85, m.range?.max ?? 0) + SLACK_KM && m.total <= m.limit + SLACK_KM
        ? [{ kind: 'limit', message: `This is your lighter week. About ${m.range ? rangeKm(m.range) : '20 to 40% less than usual'} lets the last few weeks sink in.` }]
        : [],
  },
  {
    id: 'B4', area: 'B', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Don’t raise distance and intensity in the same week',
    why: 'Changing one load at a time keeps the jump manageable.',
    check: ({ workouts, previous, mileage: m }) => {
      if (!previous?.workouts.some(notRace) || !m?.usual) return [];
      const more = m.total > m.usual * 1.05;
      const harder = workouts.filter(isHard).length > previous.workouts.filter(isHard).length;
      return more && harder ? [{ kind: 'limit', message: 'This week adds both distance and hard sessions. Raising one at a time is easier on your legs.' }] : [];
    },
  },
  {
    id: 'B5', area: 'B', tier: 'guideline', evidence: 'Coaching practice',
    title: 'After 2 or more weeks off, restart at about half your previous weekly distance',
    why: 'Fitness comes back quickly. Bones and tendons take a little longer to be ready for the pounding.',
    check: ({ mileage: m }) =>
      m?.kind === 'comeback' && m.range && m.limit && m.total > m.range.max + SLACK_KM && m.total <= m.limit + SLACK_KM
        ? [{ kind: 'limit', message: `Welcome back. After two weeks off, about ${rangeKm(m.range)} is a kind first week.` }]
        : [],
  },
  {
    id: 'B6', area: 'B', tier: 'absolute', evidence: 'Coaching practice',
    title: 'At least one full rest day a week for beginners and improvers',
    why: 'Newer runners need more recovery between runs.',
    check: ({ runner, workouts }) => {
      if (runner.mode === 'self-planner') return [];
      const days = new Set(workouts.map((w) => w.date));
      return days.size >= 7 ? [{ kind: 'limit', workoutId: workouts[workouts.length - 1]?.id, fixes: ['remove'], message: 'Every day has a run. Keep one day free, because rest is when you get stronger.' }] : [];
    },
  },
  {
    id: 'B7', area: 'B', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Build weekly distance steadily: hold it, or add up to about 10%',
    why: 'Regular weeks of a similar size are what fitness is built on, and small steps are easier to keep up. The famous 10% rule is a habit, not a proven limit: in the trial that tested it, new runners who followed it got hurt as often as those who built up faster.',
    source: 'Buist 2008; Damsted 2018',
    check: ({ week, mileage: m }) => {
      if (!m?.range || !m.usual || !m.limit) return [];
      if ((m.kind === 'steady' || m.kind === 'build') && m.total > m.range.max + SLACK_KM && m.total <= m.limit + SLACK_KM) {
        return [{ kind: 'limit', message: `About ${whole(m.total)} is a step up from your usual ${whole(m.usual)}. ${rangeKm(m.range)} would be a steadier week.` }];
      }
      if (m.kind === 'recovery' && m.total > m.range.max + SLACK_KM) {
        return [{ kind: 'limit', message: `Your race is only just behind you. About ${rangeKm(m.range)} is plenty this week.` }];
      }
      const built = m.count >= week.targetRuns && m.kind !== 'recovery' && m.kind !== 'taper' && m.kind !== 'lighter';
      return built && m.total < m.range.min * LOW_SHARE
        ? [{ kind: 'missing', message: `About ${whole(m.total)} is well under your usual ${whole(m.usual)}. Fine for a quiet week. To keep building, make a run or two longer.` }]
        : [];
    },
  },

  // C. Block structure
  {
    id: 'C1', area: 'C', tier: 'absolute', evidence: 'Coaching practice',
    title: 'A block runs base, then build, then race-specific, then taper',
    why: 'Top runners move from general high-volume work to race-specific work.',
    source: H22,
    appliedBy: 'Block frame',
    phases: ['base'],
    check: ({ workouts }) => {
      const s = workouts.find((w) => w.type === 'racepace' || w.type === 'longpace' || w.type === 'vo2max' || w.type === 'intervals');
      return s ? [{ kind: 'limit', workoutId: s.id, fixes: ['easy', 'remove'], message: `${CATALOG[s.type].label} belongs later in the block. Base is for general, mostly easy work.` }] : [];
    },
  },
  {
    id: 'C2', area: 'C', tier: 'absolute', evidence: 'Coaching practice',
    title: 'Minimum block length: 6 weeks for 5 km, 8 for 10 km, 10 for half marathon, 14 for marathon',
    why: 'Enough time to build up gently and still arrive rested.',
    appliedBy: 'Race setup',
    check: ({ plan, goal, week }) =>
      goal.race && week.index === (plan.blockStart ?? 0) && plan.weeks.length - week.index < MIN_BLOCK_WEEKS[goal.race.distance]
        ? [{ kind: 'missing', message: `This block is ${plan.weeks.length - week.index} weeks. This race needs at least ${MIN_BLOCK_WEEKS[goal.race.distance]}.` }]
        : [],
  },
  {
    id: 'C3', area: 'C', tier: 'absolute', evidence: 'Coaching practice',
    title: 'The first 2 weeks of a block build distance: mostly easy, at most 1 hard session, strides are fine',
    why: 'Top runners start a block at 40 to 60% of peak weekly volume and build over 8 to 12 weeks.',
    source: H22,
    check: ({ plan, goal, week, workouts }) => {
      const inBlock = week.index - (plan.blockStart ?? 0);
      if (!goal.race || inBlock < 0 || inBlock > 1) return [];
      const hard = workouts.filter(isHard);
      return hard.length > 1
        ? [{ kind: 'limit', workoutId: hard[1].id, fixes: ['easy', 'remove'], message: `Week ${inBlock + 1} of your block: one hard session at most. Build easy distance first (strides are fine).` }]
        : [];
    },
  },
  {
    id: 'C4', area: 'C', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Base-phase quality is limited to strides, hills and light tempo',
    why: 'Builds the aerobic base before harder work.',
    phases: ['base'],
    check: ({ goal, workouts }) => {
      if (!goal.race) return [];
      const t = workouts.find((w) => w.type === 'threshold');
      return t ? [{ kind: 'limit', workoutId: t.id, message: 'Threshold work can wait for the build phase. In base, stick to strides, hills and light tempo.' }] : [];
    },
  },
  {
    id: 'C5', area: 'C', tier: 'absolute', evidence: 'Moderate',
    title: 'Workouts become more race-specific as the race nears',
    why: 'Race-pace volume rises toward the main race.',
    source: H22,
    phases: ['peak'],
    check: ({ goal, week, workouts, mileage }) => {
      if (!goal.race || week.isRecovery || workouts.filter(notRace).length === 0 || smallWeek(mileage)) return [];
      const longRace = goal.race.distance === 'half' || goal.race.distance === 'marathon';
      const ok = longRace
        ? workouts.some((w) => w.type === 'longpace' || w.type === 'racepace')
        : workouts.some((w) => w.type === 'racepace' || w.type === 'intervals' || w.type === 'threshold');
      return ok ? [] : [{ kind: 'missing', message: longRace ? 'Race-specific week: add a long run with goal-pace segments or a race-pace session.' : 'Race-specific week: include a session at or near race pace.' }];
    },
  },
  {
    id: 'C6', area: 'C', tier: 'guideline', evidence: 'Coaching practice',
    title: 'The peak week comes just before the taper',
    why: 'The highest load lands where there is time to absorb it.',
    phases: ['peak'],
    check: ({ plan, week, workouts, perKm }) => {
      const lastPeak = plan.phases.find((p) => p.name === 'peak')?.endWeek;
      if (week.index !== lastPeak || week.isRecovery || volume(workouts, perKm) === 0) return [];
      const biggest = Math.max(0, ...plan.weeks.filter((w) => w.index < week.index).map((w) => volume(plan.workouts.filter((x) => x.weekIndex === w.index), perKm)));
      return volume(workouts, perKm) < biggest * 0.95 ? [{ kind: 'missing', message: 'Your biggest week should be this one, just before the taper.' }] : [];
    },
  },

  // D. Long runs
  {
    id: 'D1', area: 'D', tier: 'absolute', evidence: 'Coaching practice',
    title: 'One long run every build week, for goals of 10 km and up',
    why: 'A weekly long run is standard across distance runners.',
    source: H22,
    phases: ['build', 'peak'],
    distances: ['10k', 'half', 'marathon'],
    check: ({ workouts }) =>
      workouts.filter(notRace).length >= 2 && !workouts.some(isLong) ? [{ kind: 'missing', message: 'No long run this week. Make one run your long run.' }] : [],
  },
  {
    id: 'D2', area: 'D', tier: 'guideline', evidence: 'Coaching practice',
    title: 'The long run is at most about 35% of the week’s distance, or 40% if you run 3 times a week or fewer. Before a half or a marathon it can reach 45 to 50%',
    why: 'Keeps one run from dominating the week. Runners on fewer days a week can let it take a bigger share, and so can popular half and marathon plans.',
    source: 'Pfitzinger & Douglas, Advanced Marathoning; Hudson, Run Faster; Higdon, Marathon',
    check: ({ workouts, goal, week, perKm }) => {
      const long = workouts.find(isLong);
      const runs = workouts.filter(notRace);
      // Under about 20 km a week the shares say little: a useful long run is naturally a big part of it.
      if (!long || runs.length < 3 || volume(workouts, perKm) < 20 * perKm) return [];
      const most = longShare(runs.length, volume(workouts, perKm) / perKm, week.phase, goal.race?.distance);
      const share = minutesOf(long, perKm) / volume(workouts, perKm);
      return share > most + 0.02 ? [{ kind: 'limit', workoutId: long.id, message: `Your long run is ${pct(share)} of the week. Aim for about ${pct(most)} or less.` }] : [];
    },
  },
  {
    id: 'D3', area: 'D', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Long runs are capped at about 3 hours',
    why: 'Top marathoners run 75 to 165 min. Beyond that, injury cost rises faster than benefit.',
    source: H22,
    check: ({ workouts, perKm }) => {
      const long = workouts.find((w) => isLong(w) && maxMinutesOf(w, perKm) > 180);
      return long ? [{ kind: 'limit', workoutId: long.id, message: 'This long run could go past 3 hours. Stopping there gives you the benefit without the extra wear.' }] : [];
    },
  },
  {
    id: 'D4', area: 'D', tier: 'absolute', evidence: 'Moderate',
    title: 'Half and full marathon builds include at least 3 long runs with goal-pace segments in the race-specific phase',
    why: 'Marathoners run long runs near marathon pace in the specific phase.',
    source: H22,
    phases: ['peak'],
    distances: ['half', 'marathon'],
    check: ({ plan, week, mileage }) => {
      const peak = plan.phases.find((p) => p.name === 'peak');
      const build = plan.phases.find((p) => p.name === 'build');
      if (!peak || week.index !== peak.endWeek || smallWeek(mileage)) return [];
      const from = build?.startWeek ?? peak.startWeek;
      const n = plan.workouts.filter((w) => w.type === 'longpace' && w.weekIndex >= from && w.weekIndex <= peak.endWeek).length;
      return n < 3 ? [{ kind: 'missing', message: `${n} of 3 long runs with goal-pace segments so far. Add ${3 - n} more before the taper.` }] : [];
    },
  },
  {
    id: 'D5', area: 'D', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Marathon builds include at least 2 long runs of 28 to 35 km (or about 2.5 h) before the taper',
    why: 'Top marathoners run 30 to 40 km in the specific phase.',
    source: H22,
    phases: ['peak'],
    distances: ['marathon'],
    check: ({ plan, week, perKm }) => {
      const peak = plan.phases.find((p) => p.name === 'peak');
      if (!peak || week.index !== peak.endWeek) return [];
      const n = plan.workouts.filter((w) => isLong(w) && w.weekIndex <= peak.endWeek && maxMinutesOf(w, perKm) >= 150).length;
      return n < 2 ? [{ kind: 'missing', message: `${n} of 2 big long runs (28 km or about 2.5 h) before the taper.` }] : [];
    },
  },
  {
    id: 'D6', area: 'D', tier: 'tip', evidence: 'Strong',
    title: 'Long runs over 90 min practise race fuelling: about 30 to 60 g of carbohydrate an hour',
    why: 'Up to 60 g an hour is recommended for 2 to 3 hour efforts.',
    source: 'Jeukendrup 2014',
    check: ({ workouts, perKm }) => {
      const long = workouts.find((w) => isLong(w) && maxMinutesOf(w, perKm) > 90);
      return long ? [{ kind: 'limit', workoutId: long.id, message: 'Over 90 minutes: practise fuelling, about 30 to 60 g of carbs an hour.' }] : [];
    },
  },

  {
    id: 'D7', area: 'D', tier: 'absolute', evidence: 'Coaching practice',
    title: 'One long run a week, no more',
    why: 'A long run needs a few days to recover from. Two or three in a week stack that fatigue and raise injury risk without adding endurance.',
    source: 'Haugen 2022; Pfitzinger & Douglas, Advanced Marathoning',
    check: ({ workouts }) => {
      const longs = workouts.filter(isLong);
      return longs.length > 1
        ? [{ kind: 'limit', workoutId: longs[1].id, fixes: ['easy', 'remove'], message: `You already have a long run on ${dayName(longs[0].date)}. One long run a week is enough: make this one an easy run.` }]
        : [];
    },
  },
  {
    id: 'D8', area: 'D', tier: 'guideline', evidence: 'Coaching practice',
    title: 'The long run is clearly longer than your easy runs, about 1.5 to 2 times as far',
    why: 'Its job is to stretch your endurance. If it is barely longer than your other runs, it is just another easy run.',
    source: 'Pfitzinger & Douglas, Advanced Marathoning; Daniels, Running Formula',
    check: ({ week, workouts, perKm }) => {
      if (week.isRecovery || week.phase === 'taper') return [];
      const long = workouts.find(isLong);
      const others = workouts.filter((w) => notRace(w) && !isLong(w) && !isHard(w) && w.type !== 'showup');
      if (!long || others.length === 0) return [];
      const biggest = Math.max(...others.map((w) => minutesOf(w, perKm)));
      return minutesOf(long, perKm) < biggest * 1.3
        ? [{ kind: 'limit', workoutId: long.id, message: 'Your long run is barely longer than your easy runs. Make it about 1.5 to 2 times an easy run.' }]
        : [];
    },
  },

  // E. Taper and racing
  {
    id: 'E1', area: 'E', tier: 'absolute', evidence: 'Strong',
    title: 'Taper: cut volume 40 to 60% over the final 2 weeks (about 1 week for 5 to 10 km), keeping intensity and how often you run',
    why: 'The best-performing taper in a meta-analysis.',
    source: 'Bosquet 2007',
    phases: ['taper'],
    check: ({ workouts, mileage: m, perKm }) => {
      if (m?.kind !== 'taper' || !m.limit || !m.peak) return [];
      const share = m.total / m.peak;
      if (m.total > m.limit + SLACK_KM) return [{ kind: 'limit', ...trimToFit(workouts, m, perKm), message: `${share < 0.95 ? `This taper week is only ${pct(1 - share)} below your biggest week` : 'This taper week is as big as your biggest week'}. Cut about 40 to 60%, so you arrive rested.` }];
      if (!smallWeek(m) && workouts.some(notRace) && !workouts.some((w) => isHard(w) || w.type === 'strides')) return [{ kind: 'missing', message: 'Keep a little intensity in the taper, like strides or a short race-pace session.' }];
      return [];
    },
  },
  {
    id: 'E2', area: 'E', tier: 'absolute', evidence: 'Coaching practice',
    title: 'Last hard session 3 to 5 days before the race',
    why: 'Typical elite practice: sharp enough to feel fast, far enough out to be fresh.',
    source: H22,
    phases: ['peak', 'taper'],
    check: ({ goal, workouts }) => {
      if (!goal.race) return [];
      const late = workouts.find((w) => isHard(w) && daysBetween(w.date, goal.race!.date) >= 0 && daysBetween(w.date, goal.race!.date) < 3);
      return late ? [{ kind: 'limit', workoutId: late.id, fixes: ['easy', 'remove'], message: `${dayName(late.date)}'s hard session is too close to race day. Keep the last one 3 to 5 days out.` }] : [];
    },
  },
  {
    id: 'E3', area: 'E', tier: 'tip', evidence: 'Coaching practice',
    title: 'Nothing new in race week: no new workouts, shoes or fuel',
    why: 'Race day is not the time to test.',
    check: ({ workouts }) => (workouts.some((w) => w.type === 'timetrial') ? [{ kind: 'limit', message: 'Race week: nothing new. Same shoes, same fuel, familiar sessions.' }] : []),
  },
  {
    id: 'E4', area: 'E', tier: 'absolute', evidence: 'Coaching practice',
    title: 'After a race, easy or off: 1 to 2 weeks after a marathon, 3 to 7 days after a half, 2 to 3 days after 5 to 10 km',
    why: 'Top marathoners take 7 to 14 days easy or off.',
    source: H22,
    check: ({ goal, workouts }) => {
      if (!goal.race) return [];
      const days = RECOVERY_DAYS[goal.race.distance];
      const soon = workouts.find((w) => notRace(w) && (isHard(w) || isLong(w)) && daysBetween(goal.race!.date, w.date) > 0 && daysBetween(goal.race!.date, w.date) <= days);
      return soon ? [{ kind: 'limit', workoutId: soon.id, fixes: ['easy', 'remove'], message: `Too soon after your race. Keep the ${days} days after it easy or off.` }] : [];
    },
  },
  {
    id: 'E5', area: 'E', tier: 'guideline', evidence: 'Coaching practice',
    title: 'At most 2 to 3 marathons a year',
    why: 'Top marathoners build for two marathons a year.',
    source: H22,
    appliedBy: 'Race setup',
  },

  // F. Health and body
  {
    id: 'F1', area: 'F', tier: 'absolute', evidence: 'Coaching practice', beginnerSafe: true,
    title: 'Pain that changes how you run means stop and use the injury pause',
    why: 'Injury is the main reason beginners quit. The injury pause freezes your streak so you never have to run through pain.',
    source: 'Relph 2023',
    appliedBy: 'Injury pause',
  },
  {
    id: 'F2', area: 'F', tier: 'absolute', evidence: 'Coaching practice', beginnerSafe: true,
    title: 'Fever, or symptoms below the neck (chest, body aches): no running. A head cold only: easy running at most',
    why: 'The widely used “neck check” in sports medicine.',
    appliedBy: 'Sick check-in',
  },
  {
    id: 'F3', area: 'F', tier: 'guideline', evidence: 'Moderate',
    title: 'Strength training 2 to 3 times a week, lighter in race weeks',
    why: 'Improved running economy by about 2 to 8% in most studies.',
    source: 'Blagrove 2018',
  },
  { id: 'F4', area: 'F', tier: 'tip', evidence: 'Limited', title: 'Aim for 8 hours of sleep', why: 'Young athletes sleeping under 8 hours were injured more often.', source: 'Gao 2019' },
  { id: 'F5', area: 'F', tier: 'tip', evidence: 'Strong', title: 'Eat enough to fuel your training', why: 'Under-fuelling harms health and performance.', source: 'IOC consensus 2023' },

  // G. Beginners
  {
    id: 'G1', area: 'G', tier: 'absolute', evidence: 'Coaching practice', beginnerSafe: true,
    title: 'Consistency first: a weekly run count, any days, any length',
    why: 'Most beginners quit, so staying with it is the first goal.',
    source: 'Relph 2023',
    appliedBy: 'Weekly run count',
  },
  {
    id: 'G2', area: 'G', tier: 'guideline', evidence: 'Coaching practice',
    title: 'Start with easy running, then add harder kinds one at a time',
    why: 'Your heart and lungs get fitter within weeks, but bones and tendons take months. A few easy weeks give them a head start. You can open any kind of run early if you want to.',
    check: ({ workouts, stage }) => {
      const locked = workouts.find((w) => notRace(w) && CATALOG[w.type].unlockStage > stage);
      return locked ? [{ kind: 'limit', workoutId: locked.id, fixes: ['easy', 'remove'], message: `${CATALOG[locked.type].label} is a bit early on your path. An easy run would do more for you this week, but it’s your call.` }] : [];
    },
  },
  {
    id: 'G3', area: 'G', tier: 'guideline', evidence: 'Limited', beginnerSafe: true,
    title: 'Start small and progress slowly: run-walk is fine, and the first week stays short',
    why: 'Heavier novices running over 3 km in week one had more injuries. Couch-to-5k dropouts cited a jump at week 5.',
    source: 'Nielsen 2014; Relph 2023',
    check: ({ runner, workouts, week, perKm }) => {
      if (runner.experience !== 'none' || week.index > 5) return [];
      const big = workouts.find((w) => notRace(w) && maxMinutesOf(w, perKm) > (week.index === 0 ? 30 : 40));
      return big ? [{ kind: 'limit', workoutId: big.id, message: `${dayName(big.date)}'s run is long for your first weeks. Start with 20 to 30 minutes, run-walk is fine.` }] : [];
    },
  },
  {
    id: 'G6', area: 'G', tier: 'guideline', evidence: 'Moderate', beginnerSafe: true,
    title: 'In your first 12 weeks of regular running, keep it to one hard session a week',
    why: 'You will feel ready for more before your legs are. New bone can take three months or longer to form, and tendons respond best to more than 12 weeks of steady loading. New runners also get hurt about twice as often per hour as regular runners. One hard session gives you most of the benefit and leaves room to recover.',
    source: 'Warden 2021 (bone); Bohm 2015 (tendon); Videbæk 2015 (injury rates)',
    check: ({ plan, runs, runner, week, workouts }) => {
      if (!(runner.onBeginnerPath ?? runner.experience === 'none') || weeksOfRunning(plan, runs, week) >= NEW_RUNNER_WEEKS) return [];
      const hard = workouts.filter(isHard);
      return hard.length > 1
        ? [{ kind: 'limit', workoutId: hard[1].id, fixes: ['easy', 'remove'], message: `${hard.length} hard sessions this week. In your first 12 weeks we strongly suggest one: your fitness grows faster than your bones and tendons can. You decide.` }]
        : [];
    },
  },
  {
    id: 'G4', area: 'G', tier: 'absolute', evidence: 'Moderate', beginnerSafe: true,
    title: 'The 10% longest-run rule, the pain rule and the sickness rule apply from the first run',
    why: 'These three protect every runner, from day one.',
    source: 'Frandsen 2025',
    appliedBy: 'Always on',
  },
  {
    id: 'G5', area: 'G', tier: 'absolute', evidence: 'Coaching practice',
    title: 'Run/walk is for absolute beginners only, as their version of the easy run',
    why: 'Walk breaks help brand-new runners adapt. Once you can run 30 minutes non-stop, easy running builds more fitness, so run/walk is retired.',
    source: 'Relph 2023; Couch to 5K (NHS)',
    appliedBy: 'Workout choices',
    check: ({ runner, workouts }) => {
      if (runner.experience === 'none') return [];
      const rw = workouts.find((w) => w.type === 'runwalk');
      return rw ? [{ kind: 'limit', workoutId: rw.id, fixes: ['easy', 'remove'], message: 'Run/walk is for absolute beginners. Make it an easy run instead.' }] : [];
    },
  },
];

/** How to follow each rule, in plain words. */
const HOW: Record<string, string> = {
  A1: 'Count your week in minutes. Hard minutes (tempo, threshold, intervals) should be about one in five. If a week feels heavy, turn a session into an easy run.',
  A2: 'Pick your two key sessions for the week first, then fill the rest with easy running. The long run doesn’t count as one of the two.',
  A3: 'Put an easy run or a rest day between any two hard sessions, for example Tuesday and Friday rather than Tuesday and Wednesday.',
  A4: 'Treat the day after your long run as easy or rest. A common pattern is long run on Sunday, easy on Monday.',
  A5: 'Use the talk test: you should be able to speak in full sentences. If you can’t, slow down, even if it feels too slow.',
  A6: 'Jog easily for 10 to 15 minutes before the hard part and 5 to 10 minutes after. RunnX adds these to every quality workout for you.',
  A7: 'Keep the hard part of a tempo or threshold session to about 20 to 50 minutes in total. Split it into blocks with short jogs if that helps.',
  A8: 'Add up only the fast repeats, not the jogs. Keep that to about 8% of your week, which is often 3 to 6 km for recreational runners.',
  B1: 'Look at your longest run of the last month and add no more than 10%. If your longest was 60 minutes, your next one tops out at about 66.',
  B2: 'RunnX takes the biggest of your last four weeks as your usual, unless it stands out from the rest. If that’s 20 km, a week tops out at about 26.',
  B3: 'Every third or fourth week, plan about a quarter less. You will often feel fitter the week after.',
  B4: 'When you add distance, keep the number of hard sessions the same, and the other way round.',
  B5: 'After two or more weeks off, start again at about half what you used to run and build back over a few weeks.',
  B7: 'Repeat a week you were happy with, or add a couple of kilometres. Spread them over your runs rather than putting them all in one.',
  B6: 'Leave at least one day a week with no running at all. Walking, stretching or strength work is fine.',
  C1: 'Start with easy distance (base), then add sessions (build), then make them race-like (race-specific), then ease off (taper). The Full block view shows where you are.',
  C2: 'Choose a race date that leaves at least this many weeks. If the race is sooner, pick a shorter distance or treat it as a training run.',
  C3: 'In the first two weeks of a block, plan mostly easy runs with at most one harder session.',
  C4: 'In the base phase keep harder work light: a short tempo run, or strides and hills if you like them.',
  C5: 'As the race gets close, make your sessions look more like the race: goal-pace blocks, and long runs with goal-pace finishes for longer races.',
  C6: 'Plan your biggest week just before the taper starts, not earlier in the block.',
  D1: 'In build and race-specific weeks, make one run each week your long run.',
  D2: 'Add up your week. The long run is usually about a third of it, and up to half in a marathon block.',
  D3: 'Cap long runs at about 3 hours, even for marathons. Beyond that, the injury cost rises faster than the benefit.',
  D4: 'In the last weeks before the taper, add goal-pace blocks near the end of at least three long runs.',
  D5: 'Plan at least two long runs of 28 to 35 km (about 2.5 hours) before the marathon taper.',
  D6: 'On runs over 90 minutes, try a gel or sports drink every 20 to 30 minutes. Race day is not the day to try it first.',
  D7: 'Choose one day for your long run, often the weekend. Every other run that week is easy or a planned session.',
  D8: 'If your easy runs are about 6 km, a long run of 9 to 12 km is about right.',
  E1: 'In the last one to two weeks, cut your distance by about half but keep running on the same days, with a little pace.',
  E2: 'Do your last hard session 3 to 5 days before the race. After that, keep it easy with a few strides.',
  E3: 'Use the shoes, breakfast and fuel you trained with. Save the new kit for after the race.',
  E4: 'After the race, run easy or rest. Longer races need longer recovery.',
  E5: 'Plan no more than two or three marathons a year, with a full block for each.',
  F1: 'If pain makes you limp or change your stride, stop and turn on the injury pause. Your streak is frozen while you recover.',
  F2: 'Do the neck check: head cold only, an easy run is fine. Fever, chest or body aches, rest.',
  F3: 'Two or three short sessions a week of squats, lunges, calf raises and core work. Keep them light in race week.',
  F4: 'Aim for about 8 hours a night, especially in big training weeks.',
  F5: 'Eat enough on training days, especially carbohydrate around long and hard runs. Being hungry all the time is a warning sign.',
  G1: 'Pick how many times a week you’ll run. Any day and any length counts.',
  G2: 'Keep most runs easy at first. Each week you keep opens a new kind of run, and a timed effort opens them all. You can also open one yourself.',
  G3: 'Keep your first runs to 20 to 30 minutes, with walk breaks if you like.',
  G6: 'Pick one day for your hard session and keep the other runs easy enough to chat. Want more? Make an easy run a little longer, or add strides. If you do plan two, leave two or three easy days between them and drop one if anything aches.',
  G4: 'Never add more than 10% to your longest run, stop if pain changes how you run, and rest when you are sick.',
  G5: 'Absolute beginners use run/walk as their easy run. Everyone else plans easy runs.',
};
for (const rule of RULES) rule.how = HOW[rule.id];

// Engine --------------------------------------------------------------------

export interface CheckInput {
  plan: Plan;
  goal: Goal;
  runner: CheckRunner;
  runs?: FinishedRun[];
  /** Unlock stage (G2). Defaults to everything unlocked. */
  stage?: number;
  /** Absolute beginner on the weekly run count: only beginner-safe codes run. */
  simple?: boolean;
  today?: string;
}

function contextFor(input: CheckInput, weekIndex: number): RuleContext {
  const { plan, goal, runner, runs = [], stage = 5 } = input;
  const week = plan.weeks[weekIndex];
  const phase = plan.phases.find((p) => weekIndex >= p.startWeek && weekIndex <= p.endWeek);
  const of = (i: number) => (plan.weeks[i] ? { week: plan.weeks[i], workouts: plan.workouts.filter((w) => w.weekIndex === i) } : undefined);
  return {
    plan, goal, runner, runs, stage, week,
    perKm: minPerKm(runner),
    mileage: input.simple ? undefined : mileageOf(input, weekIndex),
    weekInPhase: weekIndex - (phase?.startWeek ?? 0),
    workouts: plan.workouts.filter((w) => w.weekIndex === weekIndex),
    previous: of(weekIndex - 1),
  };
}

const applies = (r: Rule, ctx: RuleContext) =>
  (!r.phases || r.phases.includes(ctx.week.phase)) && (!r.distances || (ctx.goal.race ? r.distances.includes(ctx.goal.race.distance) : false));

const TIER_ORDER: Record<Tier, number> = { absolute: 0, guideline: 1, tip: 2 };

export function checkWeek(input: CheckInput, weekIndex: number, rules: Rule[] = RULES): Finding[] {
  if (!input.plan.weeks[weekIndex]) return [];
  const ctx = contextFor(input, weekIndex);
  const out: Finding[] = [];
  for (const r of rules) {
    if (!r.check) continue;
    if (input.simple && !r.beginnerSafe) continue;
    if (!applies(r, ctx)) continue;
    for (const f of r.check(ctx)) out.push({ ...f, ruleId: r.id, tier: r.tier });
  }
  return out.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || (a.kind === b.kind ? 0 : a.kind === 'limit' ? -1 : 1));
}

export type WeekStatus = 'ready' | 'needs' | 'broken';
/** broken: an absolute code is broken. needs: an absolute code still needs something. */
export function weekStatus(findings: Finding[]): WeekStatus {
  if (findings.some((f) => f.tier === 'absolute' && f.kind === 'limit')) return 'broken';
  if (findings.some((f) => f.tier === 'absolute')) return 'needs';
  return 'ready';
}

export const ruleById = (id: string) => RULES.find((r) => r.id === id);

/** Rules that flag one run; the others judge the week as a whole. */
const PER_RUN = new Set(['A3', 'A4', 'A6', 'A7', 'A8', 'B1', 'C1', 'C4', 'D2', 'D3', 'D6', 'D7', 'D8', 'E2', 'E4', 'G2', 'G3', 'G5']);

export type Verdict = 'good' | 'ok' | 'warn' | 'blocked';

/**
 * How a change would land: runs the rules before and after on the changed
 * week and the two after it (B2 looks at the weeks before), and reports the worst
 * new limit. A blocked change can't be saved.
 */
export function judgeChange(input: CheckInput, after: Plan, weekIndex: number): { verdict: Verdict; reason: string; ruleId?: string } {
  const key = (f: Finding) => `${f.ruleId}:${PER_RUN.has(f.ruleId) ? f.workoutId : ''}`;
  const added: Finding[] = [];
  for (let i = weekIndex; i <= weekIndex + 2; i++) {
    const old = new Set(checkWeek(input, i).map(key));
    added.push(...checkWeek({ ...input, plan: after }, i).filter((f) => f.kind === 'limit' && !old.has(key(f))));
  }
  added.sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier]);
  const worst = added[0];
  if (!worst) return { verdict: 'good', reason: '' };
  const verdict = worst.tier === 'absolute' ? 'blocked' : worst.tier === 'guideline' ? 'warn' : 'ok';
  return { verdict, reason: worst.message, ruleId: worst.ruleId };
}

/** Workout types a runner can add: unlocked ones, and run/walk only for absolute beginners (G5). */
export function typesFor(stage: number, experience: Runner['experience'] = 'some'): WorkoutType[] {
  return (Object.keys(CATALOG) as WorkoutType[]).filter(
    (t) => t !== 'showup' && t !== 'timetrial' && CATALOG[t].unlockStage <= stage && (!CATALOG[t].beginnerOnly || experience === 'none'),
  );
}
