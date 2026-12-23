/**
 * Short coaching tips shown on Today, one at a time. Together they cover the
 * main training principles. Picked by what the runner is doing today, rotated
 * daily, and the runner can ask for another.
 */
import type { WorkoutType } from './types';

export interface Tip {
  text: string;
  /** Shown first on days with these sessions; general when omitted. */
  for?: (WorkoutType | 'rest')[];
  /** Only for runners who build their own weeks, who have a race ahead, or who haven't run with RunnX yet. */
  needs?: 'plan' | 'race' | 'new';
  icon: string;
}

const HARD: WorkoutType[] = ['tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'hills'];

export const TIPS: Tip[] = [
  { icon: 'footsteps', text: 'For your first run, go slower than you think you should. If it feels too easy, you’ve got it right.', needs: 'new' },
  { icon: 'heart', text: 'Don’t worry about pace yet. Getting out of the door is the hard part, and it’s the part that counts.', needs: 'new' },
  { icon: 'chatbubbles', text: 'Easy means you can chat. If you can’t talk in full sentences, slow down. It still counts.', for: ['easy', 'long', 'runwalk'] },
  { icon: 'leaf', text: 'Easy runs do the quiet work: a stronger heart, tougher legs, and energy left for tomorrow.', for: ['easy', 'runwalk'] },
  { icon: 'time', text: 'On long runs, start slower than feels necessary. The second half is where the endurance is built.', for: ['long', 'longpace'] },
  { icon: 'resize', text: 'One long run a week is plenty. Aim for 1.5 to 2 times an easy run, and no more than about 3 hours.', for: ['long', 'longpace'], needs: 'plan' },
  { icon: 'water', text: 'Running over 90 minutes? Take a gel or sports drink every 20 to 30 minutes and practise it now, not on race day.', for: ['long', 'longpace'] },
  { icon: 'flame', text: 'Warm up before hard sessions: 10 to 15 easy minutes, then a few relaxed pickups. Jog easy to finish.', for: HARD },
  { icon: 'pulse', text: 'Threshold should feel controlled: about the pace you could hold for an hour. Finish feeling you had one more rep in you.', for: ['threshold', 'tempo'] },
  { icon: 'repeat', text: 'Run the first rep a touch slower than goal. Even reps beat a fast start and a fade.', for: ['intervals', 'vo2max', 'racepace'] },
  { icon: 'flag', text: 'Goal-pace work teaches rhythm. Lock into the pace early instead of chasing it at the end.', for: ['racepace', 'longpace'] },
  { icon: 'walk', text: 'Walk breaks are part of the run, not a failure. Take them before you need them.', for: ['runwalk'] },
  { icon: 'moon', text: 'Rest days are when your body adapts to the training. They never cost your streak.', for: ['rest'] },
  { icon: 'barbell', text: 'Two short strength sessions a week (squats, lunges, calf raises) make you a tougher runner.', for: ['rest'] },
  { icon: 'pie-chart', text: 'Keep about 80% of your running time easy. That’s how you stay fresh enough to enjoy the hard bits.', needs: 'plan' },
  { icon: 'git-compare', text: 'Put an easy or rest day between hard sessions, and after your long run. Two hard sessions a week is enough.', needs: 'plan' },
  { icon: 'battery-half', text: 'Every 3 to 4 weeks, run 20 to 30% less. A lighter week is when the training sinks in.', needs: 'plan' },
  { icon: 'options', text: 'Go further or go faster, but not both in the same week.', needs: 'plan' },
  { icon: 'layers', text: 'Build your easy running first, then add faster work. A bigger base makes hard sessions pay off.', needs: 'plan' },
  { icon: 'calendar', text: 'Busy week? Move a run before you miss it. Moving ahead of time never breaks your streak.', needs: 'plan' },
  { icon: 'trending-down', text: 'Before a race, run less but keep a little speed. Your last hard session goes 3 to 5 days out.', needs: 'race' },
  { icon: 'shirt', text: 'Nothing new in race week: same shoes, same breakfast, same gels.', needs: 'race' },
  { icon: 'medal', text: 'After a race, take it easy: a few days for a 5K or 10K, a week or two after a marathon.', needs: 'race' },
  { icon: 'trending-up', text: 'Grow slowly: keep each run within about 10% of your longest in the last month.' },
  { icon: 'refresh', text: 'Back after two weeks or more off? Start at about half of what you ran before and build up again.' },
  { icon: 'happy', text: 'Consistency beats heroics. A boring, steady month does more than one huge week.' },
  { icon: 'bandage', text: 'If something hurts enough to change how you run, stop. Use the injury pause; your streak waits for you.' },
  { icon: 'medkit', text: 'Fever, or feeling ill below the neck? Skip the run. A few days off costs you almost nothing.' },
  { icon: 'bed', text: 'Sleep is your best recovery tool. Aim for about 8 hours in big training weeks.' },
  { icon: 'restaurant', text: 'Eat enough to match your running: carbs an hour or two before harder runs, some protein afterwards.' },
  { icon: 'thermometer', text: 'In heat, slow down by feel and drink to thirst. Pace targets don’t apply on a hot day.' },
  { icon: 'footsteps', text: 'Shoes: rotate two pairs if you can, and replace them around 600 to 800 km.' },
];

const rotate = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** Every tip that fits today, best first. The first one stays the same all day; the rest are for "another one". */
export function tipsFor(kind: WorkoutType | 'rest', dateISO: string, runner: { builds: boolean; race: boolean; isNew: boolean }): Tip[] {
  const day = Number(dateISO.replace(/-/g, '')) || 0;
  const met = { plan: runner.builds, race: runner.race, new: runner.isNew };
  const fits = TIPS.filter((t) => !t.needs || met[t.needs]);
  const first = rotate(fits.filter((t) => t.needs === 'new'), day);
  const matching = rotate(fits.filter((t) => t.for?.includes(kind)), day);
  const general = rotate(fits.filter((t) => !t.for && t.needs !== 'new'), day);
  return day % 3 === 2 ? [...first, ...general, ...matching] : [...first, ...matching, ...general];
}
