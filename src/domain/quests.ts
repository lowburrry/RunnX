/**
 * Quests: small guided tasks that show runners around the app. Each one opens a
 * short tutorial, then sends the runner to the place where it's done.
 */
import type { Quest } from './types';

export interface QuestStep {
  icon: string;
  title: string;
  body: string;
}

export type ChapterId = 'start' | 'plan' | 'run' | 'friends' | 'yours';

export const CHAPTERS: { id: ChapterId; title: string; line: string; icon: string; color: string }[] = [
  { id: 'start', title: 'First steps', line: 'The basics, in a minute or two', icon: 'footsteps', color: '#EC5016' },
  { id: 'run', title: 'On the run', line: 'What you pick up along the way', icon: 'stopwatch', color: '#F08A12' },
  { id: 'plan', title: 'Your plan', line: 'Build weeks that fit your life', icon: 'calendar', color: '#3069BF' },
  { id: 'friends', title: 'Friends', line: 'Running is easier with company', icon: 'people', color: '#5A4BB5' },
  { id: 'yours', title: 'Make it yours', line: 'Little touches, all up to you', icon: 'sparkles', color: '#2B965A' },
];

/** What has to be true before a quest is offered. */
type Need = 'planner' | 'challenge' | 'raceRun' | 'web' | 'contacts';

export interface QuestDef {
  id: string;
  chapter: ChapterId;
  title: string;
  icon: string;
  xp: number;
  goal: number;
  /** learn: finished by reading the tutorial. do: finished by an action in the app. run: finished by running. */
  kind: 'learn' | 'do' | 'run';
  needs?: Need[];
  /** Nice to have. The runner can skip it for good. */
  optional?: boolean;
  /** No longer offered, but still there for runners who already finished it. */
  retired?: boolean;
  steps: QuestStep[];
  cta: { label: string; href: string };
}

export const QUESTS: QuestDef[] = [
  {
    id: 'run', chapter: 'start', title: 'Finish your first run', icon: 'footsteps', xp: 15, goal: 1, kind: 'run',
    steps: [
      { icon: 'play', title: 'Press start and go', body: 'RunnX guides you step by step. Keep it easy enough to talk.' },
      { icon: 'walk', title: 'Short counts', body: 'Not feeling it? Ten minutes still counts towards your week.' },
    ],
    cta: { label: 'Open the run recorder', href: '/record?free=1' },
  },
  {
    id: 'streaks', chapter: 'start', title: 'See how streaks work', icon: 'flame', xp: 5, goal: 1, kind: 'learn',
    steps: [
      { icon: 'flame', title: 'Weeks, not days', body: 'Hit your weekly run count and the week is kept. Rest days never break a streak.' },
      { icon: 'shield-checkmark', title: 'Protectors have your back', body: 'Every 4 kept weeks earns a protector. If a week goes wrong, it steps in and your streak lives on.' },
      { icon: 'trending-up', title: 'Longer streaks, more XP', body: 'Every 4 weeks in a row adds 10% to the XP you earn, up to 50%.' },
    ],
    cta: { label: 'See my streak', href: '/streak' },
  },
  {
    id: 'schedule', chapter: 'start', title: 'Pick your run days and times', icon: 'time', xp: 5, goal: 1, kind: 'do',
    steps: [
      { icon: 'calendar', title: 'Choose days that fit', body: 'Pick what’s realistic, not ideal. You can change them any week.' },
      { icon: 'time', title: 'Each day has its own time', body: 'Morning on Tuesday, after work on Thursday. Set a slot for each day.' },
    ],
    cta: { label: 'Set my days', href: '/schedule' },
  },
  {
    id: 'tip', chapter: 'start', title: 'Get a fresh coach tip', icon: 'bulb', xp: 5, goal: 1, kind: 'do',
    steps: [{ icon: 'bulb', title: 'A coach in your pocket', body: 'The Today page has a tip that fits your day. Tap it for another one.' }],
    cta: { label: 'Show me a tip', href: '/today' },
  },
  {
    id: 'effort', chapter: 'run', title: 'Rate your effort after a run', icon: 'happy', xp: 5, goal: 1, kind: 'run',
    steps: [{ icon: 'happy', title: 'How did that feel?', body: 'After a run, pick the face that fits. It teaches RunnX how hard your runs really are.' }],
    cta: { label: 'Go to today', href: '/today' },
  },
  {
    id: 'week', chapter: 'run', title: 'Keep a full week', icon: 'calendar', xp: 20, goal: 3, kind: 'run',
    steps: [{ icon: 'calendar', title: 'Hit your weekly count', body: 'Any days, any order. Finish your runs this week and the quest is yours.' }],
    cta: { label: 'Go to today', href: '/today' },
  },
  {
    id: 'ability', chapter: 'run', title: 'See what you can do now', icon: 'trending-up', xp: 5, goal: 1, kind: 'do',
    steps: [
      { icon: 'speedometer', title: 'What could you run today?', body: 'RunnX estimates your times from the runs you’ve done. The more you run, the closer it gets.' },
      { icon: 'trending-up', title: 'Look at the trend', body: 'One slow run means nothing. Fitness shows up over weeks, so tap a chart and see where yours is heading.' },
    ],
    cta: { label: 'See my progress', href: '/progress' },
  },
  {
    id: 'manual', chapter: 'run', title: 'Log a run by hand', icon: 'create', xp: 5, goal: 1, kind: 'do', optional: true,
    steps: [{ icon: 'create', title: 'Ran without your phone?', body: 'Add the date and how long you ran. Distance is optional. It counts towards your week.' }],
    cta: { label: 'Log a run', href: '/log' },
  },
  {
    id: 'review', chapter: 'run', title: 'Write up your race', icon: 'ribbon', xp: 10, goal: 1, kind: 'do', needs: ['raceRun'], optional: true,
    steps: [
      { icon: 'ribbon', title: 'Every race has a story', body: 'What went well, what hurt, what you’d change. Write it while you still remember.' },
      { icon: 'git-branch', title: 'Your training comes along', body: 'The weeks that got you there are attached, so next time you can see what worked.' },
    ],
    cta: { label: 'Write my review', href: '/race-review' },
  },
  {
    id: 'watch', chapter: 'run', title: 'Tell us your watch', icon: 'watch', xp: 5, goal: 1, kind: 'do', retired: true,
    steps: [{ icon: 'watch', title: 'Saved for later', body: 'RunnX can’t send runs to a watch yet. For now, record with your phone or log a run by hand.' }],
    cta: { label: 'Go to today', href: '/today' },
  },
  {
    id: 'plan', chapter: 'plan', title: 'Build your first week', icon: 'construct', xp: 15, goal: 1, kind: 'do', needs: ['planner'],
    steps: [
      { icon: 'add-circle', title: 'Tap a day to add a run', body: 'Choose the kind of run and how far. RunnX suggests a size that suits you.' },
      { icon: 'shield-checkmark', title: 'RunnX checks as you go', body: 'If something is too much too soon, you’ll see why, and a quick fix.' },
      { icon: 'swap-horizontal', title: 'Nothing is set in stone', body: 'Move, change or remove any run, any time.' },
    ],
    cta: { label: 'Build my week', href: '/plan?view=week' },
  },
  {
    id: 'catalog', chapter: 'plan', title: 'Explore the workout catalog', icon: 'library', xp: 5, goal: 1, kind: 'learn',
    steps: [
      { icon: 'library', title: 'More than easy runs', body: 'Tempo, intervals, long runs and more, each with a few ways to do it.' },
      { icon: 'speedometer', title: 'Sorted by how hard they are', body: 'Gentle to very hard. Harder sessions earn a little more XP.' },
    ],
    cta: { label: 'Open the catalog', href: '/catalog' },
  },
  {
    id: 'catalog-add', chapter: 'plan', title: 'Put a catalog workout on your calendar', icon: 'bookmark', xp: 5, goal: 1, kind: 'do', needs: ['planner'],
    steps: [
      { icon: 'library', title: 'Find one you like', body: 'Open a workout to see its steps and what it’s good for.' },
      { icon: 'calendar', title: 'Give it a day', body: 'Tap Add to my week and choose a date. RunnX flags workouts that sit too close together.' },
    ],
    cta: { label: 'Open the catalog', href: '/catalog' },
  },
  {
    id: 'customize', chapter: 'plan', title: 'Tweak a planned run', icon: 'options', xp: 5, goal: 1, kind: 'do', needs: ['planner'],
    steps: [{ icon: 'options', title: 'Make it fit you', body: 'In Plan, open an upcoming run and tap Tweak. Change the steps, then save it.' }],
    cta: { label: 'Open my plan', href: '/plan?view=week' },
  },
  {
    id: 'move', chapter: 'plan', title: 'Move a run to another day', icon: 'swap-horizontal', xp: 5, goal: 1, kind: 'do', needs: ['planner'],
    steps: [
      { icon: 'swap-horizontal', title: 'Life happens', body: 'Tap Move on any planned run and pick a new day. Your streak stays safe.' },
      { icon: 'information-circle', title: 'Some days are greyed out', body: 'RunnX blocks days that would stack hard runs together, and tells you why.' },
    ],
    cta: { label: 'Open my plan', href: '/plan?view=week' },
  },
  {
    id: 'calendar', chapter: 'plan', title: 'Look at your month', icon: 'calendar', xp: 5, goal: 1, kind: 'do',
    steps: [{ icon: 'calendar', title: 'The bigger picture', body: 'See what you’ve run and what’s coming. Tap any day to look closer.' }],
    cta: { label: 'Open my month', href: '/plan?view=month' },
  },
  {
    id: 'custom', chapter: 'plan', title: 'Make your own workout', icon: 'construct', xp: 5, goal: 1, kind: 'do', needs: ['planner'], optional: true,
    steps: [
      { icon: 'construct', title: 'Stack it up', body: 'Warm up, run fast, take it easy, repeat. Put the pieces in any order you like.' },
      { icon: 'bookmark', title: 'Keep it for later', body: 'It’s saved with your workouts, ready for any week.' },
    ],
    cta: { label: 'Open the catalog', href: '/catalog' },
  },
  {
    id: 'challenge', chapter: 'plan', title: 'Set yourself a challenge', icon: 'trophy', xp: 10, goal: 1, kind: 'do', optional: true,
    steps: [
      { icon: 'flag', title: 'Something to run towards', body: 'A race you’ve signed up for, or a time you’d love to beat.' },
      { icon: 'map', title: 'It gives your weeks a shape', body: 'Start gently, build up, then rest before the big day. You still choose every run.' },
      { icon: 'refresh', title: 'Change your mind any time', body: 'Pick another one or drop it. Your streak carries on either way.' },
    ],
    cta: { label: 'Pick a challenge', href: '/challenge' },
  },
  {
    id: 'block', chapter: 'plan', title: 'Look through your training block', icon: 'map', xp: 5, goal: 1, kind: 'do', needs: ['challenge'],
    steps: [
      { icon: 'map', title: 'Four parts to race day', body: 'Base builds easy running. Build adds harder runs. Peak is your biggest stretch. Taper lets you rest up.' },
      { icon: 'leaf', title: 'Lighter weeks are on purpose', body: 'Every few weeks you run a bit less. That’s when your body catches up.' },
    ],
    cta: { label: 'See my block', href: '/plan?view=block' },
  },
  {
    id: 'friend', chapter: 'friends', title: 'Start a streak with a friend', icon: 'person-add', xp: 10, goal: 1, kind: 'do', optional: true,
    steps: [
      { icon: 'flame', title: 'Two runners, one flame', body: 'Follow a runner. When they follow you back, you’ll share a streak that grows when you both hit your weekly goals.' },
      { icon: 'people', title: 'Everyone runs their own goal', body: 'Two runs for you, five for them. Both count the same, so nobody has to keep up.' },
    ],
    cta: { label: 'Add a friend', href: '/friends' },
  },
  {
    id: 'contacts', chapter: 'friends', title: 'Find friends you already know', icon: 'search', xp: 5, goal: 1, kind: 'do', needs: ['contacts'], optional: true,
    steps: [{ icon: 'search', title: 'Someone you know may be here', body: 'See which of your friends already run with RunnX. You choose who to add.' }],
    cta: { label: 'Find friends', href: '/friends' },
  },
  {
    id: 'league', chapter: 'friends', title: 'Try the running league', icon: 'podium', xp: 10, goal: 1, kind: 'do', optional: true,
    steps: [
      { icon: 'podium', title: 'It’s not about distance', body: 'The league ranks how much of your own plan you finish. 3 runs out of 3 beats 5 out of 6.' },
      { icon: 'lock-open', title: 'Join when you’re ready', body: 'After three runs on different days, you can choose to join from Social.' },
    ],
    cta: { label: 'See the league', href: '/social' },
  },
  {
    id: 'reminders', chapter: 'yours', title: 'Turn on run-day nudges', icon: 'notifications', xp: 5, goal: 1, kind: 'do', optional: true,
    steps: [{ icon: 'notifications', title: 'A heads-up when it helps', body: 'Turn on nudges in Settings if your device supports them. You can also choose a heads-up before your streak week ends.' }],
    cta: { label: 'Open settings', href: '/settings' },
  },
  {
    id: 'photo', chapter: 'yours', title: 'Add your profile photo', icon: 'camera', xp: 5, goal: 1, kind: 'do', optional: true,
    steps: [{ icon: 'camera', title: 'Put a face to the flame', body: 'A photo helps friends spot you. Any picture you like will do.' }],
    cta: { label: 'Choose a photo', href: '/settings' },
  },
  {
    id: 'profile', chapter: 'yours', title: 'Choose what others see', icon: 'eye', xp: 5, goal: 1, kind: 'do', optional: true,
    steps: [{ icon: 'eye', title: 'You’re in charge', body: 'Decide what shows on your profile, and what stays just for you.' }],
    cta: { label: 'Choose what to share', href: '/profile-sharing' },
  },
  {
    id: 'install', chapter: 'yours', title: 'Put RunnX on your home screen', icon: 'phone-portrait', xp: 5, goal: 1, kind: 'do', needs: ['web'], optional: true,
    steps: [
      { icon: 'phone-portrait', title: 'One tap to your next run', body: 'RunnX opens full screen, like any other app. No app store needed.' },
      { icon: 'cloud-done', title: 'On an iPhone? Sign in first', body: 'The home-screen app starts fresh. With an account, your runs and streak come with you.' },
    ],
    cta: { label: 'Got it', href: '/today' },
  },
];

export const questDef = (id: string) => QUESTS.find((q) => q.id === id);

/** Every quest, keeping progress already made. Also upgrades quests saved by older versions. */
export function withQuests(saved: Quest[] = []): Quest[] {
  return QUESTS.map(({ id, title, icon, xp, goal }) => {
    const old = saved.find((q) => q.id === id);
    const target = id === 'week' && old ? old.goal : goal;
    if (id === 'league' && old?.goal === 3 && !old.claimed) return { id, title, icon, xp, goal, progress: 0 };
    const finished = !!old && (old.claimed || old.progress >= old.goal);
    return { id, title, icon, xp: old?.claimed ? old.xp : xp, goal: target, progress: finished ? target : Math.min(target, old?.progress ?? 0), claimed: old?.claimed };
  });
}

/** The runner's situation, which decides what quests suit them now. */
export interface QuestContext {
  canBuild: boolean;
  runs: number;
  hasChallenge: boolean;
  raceRun: boolean;
  web: boolean;
  canReadContacts: boolean;
  skipped: string[];
}

export const isFinished = (q: Quest) => q.progress >= q.goal;

/** Quests on offer. Finished ones always stay, even when they'd no longer be offered. */
export function visibleQuests(quests: Quest[], c: QuestContext): Quest[] {
  const met: Record<Need, boolean> = { planner: c.canBuild, challenge: c.hasChallenge, raceRun: c.raceRun, web: c.web, contacts: c.canReadContacts };
  return quests.filter((q) => {
    const def = questDef(q.id);
    if (!def || (!c.web && def.needs?.includes('web'))) return false;
    return isFinished(q) || (!def.retired && (def.needs ?? []).every((n) => met[n]));
  });
}

const BEFORE_FIRST_RUN = ['run', 'plan', 'streaks', 'tip', 'schedule', 'install', 'calendar', 'friend', 'catalog', 'reminders', 'photo', 'challenge'];
const AFTER_FIRST_RUN = ['effort', 'plan', 'week', 'streaks', 'friend', 'ability', 'schedule', 'tip', 'catalog', 'install', 'move', 'photo', 'catalog-add', 'reminders', 'calendar', 'customize', 'challenge', 'league', 'profile', 'custom', 'contacts', 'manual'];

/** Quests to put in front of the runner, best first: ones to collect, then what fits this moment. */
export function suggestQuests(quests: Quest[], c: QuestContext): Quest[] {
  const order = [...(c.raceRun ? ['review'] : []), ...(c.hasChallenge ? ['block'] : []), ...(c.runs === 0 ? BEFORE_FIRST_RUN : []), ...AFTER_FIRST_RUN];
  const rank = (q: Quest) => (order.includes(q.id) ? order.indexOf(q.id) : order.length) - (isFinished(q) ? 100 : 0);
  return visibleQuests(quests, c)
    .filter((q) => !q.claimed && !c.skipped.includes(q.id))
    .sort((x, y) => rank(x) - rank(y));
}
