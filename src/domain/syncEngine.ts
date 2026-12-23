import type { Plan, WatchBrand } from './types';

export const WATCHES: { brand: WatchBrand; name: string; note: string }[] = [
  { brand: 'apple', name: 'Apple Watch', note: 'Sync not available yet' },
  { brand: 'garmin', name: 'Garmin', note: 'Sync not available yet' },
  { brand: 'coros', name: 'COROS', note: 'Sync not available yet' },
  { brand: 'suunto', name: 'Suunto', note: 'Sync not available yet' },
];

export function clearMockSync(plan: Plan): Plan {
  return {
    ...plan,
    workouts: plan.workouts.map((workout) => ({
      ...workout,
      syncStatus: workout.finishedRunId ? 'done' : 'local',
    })),
  };
}
