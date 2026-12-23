/**
 * Reminder rules: who gets which nudge, and when. Pure, so the app and the
 * Edge Function share this one file (the app imports it as @/domain/reminders).
 * It has no imports on purpose: Supabase bundles it as is.
 *
 * One a day and four a week at most, nothing in quiet hours, and silence when
 * the runner is paused, already ran, or moved the run.
 */

export type ReminderKind = 'run' | 'beginner' | 'streak' | 'quiet';
type Slot = 'morning' | 'lunch' | 'evening';

export interface ReminderSettings {
  /** Nudges on run days, or after a few quiet days for runners without a plan. */
  runDay: boolean;
  /** One heads-up a week, on the last day the week can still be kept safely. */
  streak: boolean;
  /** Minutes after midnight before which nothing is sent. */
  quietUntil: number;
}

export interface ReminderLog {
  /** The runner's local date. */
  date: string;
  kind: ReminderKind;
  line: string;
}

export interface ReminderInput {
  now: Date;
  timeZone: string;
  settings: ReminderSettings;
  habit: { days: number[]; time: Slot; times?: Partial<Record<number, Slot>> };
  plan: {
    weeks: { index: number; startDate: string; targetRuns: number }[];
    workouts: { date: string; type: string; finishedRunId?: string }[];
  } | null;
  runs: { date: string; demo?: boolean }[];
  /** The injury pause is on right now. */
  paused: boolean;
  /** Weeks an injury pause covered. */
  pausedWeeks: number[];
  beginner: boolean;
  /** Last time the app was opened. */
  lastSeen: Date;
  /** When reminders were turned on. */
  since: Date;
  /** What was sent before, at least the last 35 days. */
  log: ReminderLog[];
  /** Keeps wording stable per runner, such as their id. */
  seed: string;
}

export interface Reminder {
  kind: ReminderKind;
  line: string;
  title: string;
  body: string;
  /** The runner's local date it belongs to. */
  date: string;
}

export const QUIET_FROM = 21 * 60;
export const QUIET_UNTIL = 6 * 60 + 30;
export const DEFAULT_REMINDERS: ReminderSettings = { runDay: true, streak: true, quietUntil: QUIET_UNTIL };

const SLOT_START: Record<Slot, number> = { morning: 7 * 60, lunch: 12 * 60, evening: 18 * 60 };
const LEAD = 30;
/** For days without a time slot. */
const DEFAULT_TIME = 10 * 60;
/** How late a check may still send. Anything older is dropped, never saved up. */
const WINDOW = 15;

export const MAX_A_WEEK = 4;
export const MAX_NUDGES_A_WEEK = 3;
const BEGINNER_GAP = 3;
const QUIET_AFTER = 14;
const FRESH_DAYS = 21;

/** Minutes after midnight a nudge for this slot goes out. */
export const nudgeTime = (slot: Slot) => SLOT_START[slot] - LEAD;

/** 390 becomes "6:30am". */
export function clock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

// Dates ------------------------------------------------------------------------

export function localTime(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86400000;
const plus = (iso: string, n: number) => new Date((day(iso) + n) * 86400000).toISOString().slice(0, 10);
/** 0 = Monday ... 6 = Sunday */
const weekdayOf = (iso: string) => (((day(iso) + 3) % 7) + 7) % 7;
const latest = (...dates: (string | undefined)[]) => dates.reduce<string>((m, d) => (d && d > m ? d : m), '');

const isDue = (minutes: number, due: number) => minutes >= due && minutes < due + WINDOW;
const isQuiet = (minutes: number, until: number) => minutes >= QUIET_FROM || minutes < Math.max(until, QUIET_UNTIL);

/** A quick test before loading a runner's plan: could anything be due at this moment? */
export function mayBeDue(now: Date, timeZone: string, quietUntil: number): boolean {
  const { minutes } = localTime(now, timeZone);
  return !isQuiet(minutes, quietUntil) && [...Object.values(SLOT_START).map((s) => s - LEAD), DEFAULT_TIME, quietUntil].some((due) => isDue(minutes, due));
}

// The week ---------------------------------------------------------------------

/** Follows computeStreak in habitEngine.ts: four kept weeks earn a protector, two at most. */
function streakBefore(i: ReminderInput, today: string) {
  let streak = 0;
  let kept = 0;
  let protectors = 0;
  let lastWeekProtected = false;
  for (const week of i.plan?.weeks ?? []) {
    if (plus(week.startDate, 6) >= today) break;
    lastWeekProtected = false;
    if (runsIn(i, week.startDate) >= week.targetRuns) {
      streak++;
      kept++;
      if (kept % 4 === 0) protectors = Math.min(2, protectors + 1);
    } else if (!i.pausedWeeks.includes(week.index)) {
      if (protectors > 0 && streak > 0) {
        protectors--;
        lastWeekProtected = true;
      } else streak = 0;
    }
  }
  return { streak, protectors, lastWeekProtected };
}

const runsIn = (i: ReminderInput, monday: string) => i.runs.filter((r) => !r.demo && r.date >= monday && r.date <= plus(monday, 6)).length;

/**
 * How many runs still fit from a day to Sunday: one a day, one full rest day a
 * week, and for beginners a day off between runs.
 */
function room(i: ReminderInput, from: string, target: number, done: number): number {
  const gap = i.beginner && target <= 4 ? 2 : 1;
  const ranDayBefore = i.runs.some((r) => !r.demo && r.date === plus(from, -1));
  const days = 7 - weekdayOf(from) - (gap === 2 && ranDayBefore ? 1 : 0);
  return Math.min(Math.ceil(days / gap), 6 - done);
}

/** Today is the last day that leaves room for every run left. With more than two left, catching up isn't worth it. */
function isLastSafeDay(i: ReminderInput, today: string, target: number, done: number): boolean {
  const left = target - done;
  if (left < 1 || left > 2 || room(i, today, target, done) < left) return false;
  return weekdayOf(today) === 6 || room(i, plus(today, 1), target, done) < left;
}

const LONG = ['long', 'longpace'];

/** The run days worth a nudge: all of them up to three, else the first, the long run and the last. */
function nudgeDays(workouts: { date: string; type: string }[]): string[] {
  const days = [...new Set(workouts.map((w) => w.date))].sort();
  if (days.length <= MAX_NUDGES_A_WEEK) return days;
  const long = workouts.find((w) => LONG.includes(w.type))?.date;
  const middle = days[Math.floor(days.length / 2)];
  return [...new Set([days[0], days[days.length - 1], long ?? middle, middle])].slice(0, MAX_NUDGES_A_WEEK);
}

// Wording ----------------------------------------------------------------------

interface Line {
  id: string;
  title: string;
  body: string;
  slot?: Slot;
  /** Only true when the run is an easy one. */
  easy?: boolean;
}

const RUN: Line[] = [
  { id: 'm1', slot: 'morning', title: 'Shoes on, brain optional', body: 'Your run is ready. You can wake up on the way.' },
  { id: 'm2', slot: 'morning', title: 'Good morning, runner', body: 'Today’s run is waiting whenever you are.' },
  { id: 'm3', slot: 'morning', title: 'Run first, coffee after', body: 'It tastes better that way.' },
  { id: 'm4', slot: 'morning', title: 'The quiet streets are calling', body: 'Your run is in half an hour.' },
  { id: 'm5', slot: 'morning', title: 'Good things before breakfast', body: 'Today’s run is ready. Start slow, finish happy.' },
  { id: 'm6', slot: 'morning', title: 'A run, then the world', body: 'Get this one in and the day is all yours.' },
  { id: 'm7', slot: 'morning', easy: true, title: 'Rise and jog', body: 'Nice and easy is all it needs to be.' },
  { id: 'l1', slot: 'lunch', title: 'Your sandwich can wait', body: 'A lunchtime run is on the menu.' },
  { id: 'l2', slot: 'lunch', title: 'Step away from the desk', body: 'Your run is up next. Fresh air included.' },
  { id: 'l3', slot: 'lunch', title: 'Time for a midday reset?', body: 'Today’s run is ready when you are.' },
  { id: 'l4', slot: 'lunch', title: 'Lunch break, with a view', body: 'Swap the screen for some sky.' },
  { id: 'l5', slot: 'lunch', title: 'Half the day done', body: 'A run is a nice way into the other half.' },
  { id: 'l6', slot: 'lunch', title: 'Out of office, briefly', body: 'Your run is waiting outside.' },
  { id: 'l7', slot: 'lunch', easy: true, title: 'Easy run on the menu', body: 'Keep it chatty, then enjoy your lunch.' },
  { id: 'e1', slot: 'evening', title: 'Laptop closed? Laces tied', body: 'Today’s run is ready when you are.' },
  { id: 'e2', slot: 'evening', title: 'Shake off the day', body: 'Your run is up next.' },
  { id: 'e3', slot: 'evening', title: 'Swap emails for fresh air', body: 'Your run is in half an hour.' },
  { id: 'e4', slot: 'evening', title: 'Last meeting: you and your shoes', body: 'It’s outdoors, and nobody takes notes.' },
  { id: 'e5', slot: 'evening', title: 'Dinner tastes better after', body: 'Today’s run is ready to go.' },
  { id: 'e6', slot: 'evening', title: 'Evening plans: outside', body: 'Your run is waiting in RunnX.' },
  { id: 'e7', slot: 'evening', easy: true, title: 'Easy does it tonight', body: 'A relaxed run, at a pace you can chat.' },
  { id: 'a1', title: 'It’s a run day', body: 'You picked a good one.' },
  { id: 'a2', title: 'Your shoes have been asking', body: 'Today’s run is ready.' },
  { id: 'a3', title: 'Today’s run is on', body: 'Plans changed? Move it in a tap.' },
  { id: 'a4', title: 'A little run goes a long way', body: 'Open RunnX when you’re ready.' },
  { id: 'a5', title: 'Ready when you are', body: 'Today’s run is waiting in RunnX.' },
  { id: 'a6', title: 'Got your playlist?', body: 'Your run is coming up.' },
  { id: 'a7', title: 'Fresh air, booked', body: 'Your run is in about half an hour.' },
];

/** The first nudge after a protector saved last week. */
const RUN_AFTER_PROTECTOR: Line[] = [
  { id: 'r1', title: 'Your protector had your back', body: 'Still {weeks}. Today’s run is ready.' },
  { id: 'r2', title: 'Streak saved, fresh week', body: 'You’re still at {weeks}. Today’s a run day.' },
  { id: 'r3', title: 'Still going: {weeks}', body: 'A protector covered last week. Here’s a new one.' },
];

const BEGINNER: Line[] = [
  { id: 'b1', title: 'Got ten minutes?', body: 'Walking breaks welcome. It all counts.' },
  { id: 'b2', title: 'A short one counts too', body: 'Ten easy minutes, any time today.' },
  { id: 'b3', title: 'Shoes by the door?', body: 'A little run and walk is a lovely start.' },
  { id: 'b4', title: 'Once round the block?', body: 'Walk when you like, run when you like.' },
  { id: 'b5', title: 'Fancy some fresh air?', body: 'A gentle run fits in ten minutes.' },
  { id: 'b6', title: 'Run for one song', body: 'Walk for the next. Repeat if it’s fun.' },
  { id: 'b7', title: 'Today could be a run day', body: 'Any length, any pace.' },
  { id: 'b8', title: 'Small run, big tick', body: 'As short as you like. It still counts.' },
];

const STREAK_ONE: Line[] = [
  { id: 's1', title: 'One run keeps week {next}', body: 'Any easy one will do. Already ran? Log it.' },
  { id: 's2', title: 'Week {next} is one run away', body: 'Short and easy counts.' },
  { id: 's3', title: 'One to go this week', body: 'An easy run today takes your streak to {next}.' },
  { id: 's4', title: 'So close to week {next}', body: 'One easy run, if you feel up to it.' },
  { id: 's5', title: 'Nearly there: week {next}', body: 'One run left. Keep it as easy as you like.' },
  { id: 's6', title: 'Room for one more run?', body: 'It would make {next} weeks in a row.' },
];

const STREAK_COVERED: Line[] = [
  { id: 'c1', title: 'One run left this week', body: 'Up for it? If not, your protector’s on it.' },
  { id: 'c2', title: 'Week {next} is one run away', body: 'No pressure. A protector is ready either way.' },
  { id: 'c3', title: 'One to go', body: 'Run it, or let your protector take this one.' },
  { id: 'c4', title: 'Room for one more run?', body: 'If today doesn’t suit, your streak is covered.' },
  { id: 'c5', title: 'An easy one for week {next}?', body: 'Rather rest? Your protector has the week.' },
  { id: 'c6', title: 'Your streak is safe either way', body: 'One run keeps week {next}, or a protector steps in.' },
];

const STREAK_TWO: Line[] = [
  { id: 't1', title: 'Two runs keep week {next}', body: 'Today’s a good day for the first.' },
  { id: 't2', title: 'Two to go this week', body: 'There’s still room for both, starting today.' },
  { id: 't3', title: 'Week {next} is two runs away', body: 'One today, one before Monday. Easy is fine.' },
  { id: 't4', title: 'Still time for week {next}', body: 'Two easy runs will do it, and one fits today.' },
  { id: 't5', title: 'Two small runs left', body: 'Start with today’s. Already ran? Log it.' },
  { id: 't6', title: 'Your week still has room', body: 'Two easy runs fit, if you start today.' },
];

const GOING_QUIET: Line[] = [
  { id: 'q1', title: 'Going quiet for now', body: 'Your plan is here whenever you fancy a run.' },
  { id: 'q2', title: 'Piping down for a bit', body: 'Come back any time. Your plan will be here.' },
  { id: 'q3', title: 'No more nudges for now', body: 'Open RunnX when you’re ready and they’ll start again.' },
  { id: 'q4', title: 'Nudges are taking a break', body: 'RunnX is here when you want it.' },
  { id: 'q5', title: 'Over to you', body: 'Nudges are off until you’re back.' },
  { id: 'q6', title: 'Nudges are having a rest day', body: 'They’ll be back when you are.' },
];

export const LINES = { RUN, RUN_AFTER_PROTECTOR, BEGINNER, STREAK_ONE, STREAK_COVERED, STREAK_TWO, GOING_QUIET };

function hash(text: string): number {
  let h = 2166136261;
  for (let n = 0; n < text.length; n++) h = Math.imul(h ^ text.charCodeAt(n), 16777619);
  return h >>> 0;
}

/** A line this runner hasn't seen for three weeks. If they've seen them all, the one from longest ago. */
function pick(lines: Line[], i: ReminderInput, today: string): Line {
  const seen = (l: Line) => latest(...i.log.filter((e) => e.line === l.id).map((e) => e.date));
  const fresh = lines.filter((l) => seen(l) <= plus(today, -FRESH_DAYS - 1));
  if (fresh.length) return fresh[hash(i.seed + today) % fresh.length];
  return [...lines].sort((a, b) => seen(a).localeCompare(seen(b)))[0];
}

// The decision -----------------------------------------------------------------

const EASY = ['easy', 'runwalk', 'showup'];

/** What to send this runner at this moment, if anything. */
export function decideReminder(i: ReminderInput): Reminder | null {
  const { date: today, minutes } = localTime(i.now, i.timeZone);
  const { settings, habit, plan } = i;
  if (i.paused || !plan || (!settings.runDay && !settings.streak) || isQuiet(minutes, settings.quietUntil)) return null;

  const runs = i.runs.filter((r) => !r.demo && r.date <= today).map((r) => r.date);
  if (runs.includes(today) || i.log.some((e) => e.date === today)) return null;

  const week = plan.weeks.find((w) => w.startDate <= today && plus(w.startDate, 6) >= today);
  if (!week) return null;
  const sent = i.log.filter((e) => e.date >= week.startDate);
  if (sent.length >= MAX_A_WEEK) return null;

  const wd = weekdayOf(today);
  const workouts = plan.workouts.filter((w) => w.date >= week.startDate && w.date <= plus(week.startDate, 6));
  const planned = workouts.filter((w) => w.date === today && !w.finishedRunId);
  const slot = habit.times?.[wd] ?? habit.time;
  const hasTime = planned.length > 0 || habit.days.includes(wd);
  const anyTime = Math.max(hasTime ? nudgeTime(slot) : DEFAULT_TIME, settings.quietUntil);

  const { streak, protectors, lastWeekProtected } = streakBefore(i, today);
  const make = (kind: ReminderKind, lines: Line[]): Reminder => {
    const line = pick(lines, i, today);
    const fill = (text: string) => text.replace('{next}', String(streak + 1)).replace('{weeks}', `${streak} week${streak === 1 ? '' : 's'}`);
    return { kind, line: line.id, title: fill(line.title), body: fill(line.body), date: today };
  };

  const lastRun = latest(...runs);
  const since = localTime(i.since, i.timeZone).date;
  const lastActive = latest(lastRun, since, localTime(i.lastSeen, i.timeZone).date);
  const away = day(today) - day(lastActive);
  if (away >= QUIET_AFTER) {
    const heard = i.log.filter((e) => e.date >= lastActive);
    const sayGoodbye = away < QUIET_AFTER + 7 && heard.length > 0 && !heard.some((e) => e.kind === 'quiet');
    return sayGoodbye && isDue(minutes, anyTime) ? make('quiet', GOING_QUIET) : null;
  }

  const done = runsIn(i, week.startDate);
  if (done >= week.targetRuns) return null;

  if (settings.streak && streak > 0 && !i.pausedWeeks.includes(week.index) && !sent.some((e) => e.kind === 'streak') && isLastSafeDay(i, today, week.targetRuns, done)) {
    const lines = week.targetRuns - done === 2 ? STREAK_TWO : protectors > 0 ? STREAK_COVERED : STREAK_ONE;
    return isDue(minutes, anyTime) ? make('streak', lines) : null;
  }

  const nudges = sent.filter((e) => e.kind === 'run' || e.kind === 'beginner').length;
  if (!settings.runDay || nudges >= MAX_NUDGES_A_WEEK || !isDue(minutes, nudgeTime(slot))) return null;

  if (workouts.length === 0 && habit.days.length === 0) {
    return day(today) - day(latest(lastRun, since, ...i.log.map((e) => e.date))) >= BEGINNER_GAP ? make('beginner', BEGINNER) : null;
  }

  // A race or time trial needs no nudge from us.
  const runDays = workouts.length ? nudgeDays(workouts.filter((w) => w.type !== 'timetrial')) : nudgeDays(habit.days.map((d) => ({ date: plus(week.startDate, d), type: 'easy' })));
  if (!runDays.includes(today) || (workouts.length > 0 && !planned.some((w) => w.type !== 'timetrial'))) return null;
  if (lastWeekProtected && done === 0 && nudges === 0) return make('run', RUN_AFTER_PROTECTOR);
  const easy = planned.length === 0 || planned.every((w) => EASY.includes(w.type));
  return make('run', RUN.filter((l) => (!l.slot || l.slot === slot) && (easy || !l.easy)));
}
