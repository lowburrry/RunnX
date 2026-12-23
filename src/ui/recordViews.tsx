/**
 * The live part of the recorder. Each kind of run gets its own view: just the
 * numbers, a range to land in, guided steps, or a race against the clock.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import type { PaceRange } from '@/domain/abilityEngine';
import { CATALOG, formatRange } from '@/domain/catalog';
import { formatDuration, parseDuration, RACE_KM } from '@/domain/raceReview';
import { KIND_LABEL, amountText, paceTarget, rangeValue, repOf, stepMetres, stepProgress, type Cue, type LiveRun } from '@/domain/recorder';
import { activeAt, averagePace, clockAt, clockOf, currentPace, splitsOf, type TrackPoint } from '@/domain/runMath';
import type { PlannedWorkout, StepKind, WorkoutType } from '@/domain/types';
import type { Signal } from '@/state/liveRun';
import { useStore } from '@/state/store';

import { Ring, WorkoutChart } from './graphics';
import { Icon, Pill, Txt, tap } from './kit';
import { C, F, R, S, shade, TABULAR } from './theme';

/** Soft text on the dark recorder. */
export const DIM = C.nightMuted;

export const paceText = (secPerKm: number | null | undefined) => (secPerKm ? formatDuration(secPerKm) : '–:––');
const kmText = (metres: number) => (Math.floor(metres / 10) / 100).toFixed(2);

export interface ViewProps {
  run: LiveRun;
  track: TrackPoint[];
  now: number;
}

const SIGNAL: Record<Signal, { icon: string; text: string; color: string }> = {
  off: { icon: 'time', text: 'Time only', color: DIM },
  denied: { icon: 'location-outline', text: 'GPS is off', color: C.nightBad },
  unavailable: { icon: 'location-outline', text: 'No GPS here', color: C.nightBad },
  searching: { icon: 'search', text: 'Looking for GPS', color: C.nightWarn },
  weak: { icon: 'cellular-outline', text: 'Weak GPS', color: C.nightWarn },
  good: { icon: 'locate', text: 'GPS', color: C.nightGood },
};

export function SignalPill({ signal }: { signal: Signal }) {
  const s = SIGNAL[signal];
  return <Pill icon={s.icon} text={s.text} color={s.color} tint={C.nightSoft} />;
}

export function Big({ label, value, size = 28 }: { label: string; value: string; size?: number }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Txt v="h1" color="#fff" numberOfLines={1} style={{ ...TABULAR, fontSize: size, lineHeight: size * 1.2 }}>{value}</Txt>
      <Txt v="tiny" color={DIM} center>{label}</Txt>
    </View>
  );
}

function Hero({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Txt v="display" color="#fff" center numberOfLines={1} style={{ fontSize: 84, lineHeight: 98, letterSpacing: -3 }}>{value}</Txt>
      <Txt v="label" color={DIM}>{label}</Txt>
      {sub && <Txt v="small" color={DIM} center style={{ marginTop: 4 }}>{sub}</Txt>}
    </View>
  );
}

const Panel = ({ children }: { children: ReactNode }) => <View style={{ backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.lg, gap: S.sm }}>{children}</View>;

/** Free runs and "just show up": distance, time, pace and nothing else. */
export function FreeView({ run, track, now }: ViewProps) {
  const clock = clockAt(run.tracker, now);
  const goal = run.showUp ? stepProgress(run, track, now) : null;
  const pace = averagePace(run.tracker.dist, clock);
  return (
    <View style={{ gap: S.xxl, alignItems: 'center' }}>
      {goal ? (
        <Ring size={250} stroke={18} value={goal.share} color={goal.done ? C.success : CATALOG.showup.color} track={C.nightSoft}>
          <Txt v="display" color="#fff" style={{ fontSize: 60, lineHeight: 68 }}>{formatDuration(clock / 1000)}</Txt>
          <Txt v="small" color={DIM}>{goal.done ? 'Done. The rest is a bonus.' : 'of 10 easy minutes'}</Txt>
        </Ring>
      ) : run.gps ? (
        <Hero label="Kilometres" value={kmText(run.tracker.dist)} />
      ) : (
        <Hero label="Time" value={formatDuration(clock / 1000)} />
      )}
      {run.gps && (
        <View style={{ flexDirection: 'row', width: '100%' }}>
          {goal ? <Big label="km" value={kmText(run.tracker.dist)} /> : <Big label="Time" value={formatDuration(clock / 1000)} />}
          <Big label="Pace now" value={paceText(currentPace(run.tracker, now))} />
          <Big label="Average" value={paceText(pace)} />
        </View>
      )}
    </View>
  );
}

/** Easy and long runs: how far into the range, and whether it feels easy. */
export function RangeView({ run, track, now }: ViewProps) {
  const { state } = useStore();
  const range = run.range!;
  const clock = clockAt(run.tracker, now);
  const value = rangeValue(run, now);
  const byTime = range.unit === 'min';
  const pace = currentPace(run.tracker, now);
  const target = paceTarget(run.steps[0], run.type, state.profile, state.goal);
  const splits = splitsOf(track).filter((s) => s.km === 1);
  return (
    <View style={{ gap: S.xl }}>
      {byTime || !run.gps ? <Hero label="Time" value={formatDuration(clock / 1000)} /> : <Hero label="Kilometres" value={kmText(run.tracker.dist)} />}
      {(byTime || run.gps) && <RangeBar value={value} min={range.min} max={range.max} unit={range.unit} color={CATALOG[run.type].color} />}
      {run.gps ? (
        <View style={{ flexDirection: 'row' }}>
          {byTime ? <Big label="km" value={kmText(run.tracker.dist)} /> : <Big label="Time" value={formatDuration(clock / 1000)} />}
          <Big label="Pace now" value={paceText(pace)} />
          <Big label="Average" value={paceText(averagePace(run.tracker.dist, clock))} />
        </View>
      ) : (
        !byTime && <Txt v="small" color={DIM} center>Your plan is {formatRange(range)}. You can add the distance at the end.</Txt>
      )}
      <Feel pace={pace} target={target} />
      {splits.length > 0 && (
        <Txt v="small" color={DIM} center>
          Last km {formatDuration(splits.at(-1)!.sec)}{splits.length > 1 ? ` · the one before ${formatDuration(splits.at(-2)!.sec)}` : ''}
        </Txt>
      )}
    </View>
  );
}

function RangeBar({ value, min, max, unit, color }: { value: number; min: number; max: number; unit: string; color: string }) {
  const top = max * 1.15;
  const pct = (n: number): `${number}%` => `${Math.min(100, (n / top) * 100)}%`;
  const line = value < min ? `${unit === 'km' ? (min - value).toFixed(1) : Math.ceil(min - value)} ${unit} to your range` : value <= max * 1.05 ? 'In your range. Stop whenever you like.' : 'Past your plan. Extra earns no extra XP, so finish when it suits you.';
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ height: 22, borderRadius: 11, backgroundColor: C.nightSoft, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: pct(min), width: pct(Math.max(max - min, top * 0.02)), top: 0, bottom: 0, backgroundColor: color + '59' }} />
        <View style={{ height: '100%', width: pct(value), minWidth: 22, borderRadius: 11, backgroundColor: color }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.md }}>
        <Txt v="small" color="#fff" style={{ fontFamily: F.bold, flex: 1 }}>{line}</Txt>
        <Txt v="small" color={DIM}>{min === max ? min : `${min}–${max}`} {unit}</Txt>
      </View>
    </View>
  );
}

/** Reads the pace as a feeling. Without a known easy pace it only offers the talk test. */
function Feel({ pace, target }: { pace: number | null; target: PaceRange | null }) {
  const [icon, title, text, color] =
    !target || !pace
      ? ['chatbubbles', 'The talk test', 'If you can chat in full sentences, it’s easy enough.', C.nightGood]
      : pace < target.min - 10
        ? ['flame', 'A bit quick for easy', 'Feeling good? Fine. If you can’t chat, ease off a little.', C.nightWarn]
        : pace > target.max + 20
          ? ['leaf', 'Nice and gentle', 'Slow is good here. This still builds your engine.', C.nightGood]
          : ['checkmark-circle', 'Right where easy should be', 'Keep it here, you could do this all day.', C.nightGood];
  return (
    <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center', backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.md }}>
      <Icon name={icon} size={26} color={color} />
      <View style={{ flex: 1 }}>
        <Txt v="h3" color="#fff" style={{ fontSize: 16 }}>{title}</Txt>
        <Txt v="small" color={DIM}>{text}</Txt>
      </View>
    </View>
  );
}

const QUIET = '#8F877E';
export const stepColor = (kind: StepKind, type: WorkoutType) => (kind === 'walk' || kind === 'recover' ? QUIET : kind === 'run' ? CATALOG[type].color : C.success);

/** The shape of the workout, with the current step lit up. */
export function StepsChart({ run, active }: { run: LiveRun; active?: number }) {
  const workout: PlannedWorkout = { id: run.id, weekIndex: 0, date: '', type: run.type, title: run.title, purpose: '', range: run.range!, steps: run.steps, syncStatus: 'local' };
  return <WorkoutChart workout={workout} activeIndex={active} height={40} dark />;
}

/** Structured workouts: what to do now, for how long, and what comes next. */
export function StepsView({ run, track, now }: ViewProps) {
  const { state } = useStore();
  const p = stepProgress(run, track, now);
  const step = run.steps[p.index];
  const next = run.steps[p.index + 1];
  const rep = repOf(run.steps, p.index);
  const color = stepColor(step.kind, run.type);
  const target = paceTarget(step, run.type, state.profile, state.goal);
  const byDistance = stepMetres(step) !== null;
  const blind = byDistance && !run.gps;
  const left = p.done && !next ? 'Done' : blind ? amountText(step) : p.leftMs !== null ? formatDuration(Math.ceil(p.leftMs / 1000)) : metresText(p.leftMetres!);
  return (
    <View style={{ gap: S.lg }}>
      <View style={{ backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.md, gap: S.sm }}>
        <StepsChart run={run} active={p.index} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt v="tiny" color={DIM}>Step {p.index + 1} of {run.steps.length}</Txt>
          {rep && <Txt v="tiny" color="#fff">Rep {rep.rep} of {rep.of}</Txt>}
        </View>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Ring size={236} stroke={18} value={blind ? 0 : p.share} color={color} track={C.nightSoft}>
          <Txt v="label" color={color}>{KIND_LABEL[step.kind]}</Txt>
          <Txt v="display" color="#fff" style={{ fontSize: 54, lineHeight: 62 }}>{left}</Txt>
          <Txt v="small" color="#fff" center numberOfLines={2} style={{ maxWidth: 170 }}>{step.label}</Txt>
        </Ring>
      </View>
      {blind ? (
        <Txt v="small" color={DIM} center>No GPS, so tap Next when you’ve covered it.</Txt>
      ) : target ? (
        <Pill icon="speedometer" text={`Aim for about ${paceText(target.min)}–${paceText(target.max)} /km`} color="#fff" tint={C.nightSoft} style={{ alignSelf: 'center' }} />
      ) : (
        <Txt v="small" color={DIM} center>{EFFORT_CUE[step.intensity]}</Txt>
      )}
      <View style={{ flexDirection: 'row' }}>
        <Big label="Total time" value={formatDuration(clockAt(run.tracker, now) / 1000)} />
        {run.gps && <Big label="km" value={kmText(run.tracker.dist)} />}
        {run.gps && <Big label="Pace now" value={paceText(currentPace(run.tracker, now))} />}
      </View>
      {next && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: S.sm }}>
          <Icon name="arrow-forward" size={16} color={DIM} />
          <Txt v="small" color={DIM} numberOfLines={1}>Next: {next.label} · {amountText(next)}</Txt>
        </View>
      )}
    </View>
  );
}

const EFFORT_CUE = ['', 'Very easy. Let your breathing settle.', 'Easy. You could chat.', 'Steady. A few words at a time.', 'Strong, but in control.', 'Hard. Hold your form.'];
const metresText = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.ceil(m / 10) * 10} m`);

/** Time trials and races: where you will finish at this pace, and every split. */
export function RaceView({ run, track, now }: ViewProps) {
  const { state } = useStore();
  const p = stepProgress(run, track, now);
  const step = run.steps[p.index];
  const goalM = stepMetres(step)!;
  const pace = averagePace(p.metres, p.ms);
  const finish = p.done ? p.ms / 1000 : pace && p.metres >= 300 ? (p.ms + p.leftMetres! * pace) / 1000 : null;
  const race = state.goal.race;
  const target = race?.targetTime && Math.abs(RACE_KM[race.distance] * 1000 - goalM) < 50 ? parseDuration(race.targetTime) : null;
  const gap = target && finish ? Math.round(finish - target) : null;
  const from = run.marks[p.index];
  const startM = run.tracker.dist - p.metres;
  const splits = Array.from({ length: Math.floor(p.metres / 1000) }, (_, i) => (clockOf(track, startM + (i + 1) * 1000) - (i ? clockOf(track, startM + i * 1000) : from)) / 1000);
  if (!run.gps) return <Hero label="Race clock" value={formatDuration(p.ms / 1000)} sub={`${amountText(step)}. Tap Next when you cross the line.`} />;
  return (
    <View style={{ gap: S.lg }}>
      <Hero label="Race clock" value={formatDuration(p.ms / 1000)} />
      <RangeBarRace share={p.share} metres={p.metres} goal={goalM} />
      <Panel>
        <View style={{ flexDirection: 'row' }}>
          <Big label="Finish at this pace" value={finish ? formatDuration(finish) : '–:––'} />
          <Big label="Average /km" value={paceText(pace)} />
        </View>
        <Txt v="small" color={gap !== null && gap <= 0 ? C.nightGood : DIM} center>
          {gap === null ? (finish ? 'Run it even. The last kilometre is yours.' : 'Start calm. The estimate settles after 300 m.') : gap === 0 ? 'Right on your goal' : `${formatDuration(Math.abs(gap))} ${gap < 0 ? 'ahead of' : 'behind'} your ${race!.targetTime} goal`}
        </Txt>
      </Panel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.sm }}>
        {splits.slice(-4).map((sec, i) => {
          const km = Math.max(0, splits.length - 4) + i + 1;
          return <Pill key={km} text={`Km ${km}  ${formatDuration(sec)}`} color="#fff" tint={C.nightSoft} />;
        })}
        <Pill icon="speedometer" text={`Now ${paceText(currentPace(run.tracker, now))}`} color={DIM} tint={C.nightSoft} />
      </View>
    </View>
  );
}

function RangeBarRace({ share, metres, goal }: { share: number; metres: number; goal: number }) {
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ height: 22, borderRadius: 11, backgroundColor: C.nightSoft, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${share * 100}%`, minWidth: 22, borderRadius: 11, backgroundColor: C.brand }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt v="small" color="#fff" style={{ fontFamily: F.bold }}>{kmText(metres)} km</Txt>
        <Txt v="small" color={DIM}>{share >= 1 ? 'Finished!' : `${metresText(goal - metres)} to go`}</Txt>
      </View>
    </View>
  );
}

/** One line about anything that makes the numbers less certain right now. */
export function LiveNote({ run, signal, now }: { run: LiveRun; signal: Signal; now: number }) {
  const t = run.tracker;
  const still = t.stillSince !== undefined;
  const note =
    t.runningSince === undefined
      ? null
      : !run.gps
        ? null
        : signal === 'denied' || signal === 'unavailable'
          ? 'GPS is off, so distance has stopped. Time keeps counting.'
          : signal === 'searching'
            ? 'No GPS right now. If it comes back soon, the missing bit is filled in with a straight line.'
            : signal === 'weak'
              ? 'GPS is too vague here to measure distance. Open sky helps. On iPhone, check Precise Location is on.'
              : t.tooFast
                ? 'That’s faster than running, so it isn’t counted.'
                : still && t.autoPause
                  ? `Paused for you while you stand still. Total ${formatDuration(activeAt(t, now) / 1000)}.`
                  : null;
  if (!note) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', backgroundColor: '#3A2F1B', borderRadius: R.md, paddingVertical: S.sm, paddingHorizontal: S.md }}>
      <Icon name={still ? 'pause-circle' : 'information-circle'} size={18} color={C.nightWarn} />
      <Txt v="small" color={C.nightWarn} style={{ flex: 1 }}>{note}</Txt>
    </View>
  );
}

const CUE_MS = 3200;

/** A big banner that drops in when a step changes, then gets out of the way. */
export function CueBanner({ cue, color }: { cue: Cue; color: string }) {
  const [gone, setGone] = useState(false);
  const reduced = useReducedMotion();
  const y = useSharedValue(reduced ? 0 : -160);
  useEffect(() => {
    y.set(withTiming(0, { duration: 320, easing: Easing.out(Easing.back(1.4)) }));
    const out = setTimeout(() => y.set(withTiming(reduced ? 0 : -200, { duration: 260 })), CUE_MS - 260);
    const end = setTimeout(() => setGone(true), CUE_MS);
    return () => {
      clearTimeout(out);
      clearTimeout(end);
    };
  }, [y, reduced]);
  const drop = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  if (gone) return null;
  return (
    <Animated.View accessibilityLiveRegion="assertive" pointerEvents="none" style={[{ position: 'absolute', left: S.md, right: S.md, top: S.sm, zIndex: 5, borderRadius: R.lg, backgroundColor: shade(color, 0.22), paddingBottom: 5 }, drop]}>
      <View style={{ borderRadius: R.lg, backgroundColor: color, padding: S.lg, alignItems: 'center' }}>
        <Txt v="h1" color="#fff" center>{cue.title}</Txt>
        <Txt v="body" color="#fff" center style={{ fontFamily: F.bold }}>{cue.text}</Txt>
      </View>
    </Animated.View>
  );
}

const HOLD_MS = 1000;

/** Fills up while held. A short tap asks instead, so nobody needs to be able to hold. */
export function HoldToFinish({ onHold, onTap, color }: { onHold: () => void; onTap: () => void; color?: string }) {
  const fill = useSharedValue(0);
  const inner = useAnimatedStyle(() => ({ transform: [{ scale: fill.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Finish run"
      delayLongPress={HOLD_MS}
      onPressIn={() => fill.set(withTiming(1, { duration: HOLD_MS, easing: Easing.linear }))}
      onPressOut={() => fill.set(withTiming(0, { duration: 160 }))}
      onLongPress={() => { tap('success'); onHold(); }}
      onPress={() => { tap(); onTap(); }}
      style={{ alignItems: 'center', gap: 6, width: 92 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color ?? C.nightSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <Animated.View style={[{ position: 'absolute', width: 64, height: 64, borderRadius: 32, backgroundColor: C.danger }, inner]} />
        <Icon name="stop" size={26} color="#fff" />
      </View>
      <Txt v="tiny" color={DIM}>Hold to finish</Txt>
    </Pressable>
  );
}
