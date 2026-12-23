/**
 * The weekly league: a pack of about ten runners, each ranked on their own
 * plan. The scoring itself runs on the server (supabase/migrations).
 */
export const RUNS_TO_UNLOCK = 3;
export const MOVERS = 3;

export interface Rank {
  name: string;
  color: string;
  tint: string;
  icon: string;
  line: string;
}

/** Lowest to highest. */
export const RANKS: Rank[] = [
  { name: 'Warm-up', color: '#0EA5A4', tint: '#DDF7F5', icon: 'sunny', line: 'Everyone starts here.' },
  { name: 'Strider', color: '#3B82F6', tint: '#E3EEFF', icon: 'walk', line: 'You’ve found your stride.' },
  { name: 'Pacer', color: '#6C5CE7', tint: '#EFECFF', icon: 'speedometer', line: 'Steady, week after week.' },
  { name: 'Kicker', color: '#DB2777', tint: '#FDE7F1', icon: 'flash', line: 'Strong right to the end.' },
  { name: 'Frontrunner', color: '#E0521A', tint: '#FFEFE7', icon: 'flag', line: 'Others set off after you.' },
  { name: 'Trailblazer', color: '#1F2937', tint: '#E5E7EB', icon: 'compass', line: 'Nobody ahead but the trail.' },
];

export const rankOf = (rank: number): Rank => RANKS[Math.max(0, Math.min(RANKS.length - 1, rank))];

export const LEAGUE_RULES = [
  { icon: 'people', title: 'Your pack', body: 'Each Monday you join a pack of about 10 runners, with ranks and weekly goals close to yours where there are enough people.' },
  { icon: 'checkmark-done', title: 'Your plan, not your pace', body: 'You’re placed by how much of your own week you’ve done. 2 of 2 beats 3 of 5. It stops at 100%, so extra runs add nothing.' },
  { icon: 'calendar', title: 'If it’s level', body: 'Whoever kept more of their last four weeks goes first. Still level? You share the place.' },
  { icon: 'arrow-up', title: 'Moving up', body: 'Finish the week in the top 3 with all your runs recorded and you go up a rank.' },
  { icon: 'shield-checkmark', title: 'Keep your week, keep your rank', body: 'Reach your weekly goal and you can’t move down, whatever your place. Only the last 3 who missed their week drop one rank.' },
  { icon: 'bed', title: 'Need a break?', body: 'Pause in Settings and you sit the week out. Your rank waits, and nobody is told why.' },
  { icon: 'create', title: 'Runs typed in by hand', body: 'They count for your week and protect your rank. Only recorded runs of 10 minutes or more, one a day, help you move up.' },
];
