/**
 * Race reviews: an r/AdvancedRunning-style race report with the training
 * block that led to the race attached, so other runners can see how it was built.
 */
import { CATALOG } from './catalog';
import { addDays, prettyDate } from './dates';
import { weekResults } from './habitEngine';
import type { FinishedRun, Plan, RaceDistance, WorkoutType } from './types';

export type GoalLabel = 'A' | 'B' | 'C';

export interface ReviewGoal {
  label: GoalLabel;
  description: string;
  /** null = not answered yet. */
  achieved: boolean | null;
}

export interface ReviewSplit {
  label: string;
  timeSec: number;
}

/** Training block stats from plan start up to the day before the race. */
export interface BlockSummary {
  weeks: number;
  totalKm: number;
  runs: number;
  longestRunKm: number;
  peakWeekKm: number;
  keptWeeks: number;
  weeksKm: number[];
  /** Finished runs by workout type; runs not matched to a planned session count as 'extra'. */
  workoutsByType: Record<string, number>;
}

export interface RaceReview {
  id: string;
  createdAt: string;
  race: {
    name: string;
    /** ISO date, yyyy-mm-dd */
    date: string;
    distanceKm: number;
    location?: string;
    resultSec?: number;
    placing?: string;
  };
  goals: ReviewGoal[];
  splits: ReviewSplit[];
  training: string;
  preRace: string;
  raceStory: string;
  postRace: string;
  rating?: 1 | 2 | 3 | 4 | 5;
  blockSummary?: BlockSummary;
}

export type ReviewSection = 'training' | 'preRace' | 'raceStory' | 'postRace';

export interface SectionPrompt {
  title: string;
  prompt: string;
  hints: string[];
}

/** Guided prompts per section, adapted from the r/AdvancedRunning race report template. */
export const REVIEW_PROMPTS: Record<ReviewSection, SectionPrompt> = {
  training: {
    title: 'Training',
    prompt: 'How did the block go? What did you build, and what would you change?',
    hints: [
      'How many weeks, and how your weekly distance grew',
      'Key sessions and long runs that gave you confidence',
      'Missed weeks, niggles or illness, and how you adjusted',
      'How the taper felt',
    ],
  },
  preRace: {
    title: 'Pre-race',
    prompt: 'The days before and the morning of. What was your plan?',
    hints: [
      'Sleep, dinner and breakfast',
      'Warm-up and getting to the start',
      'Pacing strategy and fuelling plan',
      'Weather and how you felt',
    ],
  },
  raceStory: {
    title: 'Race',
    prompt: 'Walk through the race in chunks. Where did effort, mood or strategy change?',
    hints: [
      'The start: did you stick to your pace?',
      'The middle: fuelling, drinks, groups you ran with',
      'The hard part: when it got tough and what you did',
      'The finish',
    ],
  },
  postRace: {
    title: 'Post-race',
    prompt: 'What did you learn? Name what went well and what to do better.',
    hints: [
      'Three things that went well',
      'Three things to do better next time',
      'How recovery is going',
      "What's next",
    ],
  },
};

export const RACE_KM: Record<RaceDistance, number> = { '5k': 5, '10k': 10, half: 21.0975, marathon: 42.195 };

const GOAL_LABELS: GoalLabel[] = ['A', 'B', 'C'];

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Seconds to h:mm:ss, or m:ss under an hour. */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Parses h:mm:ss, mm:ss or plain seconds. Returns null when it can't. */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(':');
  if (parts.length === 0 || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  return Math.round(parts.map(Number).reduce((acc, p) => acc * 60 + p, 0));
}

/** Average pace as m:ss/km. */
export function paceFor(sec: number, km: number): string {
  if (!(km > 0) || !(sec > 0)) return '–';
  return `${formatDuration(sec / km)}/km`;
}

/** Distance label: race names for the standard distances, else km. */
export function distanceLabel(km: number): string {
  const named = (Object.keys(RACE_KM) as RaceDistance[]).find((d) => Math.abs(RACE_KM[d] - km) < 0.05);
  if (named === 'half') return 'Half marathon';
  if (named === 'marathon') return 'Marathon';
  if (named) return named.toUpperCase();
  return `${round1(km)} km`;
}

export function emptyBlockSummary(): BlockSummary {
  return { weeks: 0, totalKm: 0, runs: 0, longestRunKm: 0, peakWeekKm: 0, keptWeeks: 0, weeksKm: [], workoutsByType: {} };
}

/** Stats for the block from plan start up to (not including) race day. */
export function summariseBlock(plan: Plan, runs: FinishedRun[], raceDate: string): BlockSummary {
  const before = runs.filter((r) => r.date >= plan.startDate && r.date < raceDate);
  const weeks = plan.weeks.filter((w) => w.startDate <= raceDate);
  if (weeks.length === 0) return emptyBlockSummary();
  const lastDay = addDays(raceDate, -1);
  const results = weekResults({ ...plan, weeks }, before, lastDay);
  const weeksKm = results.map((r) => r.distanceKm);
  const byId = new Map(plan.workouts.map((w) => [w.id, w]));
  const byRun = new Map(plan.workouts.filter((w) => w.finishedRunId).map((w) => [w.finishedRunId as string, w]));
  const workoutsByType: Record<string, number> = {};
  for (const r of before) {
    const w = (r.plannedWorkoutId ? byId.get(r.plannedWorkoutId) : undefined) ?? byRun.get(r.id);
    const key: WorkoutType | 'extra' = w?.type ?? 'extra';
    workoutsByType[key] = (workoutsByType[key] ?? 0) + 1;
  }
  return {
    weeks: weeks.length,
    totalKm: round1(before.reduce((s, r) => s + r.distanceKm, 0)),
    runs: before.length,
    longestRunKm: round1(before.reduce((m, r) => Math.max(m, r.distanceKm), 0)),
    peakWeekKm: round1(Math.max(0, ...weeksKm)),
    keptWeeks: results.filter((r) => r.status === 'kept').length,
    weeksKm,
    workoutsByType,
  };
}

/** A new, blank review with A/B/C goals ready to fill in. */
export function emptyReview({
  id,
  date,
  distanceKm,
  name = '',
  createdAt = new Date().toISOString(),
  blockSummary,
}: {
  id: string;
  date: string;
  distanceKm: number;
  name?: string;
  createdAt?: string;
  blockSummary?: BlockSummary;
}): RaceReview {
  return {
    id,
    createdAt,
    race: { name, date, distanceKm },
    goals: GOAL_LABELS.map((label) => ({ label, description: '', achieved: null })),
    splits: [],
    training: '',
    preRace: '',
    raceStory: '',
    postRace: '',
    blockSummary,
  };
}

/** Goals hit out of goals written. */
export function goalsHit(review: RaceReview): { hit: number; total: number } {
  const set = review.goals.filter((g) => g.description.trim());
  return { hit: set.filter((g) => g.achieved === true).length, total: set.length };
}

/** Label for a workout type key in BlockSummary.workoutsByType. */
export function typeLabel(key: string): string {
  return key in CATALOG ? CATALOG[key as WorkoutType].label : 'Extra runs';
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim() || '–';

function longDate(iso: string): string {
  const [y] = iso.split('-');
  return `${prettyDate(iso)} ${y}`;
}

/** The review as r/AdvancedRunning-style markdown, ready to paste into a post. */
export function reviewToMarkdown(review: RaceReview): string {
  const { race } = review;
  const out: string[] = [];
  const section = (title: string, body: string[]) => {
    out.push(`### ${title}`, '', ...body, '');
  };

  const info = [
    `* **Name:** ${race.name.trim() || 'Untitled race'}`,
    `* **Date:** ${longDate(race.date)}`,
    `* **Distance:** ${distanceLabel(race.distanceKm)}`,
  ];
  if (race.location?.trim()) info.push(`* **Location:** ${race.location.trim()}`);
  if (race.resultSec) {
    info.push(`* **Time:** ${formatDuration(race.resultSec)}`);
    info.push(`* **Pace:** ${paceFor(race.resultSec, race.distanceKm)}`);
  }
  if (race.placing?.trim()) info.push(`* **Placing:** ${race.placing.trim()}`);
  if (review.rating) info.push(`* **Rating:** ${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)}`);
  section('Race Information', info);

  const goals = review.goals.filter((g) => g.description.trim());
  if (goals.length) {
    section('Goals', [
      '| Goal | Description | Completed? |',
      '|------|-------------|------------|',
      ...goals.map((g) => `| ${g.label} | ${cell(g.description)} | ${g.achieved === null ? '–' : g.achieved ? '*Yes*' : '*No*'} |`),
    ]);
  }

  if (review.splits.length) {
    let total = 0;
    section('Splits', [
      '| Split | Time | Total |',
      '|-------|------|-------|',
      ...review.splits.map((s) => {
        total += s.timeSec;
        return `| ${cell(s.label)} | ${formatDuration(s.timeSec)} | ${formatDuration(total)} |`;
      }),
    ]);
  }

  const training: string[] = [];
  if (review.training.trim()) training.push(review.training.trim(), '');
  const b = review.blockSummary;
  if (b && b.weeks > 0) {
    training.push(
      `* **Block:** ${b.weeks} weeks, ${b.runs} runs, ${b.totalKm} km`,
      `* **Peak week:** ${b.peakWeekKm} km`,
      `* **Longest run:** ${b.longestRunKm} km`,
      `* **Weeks kept to plan:** ${b.keptWeeks} of ${b.weeks}`,
    );
    const types = Object.entries(b.workoutsByType).sort((x, y) => y[1] - x[1]);
    if (types.length) training.push(`* **Sessions:** ${types.map(([k, n]) => `${typeLabel(k)} ×${n}`).join(', ')}`);
    training.push('', '**Weekly km:** ' + b.weeksKm.map((km, i) => `W${i + 1} ${km}`).join(' · '));
  }
  if (training.length) section('Training', training);

  if (review.preRace.trim()) section('Pre-race', [review.preRace.trim()]);
  if (review.raceStory.trim()) section('Race', [review.raceStory.trim()]);
  if (review.postRace.trim()) section('Post-race', [review.postRace.trim()]);

  out.push('*Made with RunnX*');
  return out.join('\n');
}
