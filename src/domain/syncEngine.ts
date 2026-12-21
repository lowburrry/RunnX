/**
 * Sync engine. Follows Runna's model: the plan lives in RunnX, a rolling
 * two-week window goes to the watch, and finished runs come back and are
 * matched to planned sessions.
 *
 * Each brand is a provider behind one interface. In the skeleton they are
 * mocks; the real adapters are:
 *   apple  -> WorkoutKit (schedule into the Workout app) + HealthKit (read runs)
 *   garmin -> Garmin Training API + activity feed (needs partnership)
 *   coros  -> COROS training plan push + activity feed (partner agreement)
 *   suunto -> Suunto partner API (partner agreement)
 */
import { addDays } from './dates';
import type { Plan, PlannedWorkout, WatchBrand } from './types';

export const SYNC_WINDOW_DAYS = 14;

export interface WatchProviderInfo {
  brand: WatchBrand;
  name: string;
  /** Whether RunnX can offer it today. */
  status: 'ready' | 'awaiting-approval';
  note: string;
  color: string;
}

export const WATCHES: WatchProviderInfo[] = [
  { brand: 'apple', name: 'Apple Watch', status: 'ready', note: 'Workouts appear in the Workout app', color: '#111827' },
  { brand: 'garmin', name: 'Garmin', status: 'awaiting-approval', note: 'Coming soon, partner approval pending', color: '#0EA5E9' },
  { brand: 'coros', name: 'COROS', status: 'awaiting-approval', note: 'Coming soon, partner approval pending', color: '#EF4444' },
  { brand: 'suunto', name: 'Suunto', status: 'awaiting-approval', note: 'Coming soon, partner approval pending', color: '#64748B' },
];

export interface WatchProvider {
  brand: WatchBrand;
  /** Replace the watch calendar's RunnX sessions with this window. */
  pushWindow(workouts: PlannedWorkout[]): Promise<void>;
  /** Finished runs since a date, in RunnX's shape. */
  pullRuns(since: string): Promise<{ date: string; distanceKm: number; durationMin: number; plannedWorkoutId?: string }[]>;
}

export const mockProvider = (brand: WatchBrand): WatchProvider => ({
  brand,
  async pushWindow() {},
  async pullRuns() {
    return [];
  },
});

/** The sessions that belong on the watch right now. */
export function syncWindow(plan: Plan, today: string): PlannedWorkout[] {
  const end = addDays(today, SYNC_WINDOW_DAYS - 1);
  return plan.workouts.filter((w) => w.date >= today && w.date <= end && !w.finishedRunId);
}

/**
 * Marks the window as sent when a ready watch is connected. Runs whenever
 * the plan changes and weekly on Monday. Completed or skipped sessions drop
 * off the watch calendar.
 */
export function applySync(plan: Plan, today: string, watches: WatchBrand[]): Plan {
  const connected = watches.some((b) => WATCHES.find((w) => w.brand === b)?.status === 'ready');
  const windowIds = new Set(syncWindow(plan, today).map((w) => w.id));
  return {
    ...plan,
    workouts: plan.workouts.map((w) => {
      if (w.finishedRunId) return { ...w, syncStatus: 'done' };
      if (!connected) return { ...w, syncStatus: 'local' };
      return { ...w, syncStatus: windowIds.has(w.id) ? 'sent' : 'local' };
    }),
  };
}
