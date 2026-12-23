/** The trend charts on Progress: weekly distance large, then a small tile for each other trend with a sheet behind it. */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { prettyDate } from '@/domain/dates';
import { TREND_RUNS, amount, clock, mileageTakeaway, recentEasy, takeaway, weeksWith, type Mileage, type MileageWeek, type Picture, type TrendId, type TrendWeek } from '@/domain/trends';

import { Sheet, WEEK_STYLE } from './chrome';
import { InfoRow } from './compass';
import { Card, Icon, Txt, tap } from './kit';
import { C, F, R, S, shade } from './theme';

const TRENDS: Record<TrendId, { title: string; icon: string; color: string; what: string; why: string; how: string }> = {
  pace: {
    title: 'Easy pace', icon: 'leaf', color: C.success,
    what: 'Your middle pace each week on runs that felt easy or very easy. Higher on the chart is quicker.',
    why: 'When the same easy effort carries you faster, your engine has grown.',
    how: 'Don’t chase it. Run by feel, rate your runs, and the pace comes by itself.',
  },
  load: {
    title: 'Training load', icon: 'barbell', color: '#3B82F6',
    what: 'How long you ran times how hard it felt, added up for the week. An hour at a comfortably hard effort is about 100. The dark line is your average of the four weeks before.',
    why: 'Distance alone misses effort. A short week of hard runs can ask as much of you as a long easy one.',
    how: 'Staying near the line most weeks works well. After a tall bar, an easier week helps.',
  },
  easy: {
    title: 'Easy running', icon: 'happy', color: '#14B8A6',
    what: 'How much of your running time was easy each week. The dark line is 80%.',
    why: 'Mostly easy running is what lets you run often, and it leaves energy for the harder days.',
    how: 'If you’re well under the line, slow a run down until you could chat.',
  },
  consistency: {
    title: 'Consistency', icon: 'calendar', color: C.xp,
    what: 'Runs you did each week. The dark line is your weekly goal.',
    why: 'Turning up most weeks matters more than any single run.',
    how: 'If the goal feels like a stretch most weeks, lower it by one. A kept small week beats a missed big one.',
  },
};
const ORDER: TrendId[] = ['pace', 'load', 'easy', 'consistency'];

interface Point {
  week: TrendWeek;
  value: number | null;
  marker?: number | null;
  color: string;
}

function pointsFor(id: TrendId, p: Picture): Point[] {
  const { color } = TRENDS[id];
  return p.weeks.map((week) => {
    if (id === 'pace') return { week, value: week.pace, color };
    if (id === 'load') return { week, value: week.load, marker: week.usualLoad, color };
    if (id === 'easy') return { week, value: week.easyShare === null ? null : week.easyShare * 100, marker: 80, color };
    return { week, value: week.runs, marker: week.target, color: week.status === 'kept' ? C.flame : week.status === 'protected' ? C.shield : week.status === 'paused' ? '#A5B4FC' : '#C9C3F7' };
  });
}

const show = (id: TrendId, v: number) => (id === 'pace' ? clock(v) : id === 'easy' ? `${Math.round(v)}%` : `${Math.round(v)}`);

const VALUE = { pace: 'pace', load: 'load', easy: 'easyShare' } as const;
const ready = (id: TrendId, p: Picture) => p.count >= TREND_RUNS && (id === 'consistency' || weeksWith(p, VALUE[id]).length >= 2);

/** The figure on the tile, and the few words that say what it is. */
function headline(id: TrendId, p: Picture): { value: string; note: string } {
  if (id === 'pace') return { value: `${clock(weeksWith(p, 'pace').at(-1)?.pace ?? 0)} /km`, note: 'latest easy week' };
  if (id === 'easy') return { value: `${recentEasy(p)}% easy`, note: 'last 4 weeks' };
  const now = p.weeks.at(-1);
  if (id === 'load') {
    const last = p.weeks.at(-2);
    return last?.load ? { value: `${Math.round(last.load)}`, note: last.usualLoad ? `last week, usually ${Math.round(last.usualLoad)}` : 'last week' } : { value: `${Math.round(now?.load ?? 0)}`, note: 'this week so far' };
  }
  return { value: now?.target ? `${now.runs} of ${now.target}` : `${now?.runs ?? 0}`, note: 'runs this week' };
}

export function TrendGrid({ picture, onOpen }: { picture: Picture; onOpen: () => void }) {
  const [open, setOpen] = useState<TrendId | null>(null);
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
        {ORDER.map((id) => (
          <View key={id} style={{ flexBasis: '46%', flexGrow: 1 }} accessible accessibilityRole="button" accessibilityLabel={`${TRENDS[id].title} trend`}>
            <TrendTile id={id} picture={picture} onPress={() => { setOpen(id); onOpen(); }} />
          </View>
        ))}
      </View>
      <TrendSheet id={open} picture={picture} onClose={() => setOpen(null)} />
    </>
  );
}

function TrendTile({ id, picture, onPress }: { id: TrendId; picture: Picture; onPress: () => void }) {
  const t = TRENDS[id];
  const on = ready(id, picture);
  const h = on ? headline(id, picture) : null;
  return (
    <Card onPress={onPress} style={{ padding: S.md, gap: 6, height: on ? 184 : 140 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={t.icon} size={16} color={t.color} />
        <Txt v="h3" style={{ fontSize: 14, lineHeight: 18, flex: 1 }} numberOfLines={1}>{t.title}</Txt>
        <Icon name="chevron-forward" size={14} color={C.lineDark} />
      </View>
      {h ? (
        <>
          <View>
            <Txt v="h2" color={shade(t.color, 0.12)} style={{ fontFamily: F.black, fontSize: 20, lineHeight: 25 }} numberOfLines={1}>{h.value}</Txt>
            <Txt v="tiny" color={C.muted}>{h.note}</Txt>
          </View>
          <View style={{ flex: 1 }} />
          <Chart id={id} picture={picture} height={52} />
        </>
      ) : (
        <>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, borderRadius: R.chip }}>
            <Icon name={t.icon} size={26} color={C.lineDark} />
          </View>
          <Txt v="tiny" color={C.muted} style={{ fontSize: 12, lineHeight: 15 }}>{waiting(id, picture)}</Txt>
        </>
      )}
    </Card>
  );
}

function waiting(id: TrendId, p: Picture): string {
  const left = TREND_RUNS - p.count;
  if (left > 0) return p.count ? `${left} more run${left === 1 ? '' : 's'} to go` : `Starts after ${TREND_RUNS} runs`;
  if (id !== 'pace') return 'Rate how your runs feel to see it';
  return p.unit === 'min' ? 'Needs easy runs with a distance' : 'Needs easy runs in 2 weeks';
}

function TrendSheet({ id, picture, onClose }: { id: TrendId | null; picture: Picture; onClose: () => void }) {
  if (!id) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const t = TRENDS[id];
  const on = ready(id, picture);
  return (
    <Sheet visible onClose={onClose} title={t.title}>
      <ScrollView style={{ maxHeight: 540 }} contentContainerStyle={{ gap: S.lg }} showsVerticalScrollIndicator={false}>
        {on ? <Detail id={id} picture={picture} /> : <Txt v="body" color={C.inkSoft}>Nothing to draw yet. {waiting(id, picture)}, and it fills in from your own runs.</Txt>}
        <InfoRow icon="eye" title="What it shows" text={t.what} color={t.color} />
        <InfoRow icon="help-circle" title="Why it matters" text={t.why} color={t.color} />
        <InfoRow icon="footsteps" title="How to use it" text={t.how} color={t.color} />
      </ScrollView>
    </Sheet>
  );
}

function Detail({ id, picture }: { id: TrendId; picture: Picture }) {
  const points = pointsFor(id, picture);
  const lastWith = points.reduce((m, p, i) => (p.value ? i : m), points.length - 1);
  const [picked, setPicked] = useState(lastWith);
  const w = points[picked];
  const text = takeaway(id, picture);
  const current = picked === points.length - 1;
  return (
    <View style={{ gap: S.md }}>
      {text && <Txt v="body" style={{ fontFamily: F.bold }}>{text}</Txt>}
      <Chart id={id} picture={picture} height={150} axis picked={picked} onPick={setPicked} />
      <View style={{ backgroundColor: C.bg, borderRadius: R.tile, padding: S.md }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{current ? 'This week so far' : `Week of ${prettyDate(w.week.start)}`}</Txt>
        <Txt v="small" color={C.inkSoft}>{weekLine(id, w, current)}</Txt>
      </View>
      <Txt v="tiny" color={C.muted} center>Tap a week to see it</Txt>
    </View>
  );
}

function weekLine(id: TrendId, { week, value }: Point, current: boolean): string {
  if (id === 'consistency') {
    const kept = week.status && week.status !== 'in-progress' && week.status !== 'missed' ? ` ${WEEK_STYLE[week.status].label}.` : '';
    return `${week.runs} run${week.runs === 1 ? '' : 's'}${week.target ? `, goal ${week.target}` : ''}.${kept}`;
  }
  if (id === 'pace') return value ? `${clock(value)} per km on your easy runs.` : 'No rated easy runs.';
  if (value === null) return week.runs ? 'Not enough runs rated to tell.' : current ? 'No runs yet.' : 'No runs.';
  if (id === 'easy') return `${Math.round(value)}% of your running time was easy.`;
  return `${Math.round(value)} points.${week.usualLoad ? ` Your average before it was ${Math.round(week.usualLoad)}.` : ''}`;
}

/** A round step so an axis has two or three clean lines above zero. */
function niceTop(max: number): { top: number; step: number } {
  const step = [1, 2, 5, 10, 15, 20, 30, 50, 100, 200, 500].find((s) => max / s <= 3) ?? Math.ceil(max / 3);
  return { top: Math.max(step, Math.ceil(max / step) * step), step };
}

function Chart({ id, picture, height, axis, picked, onPick }: { id: TrendId; picture: Picture; height: number; axis?: boolean; picked?: number; onPick?: (i: number) => void }) {
  const points = pointsFor(id, picture);
  const line = id === 'pace';
  const values = points.flatMap((p) => [p.value, p.marker]).filter((v): v is number => v !== null && v !== undefined);
  let lo = 0;
  let hi: number;
  let ticks: number[];
  if (line) {
    // Whole 15 seconds, at least 30 apart, so small wobbles don't look like leaps.
    const step = Math.max(...values) - Math.min(...values) > 90 ? 60 : 15;
    lo = Math.floor((Math.min(...values) - 5) / step) * step;
    hi = Math.max(lo + step * 2, Math.ceil((Math.max(...values) + 5) / step) * step);
    ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
    if (ticks.length > 5) ticks = ticks.filter((_, i) => i % 2 === 0);
  } else {
    const { top, step } = id === 'easy' ? { top: 100, step: 50 } : niceTop(Math.max(1, ...values));
    hi = top;
    ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  }
  const at = (v: number) => (line ? (hi - v) / (hi - lo) : v / hi);
  const label = (i: number) => (i === points.length - 1 ? 'Now' : prettyDate(points[i].week.start));
  const every = points.length > 5 ? 2 : 1;
  return (
    <View accessibilityLabel={`${TRENDS[id].title}: ${points.map((p) => `${prettyDate(p.week.start)} ${p.value === null ? 'none' : show(id, p.value)}`).join(', ')}`}>
      {axis && <Txt v="tiny" color={C.muted} style={{ marginBottom: 6 }}>{line ? 'min per km, quicker at the top' : id === 'consistency' ? 'runs' : id === 'easy' ? '% of running time' : 'points'}</Txt>}
      <View style={{ flexDirection: 'row' }}>
        {axis && (
          <View style={{ width: 36, height }}>
            {ticks.map((t) => (
              <Txt key={t} v="tiny" color={C.muted} style={{ position: 'absolute', right: 8, bottom: at(t) * height - 7 }}>{line ? clock(t) : `${t}`}</Txt>
            ))}
          </View>
        )}
        <View style={{ flex: 1, height }}>
          {axis ? (
            ticks.map((t) => <View key={t} style={{ position: 'absolute', left: 0, right: 0, bottom: at(t) * height, height: 1, backgroundColor: C.line }} />)
          ) : (
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 1, backgroundColor: C.line }} />
          )}
          {line ? (
            <Line points={points} at={at} height={height} color={TRENDS[id].color} big={!!axis} picked={picked} />
          ) : (
            <View style={{ flex: 1, flexDirection: 'row' }}>
              {points.map((p, i) => (
                <View key={p.week.start} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                  <Bar height={at(p.value ?? 0) * height} color={p.color} delay={i * 45} faded={picked !== undefined && picked !== i} />
                  {!!p.marker && <View style={{ position: 'absolute', bottom: at(p.marker) * height - 1, width: '82%', maxWidth: 34, height: axis ? 3 : 2, borderRadius: 2, backgroundColor: C.inkSoft }} />}
                </View>
              ))}
            </View>
          )}
          {onPick && (
            <View style={{ position: 'absolute', top: 0, bottom: -24, left: 0, right: 0, flexDirection: 'row' }}>
              {points.map((p, i) => (
                <Pressable key={p.week.start} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={i === points.length - 1 ? 'This week' : `Week of ${prettyDate(p.week.start)}`} onPress={() => { tap(); onPick(i); }} />
              ))}
            </View>
          )}
        </View>
      </View>
      {axis ? (
        <View style={{ flexDirection: 'row', marginLeft: 36, marginTop: 6, height: 14 }}>
          {points.map((p, i) => (
            <View key={p.week.start} style={{ flex: 1, alignItems: 'center' }}>
              {(points.length - 1 - i) % every === 0 && <Txt v="tiny" color={i === picked ? C.ink : C.muted} numberOfLines={1} style={{ width: 52, textAlign: 'center' }}>{label(i)}</Txt>}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', justifyContent: points.length > 1 ? 'space-between' : 'center', marginTop: 4 }}>
          {points.length > 1 && <Txt v="tiny" color={C.muted}>{label(0)}</Txt>}
          <Txt v="tiny" color={C.muted}>{label(points.length - 1)}</Txt>
        </View>
      )}
    </View>
  );
}

/** Halfway to white, solid so grid lines don't show through. */
const pale = (hex: string) => `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) + 255) / 2).toString(16).padStart(2, '0')).join('')}`;

function Bar({ height, color, delay, faded }: { height: number; color: string; delay: number; faded: boolean }) {
  const h = useSharedValue(0);
  useEffect(() => {
    h.set(withDelay(delay, withTiming(Math.max(3, height), { duration: 520, easing: Easing.out(Easing.cubic) })));
  }, [delay, h, height]);
  const anim = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[{ width: '62%', maxWidth: 26, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, backgroundColor: height > 0 ? (faded ? pale(color) : color) : C.line }, anim]} />;
}

const DISTANCE = {
  icon: 'stats-chart',
  what: 'Everything you ran each week, races included. The shaded band is the distance that suited you that week.',
  why: 'Regular weekly distance is the biggest part of getting fitter. Legs and lungs grow on what you do week after week.',
  how: 'Aim for a steady line that creeps up, with a lighter week now and then. Staying inside the band beats one huge week.',
};
const TIMED = {
  ...DISTANCE,
  what: 'All the time you spent running each week. Add a distance to your runs and it can switch to kilometres.',
  how: 'Let it creep up when it feels good. A quieter week now and then is part of it.',
};
const hours = (min: number) => (min < 60 ? `${Math.round(min)} min` : `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`);

/** The main trend: how far the runner goes each week, next to the range that suited them. */
export function WeeklyDistance({ mileage, onOpen }: { mileage: Mileage; onOpen: () => void }) {
  const { weeks, unit } = mileage;
  const [picked, setPicked] = useState(weeks.length - 1);
  const [about, setAbout] = useState(false);
  const w = weeks[picked];
  const title = unit === 'km' ? 'Weekly distance' : 'Weekly running time';
  const info = unit === 'km' ? DISTANCE : TIMED;
  const text = mileageTakeaway(mileage);
  if (!w) return null;
  const now = picked === weeks.length - 1;
  const empty = weeks.every((x) => !x.done);
  return (
    <Card style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={info.icon} size={20} color={C.flame} />
        <Txt v="h2" style={{ flex: 1, fontSize: 19, lineHeight: 24 }}>{title}</Txt>
        <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={`About ${title.toLowerCase()}`} onPress={() => { tap(); setAbout(true); onOpen(); }}>
          <Icon name="information-circle-outline" size={20} color={C.muted} />
        </Pressable>
      </View>
      {empty ? (
        <View style={{ alignItems: 'center', gap: S.sm, padding: S.xl, borderWidth: 2, borderStyle: 'dashed', borderColor: C.line, borderRadius: R.md }}>
          <Icon name={info.icon} size={30} color={C.lineDark} />
          <Txt v="small" color={C.inkSoft} center>Your weeks add up here, starting with your next run.</Txt>
        </View>
      ) : (
        <>
          <View>
            <Txt v="tiny" color={C.muted} style={{ fontSize: 12 }}>{now ? 'This week so far' : `Week of ${prettyDate(w.start)}`}</Txt>
            <Txt v="h1" color={shade(C.flame, 0.12)} style={{ fontSize: 34, lineHeight: 41 }}>{amount(w.done, unit)}</Txt>
            <Txt v="small" color={C.inkSoft}>{weekNote(w, unit, now)}</Txt>
          </View>
          <DistanceChart weeks={weeks} unit={unit} picked={picked} onPick={setPicked} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.lg, rowGap: 4 }}>
            {weeks.some((x) => x.range) && <Key color={BAND} text="Suits you" />}
            <Key color={C.flame} text="Run" />
            {weeks.some((x) => x.planned > 0) && <Key color="#fff" border={PLANNED} text="Still planned" />}
          </View>
          {text && <Txt v="body" style={{ fontFamily: F.bold }}>{text}</Txt>}
        </>
      )}
      <Sheet visible={about} onClose={() => setAbout(false)} title={title}>
        <View style={{ gap: S.lg }}>
          <InfoRow icon="eye" title="What it shows" text={info.what} color={C.flame} />
          <InfoRow icon="help-circle" title="Why it matters" text={info.why} color={C.flame} />
          <InfoRow icon="footsteps" title="How to use it" text={info.how} color={C.flame} />
        </View>
      </Sheet>
    </Card>
  );
}

const KIND_NOTE: Partial<Record<NonNullable<MileageWeek['kind']>, string>> = { lighter: 'Lighter week.', taper: 'Easing down for a race.', recovery: 'Recovering from a race.', comeback: 'Easing back in.' };

function weekNote(w: MileageWeek, unit: Mileage['unit'], now: boolean): string {
  const runs = w.runs ? `${w.runs} run${w.runs === 1 ? '' : 's'}${unit === 'km' ? `, ${hours(w.minutes)}` : ''}.` : now ? 'No runs yet.' : 'No runs.';
  return [
    runs,
    w.planned > 0 && `About ${amount(w.planned, 'km')} still planned.`,
    w.range && `${w.range.min} to ${w.range.max} km ${now ? 'suits' : 'suited'} you.`,
    w.kind && KIND_NOTE[w.kind],
    w.estimated > 0 && `${w.estimated === 1 ? 'One run without a distance is' : `${w.estimated} runs without a distance are`} estimated.`,
  ].filter(Boolean).join(' ');
}

const BAND = '#FFE3BF';
const PLANNED = '#FFB347';

function Key({ color, border = color, text }: { color: string; border?: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 11, height: 11, borderRadius: 3, borderWidth: 2, borderColor: border, backgroundColor: color }} />
      <Txt v="tiny" color={C.muted}>{text}</Txt>
    </View>
  );
}

function DistanceChart({ weeks, unit, picked, onPick }: { weeks: MileageWeek[]; unit: Mileage['unit']; picked: number; onPick: (i: number) => void }) {
  const height = 170;
  const { top, step } = niceTop(Math.max(1, ...weeks.map((w) => Math.max(w.done + w.planned, w.range?.max ?? 0))));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const at = (v: number) => (v / top) * height;
  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 28, height }}>
          {ticks.map((t) => <Txt key={t} v="tiny" color={C.muted} style={{ position: 'absolute', right: 8, bottom: at(t) - 7 }}>{t}</Txt>)}
        </View>
        <View style={{ flex: 1, height }}>
          {ticks.map((t) => <View key={t} style={{ position: 'absolute', left: 0, right: 0, bottom: at(t), height: 1, backgroundColor: C.line }} />)}
          <View style={{ flex: 1, flexDirection: 'row' }}>
            {weeks.map((w, i) => (
              <Pressable
                key={w.start}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}
                accessibilityRole="button"
                accessibilityState={{ selected: i === picked }}
                accessibilityLabel={`${i === weeks.length - 1 ? 'This week' : `Week of ${prettyDate(w.start)}`}, ${amount(w.done, unit)}`}
                onPress={() => { tap(); onPick(i); }}>
                {w.range && <View style={{ position: 'absolute', left: 0, right: 0, bottom: at(w.range.min), height: at(w.range.max - w.range.min), backgroundColor: BAND }} />}
                {w.planned > 0 && <View style={{ position: 'absolute', bottom: 0, width: '62%', maxWidth: 26, height: at(w.done + w.planned), borderRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, borderWidth: 2, borderColor: PLANNED, backgroundColor: '#fff' }} />}
                {(w.done > 0 || !w.planned) && <Bar height={at(w.done)} color={C.flame} delay={i * 35} faded={i !== picked} />}
              </Pressable>
            ))}
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', marginLeft: 28, marginTop: 6, height: 14 }}>
        {weeks.map((w, i) => (
          <View key={w.start} style={{ flex: 1, alignItems: 'center' }}>
            {(weeks.length - 1 - i) % 3 === 0 && <Txt v="tiny" color={i === picked ? C.ink : C.muted} numberOfLines={1} style={{ width: 52, maxWidth: 52, textAlign: 'center' }}>{i === weeks.length - 1 ? 'Now' : prettyDate(w.start)}</Txt>}
          </View>
        ))}
      </View>
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Line({ points, at, height, color, big, picked }: { points: Point[]; at: (v: number) => number; height: number; color: string; big: boolean; picked?: number }) {
  const [width, setWidth] = useState(0);
  const dot = big ? 14 : 8;
  const xy = points
    .map((p, i) => ({ i, x: ((i + 0.5) / points.length) * width, y: p.value === null ? null : (1 - at(p.value)) * height }))
    .filter((p): p is { i: number; x: number; y: number } => p.y !== null);
  const length = xy.reduce((t, p, i) => (i ? t + Math.hypot(p.x - xy[i - 1].x, p.y - xy[i - 1].y) : 0), 0);
  const drawn = useSharedValue(0);
  useEffect(() => {
    if (width) drawn.set(withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [drawn, width]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - drawn.value) }));
  const dots = useAnimatedStyle(() => ({ opacity: drawn.value }));
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <>
          <Svg width={width} height={height} style={{ position: 'absolute' }}>
            <AnimatedPath d={xy.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join('')} stroke={color} strokeWidth={big ? 4 : 3} strokeLinejoin="round" strokeLinecap="round" fill="none" strokeDasharray={`${length} ${length}`} animatedProps={props} />
          </Svg>
          <Animated.View style={[{ position: 'absolute', top: 0, left: 0 }, dots]}>
            {xy.map((p) => {
              const size = p.i === picked ? dot + 6 : dot;
              return <View key={p.i} style={{ position: 'absolute', left: p.x - size / 2, top: p.y - size / 2, width: size, height: size, borderRadius: size, backgroundColor: p.i === picked ? color : '#fff', borderWidth: big ? 3 : 2, borderColor: color }} />;
            })}
          </Animated.View>
        </>
      )}
    </View>
  );
}
