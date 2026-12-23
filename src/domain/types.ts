/**
 * RunnX core building blocks. Every screen reads from these.
 * See the product spec, section "Data model".
 *
 * Runner -> Goal -> Plan -> Phase -> Week -> PlannedWorkout
 * FinishedRun (watch, app or manual) -> matched to a PlannedWorkout
 * Week -> streak result -> XP / rewards
 */

export type RunnerMode = 'beginner' | 'improver' | 'self-planner';

export type WorkoutType =
  | 'easy'
  | 'long'
  | 'runwalk'
  | 'strides'
  | 'hills'
  | 'tempo'
  | 'threshold'
  | 'intervals'
  | 'vo2max'
  | 'racepace'
  | 'longpace'
  | 'timetrial'
  | 'showup';

export type PhaseName = 'base' | 'build' | 'peak' | 'taper';

export type Unit = 'km' | 'min';

export interface Range {
  min: number;
  max: number;
  unit: Unit;
}

export type StepKind = 'warmup' | 'run' | 'recover' | 'cooldown' | 'walk';

export interface WorkoutStep {
  kind: StepKind;
  label: string;
  /** Duration of one repetition of this step. */
  value: number;
  unit: 'min' | 'km' | 's' | 'm';
  /** 1 = very easy, 5 = flat out. Drives the colour and height in charts. */
  intensity: 1 | 2 | 3 | 4 | 5;
  repeat?: number;
}

export type SyncStatus = 'local' | 'queued' | 'sent' | 'done';

export interface PlannedWorkout {
  id: string;
  weekIndex: number;
  /** ISO date, yyyy-mm-dd */
  date: string;
  type: WorkoutType;
  title: string;
  /** One line: why this run exists. */
  purpose: string;
  range: Range;
  steps: WorkoutStep[];
  syncStatus: SyncStatus;
  finishedRunId?: string;
  movedFrom?: string;
  swappedFrom?: WorkoutType;
  /** The catalog variant (or custom workout) this session was built from. */
  variantId?: string;
  /** Harder variants earn more XP. 1 when omitted. */
  xpMultiplier?: number;
}

export type RunSource = 'watch' | 'app' | 'manual';

export interface FinishedRun {
  id: string;
  source: RunSource;
  date: string;
  distanceKm: number;
  durationMin: number;
  avgPaceSecPerKm: number;
  avgHr?: number;
  maxHr?: number;
  /** Steps per minute. */
  cadence?: number;
  isRace?: boolean;
  /** 1 (very easy) to 5 (all out), asked after the run. */
  effort?: number;
  plannedWorkoutId?: string;
  /** What kind of run it was. Missing on older runs and when the runner wasn't sure. */
  kind?: WorkoutType;
  xp: number;
  demo?: boolean;
  /** ISO date-time the run started. Runs logged by hand may not have one. */
  startedAt?: string;
  /** Time spent moving; durationMin is the total without pauses the runner made. */
  movingMin?: number;
  elevationGainM?: number;
  elevationLossM?: number;
  /** One entry per km; the last one may be shorter. */
  splits?: RunSplit[];
  /** What happened in each step of a structured workout. */
  steps?: StepResult[];
  /** A route was recorded. It is kept on this device only, never in the cloud copy. */
  hasRoute?: boolean;
  notes?: string;
}

export interface RunSplit {
  km: number;
  sec: number;
  elevationM?: number;
}

export interface StepResult {
  label: string;
  kind: StepKind;
  intensity: WorkoutStep['intensity'];
  sec: number;
  distanceKm: number;
}

export interface Week {
  index: number;
  startDate: string;
  phase: PhaseName;
  targetRuns: number;
  targetRange: Range;
  isRecovery: boolean;
}

export interface Phase {
  name: PhaseName;
  startWeek: number;
  endWeek: number;
}

export interface Plan {
  id: string;
  source: 'generated' | 'built' | 'copied';
  startDate: string;
  phases: Phase[];
  weeks: Week[];
  workouts: PlannedWorkout[];
  /** Week the current race or time-goal block starts on. Weeks before it are plain habit weeks. */
  blockStart?: number;
}

export type RaceDistance = '5k' | '10k' | 'half' | 'marathon';

export type TimeSlot = 'morning' | 'lunch' | 'evening';

export interface Goal {
  why: 'habit' | 'faster' | 'race' | 'health' | 'return';
  habit: {
    runsPerWeek: number;
    /** 0 = Monday ... 6 = Sunday */
    days: number[];
    /** The usual slot; `times` overrides it for single days. */
    time: TimeSlot;
    times?: Partial<Record<number, TimeSlot>>;
    cue?: string;
  };
  race?: {
    distance: RaceDistance;
    date: string;
    targetTime?: string;
    kind: 'race' | 'timetrial';
    /** What the runner calls it, such as the race's name. */
    name?: string;
  };
}

export type WatchBrand = 'apple' | 'garmin' | 'coros' | 'suunto';

export interface Runner {
  name: string;
  mode: RunnerMode;
  /** Running level: placed at onboarding, then raised by RunnX as real runs come in. Runners can't change it. */
  experience: 'none' | 'some' | 'lots';
  /** Weekly distance and run count at onboarding, used to size runs. */
  weeklyKm?: number;
  runsPerWeekNow?: number;
  longestRecentKm?: number;
  /** Why RunnX placed the runner at this level, shown on Profile. */
  levelReason?: string;
  /** Runners placed as beginners unlock workout types step by step, even after their level rises. */
  onBeginnerPath?: boolean;
  /** Unlock stage the runner opened early, after reading the advice. */
  openedStage?: number;
  canJog10: boolean;
  xp: number;
  protectors: number;
  watches: WatchBrand[];
  reminders: boolean;
  injuryPaused: boolean;
  /** Date the injury pause was switched on. Every week until it ends is frozen. */
  pausedSince?: string;
}

export interface Quest {
  id: string;
  title: string;
  icon: string;
  progress: number;
  goal: number;
  xp: number;
  /** The XP was collected. */
  claimed?: boolean;
}

export interface Friend {
  id: string;
  name: string;
  color: string;
  goal: number;
  doneThisWeek: number;
  sharedStreak: number;
}

export interface LeagueMember {
  id: string;
  name: string;
  color: string;
  completion: number;
  isMe?: boolean;
}

export type WeekStatus = 'kept' | 'protected' | 'missed' | 'in-progress' | 'paused' | 'upcoming';

export interface WeekResult {
  week: Week;
  planned: number;
  done: number;
  status: WeekStatus;
  distanceKm: number;
  xp: number;
  /** The most the week can earn, its planned race included. */
  xpCap: number;
  /** The planned race's part of xp and xpCap. It never shares room with the other runs. */
  raceXp: number;
  raceCap: number;
}
