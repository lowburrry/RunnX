/**
 * Short coaching tips shown around the app, one at a time. Picked by what the
 * runner is doing today, and rotated daily so they stay fresh.
 */
import type { WorkoutType } from './types';

export interface Tip {
  text: string;
  /** Shown on days with these sessions; general when omitted. */
  for?: (WorkoutType | 'rest')[];
  icon: string;
}

export const TIPS: Tip[] = [
  { icon: 'chatbubbles', text: 'Easy means conversational. If you can’t talk in full sentences, slow down. It still counts.', for: ['easy', 'long', 'runwalk'] },
  { icon: 'time', text: 'On long runs, start slower than feels necessary. The second half is where the endurance is built.', for: ['long', 'longpace'] },
  { icon: 'water', text: 'Running over 90 minutes? Take a gel or sports drink every 20 to 30 minutes and practise it now, not on race day.', for: ['long', 'longpace'] },
  { icon: 'flame', text: 'Warm up properly before hard sessions: 10 to 15 easy minutes, then a few relaxed pickups.', for: ['tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'hills'] },
  { icon: 'pulse', text: 'Threshold should feel controlled: about the pace you could hold for an hour. Finish feeling you had one more rep in you.', for: ['threshold', 'tempo'] },
  { icon: 'repeat', text: 'Run the first rep of intervals a touch slower than goal. Even reps beat a fast start and a fade.', for: ['intervals', 'vo2max', 'racepace'] },
  { icon: 'flag', text: 'Goal-pace work teaches rhythm. Lock into the pace early instead of chasing it at the end.', for: ['racepace', 'longpace'] },
  { icon: 'walk', text: 'Walk breaks are part of the plan, not a failure. Take them before you need them.', for: ['runwalk'] },
  { icon: 'moon', text: 'Rest days are when your body adapts to the training. They never cost your streak.', for: ['rest'] },
  { icon: 'barbell', text: 'Two short strength sessions a week (squats, lunges, calf raises) make you more resilient and economical.', for: ['rest'] },
  { icon: 'bed', text: 'Sleep is your best recovery tool. Aim for about 8 hours in big training weeks.' },
  { icon: 'restaurant', text: 'Eat a carb-based snack 1 to 2 hours before harder runs, and something with protein afterwards.' },
  { icon: 'calendar', text: 'Busy week? Move a run before you miss it. Moving ahead of time never breaks your streak.' },
  { icon: 'trending-up', text: 'Grow slowly: keep each run within about 10% of your longest in the last month.' },
  { icon: 'footsteps', text: 'Shoes: rotate two pairs if you can, and replace them around 600 to 800 km.' },
  { icon: 'bandage', text: 'A niggle that changes how you run is a signal to stop. Use the injury pause; your streak waits for you.' },
  { icon: 'thermometer', text: 'In heat, slow down by feel and drink to thirst. Pace targets don’t apply on a hot day.' },
  { icon: 'happy', text: 'Consistency beats heroics. A boring, steady month does more than one huge week.' },
];

/** Today's tip for a session type (or rest), stable for the day. */
export function tipFor(kind: WorkoutType | 'rest', dateISO: string): Tip {
  const matching = TIPS.filter((t) => t.for?.includes(kind));
  const general = TIPS.filter((t) => !t.for);
  const day = Number(dateISO.replace(/-/g, '')) || 0;
  const pool = day % 3 === 2 || matching.length === 0 ? general : matching;
  return pool[day % pool.length];
}
