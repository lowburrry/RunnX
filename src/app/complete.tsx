/**
 * Post-run celebration, Duolingo lesson-end style: XP flying into the level bar,
 * the level-up when there is one, the week's flame, then the effort rating that
 * teaches the plan how hard it was.
 */
import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatRange } from '@/domain/catalog';
import { upcomingClash } from '@/domain/hardDays';
import type { FinishedRun, PlannedWorkout } from '@/domain/types';
import { useDerived, useStore, type RunResult } from '@/state/store';
import { Appear, LevelUpScene, Medal, Scene, ShockRing, SparkBurst, XpBurst, backOut, easeOut, hump, span, useCue, useHaptic, useTimeline, xpBurstLength, type Clock } from '@/ui/celebrations';
import { Confetti, Flame, LiveFlame } from '@/ui/graphics';
import { HardDayCard } from '@/ui/hardDay';
import { Button, Card, Icon, Pill, Rise, Txt, tap } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S, shade } from '@/ui/theme';

type Stage = 'xp' | 'level' | 'week' | 'effort' | 'hard-day';

const EFFORT = [
  { v: 1, icon: 'happy', label: 'Very easy', color: C.success },
  { v: 2, icon: 'happy-outline', label: 'Easy', color: '#84CC16' },
  { v: 3, icon: 'remove-circle-outline', label: 'Steady', color: C.warn },
  { v: 4, icon: 'sad-outline', label: 'Hard', color: '#F97316' },
  { v: 5, icon: 'skull-outline', label: 'All out', color: C.danger },
];

export default function Complete() {
  const { state, dispatch } = useStore();
  const { today } = useDerived();
  const res = state.lastResult;
  const run = state.runs.find((r) => r.id === res?.runId);
  const planned = state.plan?.workouts.find((w) => w.id === res?.workoutId);
  const stages: Stage[] = ['xp', ...(res && res.levelAfter > res.levelBefore ? (['level'] as Stage[]) : []), 'week', 'effort', 'hard-day'];
  const [i, setI] = useState(0);
  const [openRun, setOpenRun] = useState(false);
  const [moving, setMoving] = useState(false);
  const [effort, setEffort] = useState<number | null>(run?.effort ?? null);
  const stage = stages[i];

  if (!res) return <Redirect href="/today" />;

  // Only this run: is a hard workout waiting the day after it?
  const clash = run && upcomingClash([{ ...run, effort: effort ?? undefined }], state.plan, today);
  const next = () => setI(i + 1);
  const leave = (open: boolean) => {
    router.replace('/today');
    if (open) router.push(`/run/${res.runId}`);
  };
  const rate = (open: boolean) => {
    if (effort) dispatch({ type: 'rateEffort', runId: res.runId, effort });
    if (!clash) return leave(open);
    setOpenRun(open);
    next();
  };

  if (stage === 'xp') return <XpStage res={res} total={state.runner.xp} partial={partialText(run, planned, res.xp.completion)} onNext={next} />;
  if (stage === 'level') return <LevelUpScene from={res.levelBefore} to={res.levelAfter} onNext={next} />;
  if (stage === 'week') return <WeekStage res={res} onNext={next} />;
  if (stage === 'hard-day') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, justifyContent: 'center', gap: S.xl }}>
          {clash ? (
            <Rise>
              <Txt v="h1" center style={{ marginBottom: S.lg }}>Before you go</Txt>
              <HardDayCard clash={clash} onMove={() => setMoving(true)} onKeep={() => leave(openRun)} />
            </Rise>
          ) : (
            <Rise style={{ alignItems: 'center', gap: S.md }}>
              <Icon name="checkmark-circle" size={72} color={C.success} />
              <Txt v="h1" center>Good call</Txt>
              <Txt v="body" center color={C.inkSoft}>Your legs get the time they need, and the work you did today pays off.</Txt>
            </Rise>
          )}
        </View>
        {!clash && (
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.xl }}>
            <Button title="Done" color={C.success} onPress={() => leave(openRun)} />
          </View>
        )}
        <RescheduleSheet workout={moving && clash ? clash.workout : null} onClose={() => setMoving(false)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.xl }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Rise style={{ width: '100%' }}>
            <Txt v="h1" center>How did that feel?</Txt>
            <Txt v="body" center color={C.inkSoft} style={{ marginTop: 4, marginBottom: S.xl }}>Your answer helps tune the next weeks.</Txt>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {EFFORT.map((e) => (
                <EffortFace key={e.v} {...e} selected={effort === e.v} onPress={() => setEffort(e.v)} />
              ))}
            </View>
          </Rise>
        </View>
        <Button title={effort ? 'Done' : 'Skip'} color={effort ? C.success : C.muted} onPress={() => rate(false)} />
        <Button title="See this run" icon="stats-chart" variant="ghost" color={C.xp} onPress={() => rate(true)} style={{ marginTop: S.sm }} />
      </View>
    </SafeAreaView>
  );
}

/** A kind word when the run was shorter than planned. */
function partialText(run: FinishedRun | undefined, planned: PlannedWorkout | undefined, completion: number) {
  if (!run || !planned || completion >= 1) return undefined;
  const did = planned.range.unit === 'km' && run.distanceKm ? `${run.distanceKm} km` : `${Math.round(run.durationMin)} min`;
  return `You ran ${did} of a planned ${formatRange(planned.range)}, so you earn ${Math.max(1, Math.round(completion * 100))}% of the XP. It’s still a full run for your week. Stopping early is often the smart call.`;
}

const XP_AT = 750;

function XpStage({ res, total, partial, onNext }: { res: RunResult; total: number; partial?: string; onNext: () => void }) {
  const { xp } = res;
  const { height } = useWindowDimensions();
  const settled = XP_AT + xpBurstLength(xp.total);
  const timeline = useTimeline(settled + 450);
  const { t } = timeline;
  useHaptic(t, 190, 'success');
  return (
    <Scene timeline={timeline} button="Continue" onNext={onNext} backdrop={<Confetti count={26} />}>
      <Medal t={t} icon="checkmark" color={C.success} size={height < 740 ? 84 : 116} />
      <Appear t={t} at={300} style={{ marginTop: S.xl, marginBottom: S.xl }}>
        <Txt v="display" center color={C.successDark}>Run complete!</Txt>
        <Txt v="body" center color={C.inkSoft} style={{ marginTop: 4 }}>You showed up. That’s the whole game.</Txt>
      </Appear>
      <XpBurst t={t} at={XP_AT} xp={xp.total} total={total} />
      <Appear t={t} at={settled - 150} style={{ marginTop: S.md, minHeight: 28, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.sm }}>
        {xp.rangeBonus > 0 && <Pill icon="locate" text={`In range +${xp.rangeBonus}`} color={C.successDark} tint={C.successTint} />}
        {xp.multiplier > 1 && <Pill icon="flame" text={`Streak bonus ×${xp.multiplier.toFixed(1)}`} color={C.brandDark} tint={C.brandTint} />}
      </Appear>
      {xp.less && !xp.capped && (
        <Appear t={t} at={settled} style={{ marginTop: S.md, width: '100%' }}>
          <Card color={C.warnTint} border="#FFE0A3" style={{ flexDirection: 'row', gap: S.sm }}>
            <Icon name={xp.less === 'hard-days' ? 'bed' : 'calendar-outline'} size={20} color={C.warn} />
            <Txt v="small" color="#92400E" style={{ flex: 1, fontFamily: F.bold }}>
              {xp.less === 'hard-days'
                ? 'Two hard days in a row, so this one earns no XP. Easy days in between are what make you fitter. Your run is saved and counts for your week.'
                : 'This run wasn’t in your plan, so it earns a little less XP. It’s saved as its own run and counts for your week.'}
            </Txt>
          </Card>
        </Appear>
      )}
      {partial && xp.less !== 'hard-days' && (
        <Appear t={t} at={settled} style={{ marginTop: S.md, width: '100%' }}>
          <Card color={C.successTint} border="#BBF0CF" style={{ flexDirection: 'row', gap: S.sm }}>
            <Icon name="leaf" size={20} color={C.successDark} />
            <Txt v="small" color={C.successDark} style={{ flex: 1, fontFamily: F.bold }}>{partial}</Txt>
          </Card>
        </Appear>
      )}
      {xp.capped && (
        <Appear t={t} at={settled} style={{ marginTop: S.md, width: '100%' }}>
          <Card color={C.shieldTint} border="#B8E6FC" style={{ flexDirection: 'row', gap: S.sm }}>
            <Icon name="information-circle" size={20} color={C.shield} />
            <Txt v="small" color="#0369A1" style={{ flex: 1, fontFamily: F.bold }}>You’re above your plan this week, so recovery counts too. Extra running doesn’t earn more XP.</Txt>
          </Card>
        </Appear>
      )}
      {!!res.laterHardDayXpRemoved && (
        <Appear t={t} at={settled} style={{ marginTop: S.md, width: '100%' }}>
          <Card color={C.warnTint} border="#FFE0A3">
            <Txt v="small" color="#92400E" style={{ fontFamily: F.bold }}>
              This run was before another hard day. We removed {res.laterHardDayXpRemoved} XP from the next day. Those runs are still saved and count for the week.
            </Txt>
          </Card>
        </Appear>
      )}
    </Scene>
  );
}

const FLAME = 196;
const STRIKE = 620;
const TICK = 1350;

/** How big the flame burns when this much of the week is done. */
const flameSize = (share: number) => (share <= 0 ? 0 : 0.4 + 0.6 * Math.min(1, share));

function WeekStage({ res, onNext }: { res: RunResult; onNext: () => void }) {
  const { weekDone: done, weekTarget: target, weekJustKept: justKept, streak } = res;
  const kept = done >= target;
  const reduced = useReducedMotion();
  const timeline = useTimeline(justKept ? 2700 : 2300);
  const { t } = timeline;
  useHaptic(t, STRIKE, 'medium');
  useHaptic(t, TICK, justKept ? 'success' : 'light');

  // A week that was just kept lights up from cold; until then each run feeds the fire.
  const before = justKept ? 0 : flameSize((done - 1) / target);
  const after = flameSize(done / target);
  const flame = useAnimatedStyle(() => {
    const p = span(t.value, STRIKE, STRIKE + 650);
    const surge = hump(span(t.value, STRIKE, STRIKE + 420)) * (justKept ? 0.16 : 0.08);
    const cheer = justKept ? hump(span(t.value, TICK, TICK + 360)) * 0.1 : 0;
    const size = p > 0 ? before + (after - before) * backOut(p, 2.4) + surge + cheer : before;
    return { opacity: size > 0.01 ? 1 : 0, transform: [{ scaleX: size * (1 - surge * 0.6) }, { scaleY: size * (1 + surge * 0.6) }] };
  });
  const cold = useAnimatedStyle(() => ({ opacity: 0.55 * (kept ? 1 - span(t.value, STRIKE, STRIKE + 300) : 1) }));
  const flash = useAnimatedStyle(() => {
    const p = span(t.value, STRIKE, STRIKE + 420);
    return { opacity: p > 0 && p < 1 ? 1 - p : 0, transform: [{ scale: 0.3 + easeOut(p) }] };
  });

  const left = target - done;
  const line = kept
    ? justKept
      ? 'Week kept. The rest is a bonus.'
      : 'This week was already kept. Bonus run!'
    : `${left} more run${left > 1 ? 's' : ''} this week to ${streak > 0 ? `keep your ${streak} week streak` : 'start your streak'}.`;

  return (
    <Scene timeline={timeline} button="Continue" onNext={onNext} bg="#FFFAF4" backdrop={justKept && !reduced ? <KeptConfetti t={t} /> : undefined}>
      <View style={{ width: FLAME, height: FLAME }}>
        <Animated.View style={cold}><Flame size={FLAME} lit={false} /></Animated.View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 34, height: 0, alignItems: 'center', justifyContent: 'center' }}>
          {justKept && <ShockRing t={t} at={STRIKE} size={FLAME * 2} color={C.flame} />}
        </View>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, transformOrigin: '50% 100%' }, flame]}>
          <LiveFlame size={FLAME} />
        </Animated.View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 34, height: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFF1C2' }, flash]} />
          <SparkBurst t={t} at={STRIKE} count={justKept ? 18 : 10} radius={justKept ? 180 : 110} colors={['#FFC800', C.flame, C.flameDeep]} size={9} />
          {[4, 3, 2, 1, 0].map((n) => <FlyingSpark key={n} n={n} t={t} />)}
        </View>
      </View>

      <Appear t={t} at={STRIKE + 250} style={{ marginTop: S.lg, alignItems: 'center' }}>
        {kept ? (
          <>
            <Roller t={t} from={justKept ? streak - 1 : streak} to={streak} />
            <Txt v="h1" center color={C.flameDeep}>week streak{justKept ? '!' : ''}</Txt>
          </>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Roller t={t} from={done - 1} to={done} />
            <Txt v="h1" color={C.flameDeep}>of {target} runs</Txt>
          </View>
        )}
      </Appear>
      <Appear t={t} at={STRIKE + 350} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: S.lg }}>
        {Array.from({ length: target }, (_, n) => <RunDot key={n} t={t} state={n < done - 1 ? 'done' : n === done - 1 ? 'new' : 'open'} />)}
      </Appear>
      <Appear t={t} at={TICK + 250} style={{ marginTop: S.lg }}>
        <Txt v="body" center color={C.inkSoft}>{line}</Txt>
      </Appear>
    </Scene>
  );
}

/** Mounted when the flame catches, so the confetti falls with it. */
function KeptConfetti({ t }: { t: Clock }) {
  const [on, setOn] = useState(false);
  useCue(t, STRIKE, setOn);
  return on ? <Confetti /> : null;
}

/** The spark that lights the flame, with a short tail behind it. */
function FlyingSpark({ n, t }: { n: number; t: Clock }) {
  const size = 18 - n * 3;
  const anim = useAnimatedStyle(() => {
    const p = span(t.value - n * 30, 60, STRIKE);
    return {
      opacity: p > 0 && p < 1 ? 1 - n * 0.18 : 0,
      transform: [{ translateX: -190 * (1 - p) }, { translateY: -Math.sin(p * Math.PI) * 150 + (1 - p) * 60 }, { scale: 0.6 + 0.4 * p }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size, backgroundColor: n === 0 ? '#FFD84A' : C.flame }, anim]} />;
}

const ROLL_H = 84;

/** The old number rolls up and away as the new one lands. */
function Roller({ t, from, to }: { t: Clock; from: number; to: number }) {
  const rolls = from !== to;
  const out = useAnimatedStyle(() => {
    const p = easeOut(span(t.value, TICK, TICK + 260));
    return { opacity: rolls ? 1 - p : 0, transform: [{ translateY: -p * ROLL_H * 0.8 }] };
  });
  const into = useAnimatedStyle(() => {
    const p = rolls ? span(t.value, TICK + 60, TICK + 520) : 1;
    return { opacity: Math.min(1, p * 3), transform: [{ translateY: (1 - backOut(p)) * ROLL_H * 0.8 }, { scale: 1 + 0.18 * hump(p) }] };
  });
  const digits = { fontSize: 76, lineHeight: ROLL_H, letterSpacing: -1 };
  return (
    <View style={{ height: ROLL_H, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute' }, out]}><Txt v="display" color={C.muted} style={digits}>{from}</Txt></Animated.View>
      <Animated.View style={into}><Txt v="display" color={C.flameDeep} style={digits}>{to}</Txt></Animated.View>
    </View>
  );
}

/** One run of the week. The run just finished pops in. */
function RunDot({ t, state }: { t: Clock; state: 'done' | 'new' | 'open' }) {
  const fill = useAnimatedStyle(() => ({ transform: [{ scale: state === 'done' ? 1 : state === 'new' ? backOut(span(t.value, TICK - 150, TICK + 250), 2.6) : 0 }] }));
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: '#F3E3D3', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.flame, alignItems: 'center', justifyContent: 'center' }, fill]}>
        <Icon name="checkmark" size={22} color="#fff" />
      </Animated.View>
    </View>
  );
}

function EffortFace({ icon, label, color, selected, onPress }: { icon: string; label: string; color: string; selected: boolean; onPress: () => void }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={() => {
        tap();
        s.set(withSequence(withTiming(0.85, { duration: 80 }), withSpring(1.1, { damping: 6 })));
        onPress();
      }}
      style={{ alignItems: 'center', gap: 6 }}>
      <Animated.View style={[{ width: 58, height: 58, borderRadius: R.block, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderBottomWidth: 4, borderColor: selected ? color : C.line, borderBottomColor: selected ? shade(color, 0.2) : C.lineDark, backgroundColor: selected ? color + '1A' : '#fff' }, anim]}>
        <Icon name={icon} size={30} color={selected ? color : C.muted} />
      </Animated.View>
      <Txt v="tiny" color={selected ? color : C.muted}>{label}</Txt>
    </Pressable>
  );
}
