/**
 * Recorder: in-app run recording that guides the runner through a structured
 * workout step by step.
 *
 * Skeleton note: GPS is simulated here so the flow can be tried anywhere.
 * The real recorder swaps `useSimulatedGps` for expo-location (foreground +
 * background updates) and saves the run to Apple Health / Health Connect.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CATALOG, expandSteps, stepSeconds } from '@/domain/catalog';
import type { PlannedWorkout, WorkoutStep } from '@/domain/types';
import { useStore } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { Ring, WorkoutChart } from '@/ui/graphics';
import { Button, Icon, Pill, Txt, tap } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';

const PACE_BY_INTENSITY = [0, 600, 375, 330, 285, 260]; // sec per km

function fmt(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function fmtPace(secPerKm: number) {
  if (!secPerKm || !Number.isFinite(secPerKm)) return '–:––';
  return `${Math.floor(secPerKm / 60)}:${String(Math.round(secPerKm % 60)).padStart(2, '0')}`;
}

export default function Record() {
  const { id, showup, free } = useLocalSearchParams<{ id?: string; showup?: string; free?: string }>();
  const { state, dispatch } = useStore();
  const planned = state.plan?.workouts.find((w) => w.id === id);
  const workout: PlannedWorkout | undefined = useMemo(() => {
    // A free run: any length, finish whenever you like. This is how absolute beginners run.
    if (free) return { id: 'free', weekIndex: 0, date: '', type: 'easy', title: 'Free run', purpose: '', range: { min: 10, max: 60, unit: 'min' }, steps: [{ kind: 'run', label: 'Any pace, any length', value: 60, unit: 'min', intensity: 2 }], syncStatus: 'local' };
    if (!planned) return undefined;
    if (showup) return { ...planned, type: 'showup', title: 'Just show up', range: { min: 10, max: 10, unit: 'min' }, steps: [{ kind: 'run', label: 'Any pace you like', value: 10, unit: 'min', intensity: 1 }] };
    return planned;
  }, [planned, showup, free]);

  const steps = useMemo<WorkoutStep[]>(() => (workout ? expandSteps(workout.steps) : []), [workout]);
  const [running, setRunning] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [dist, setDist] = useState(0);
  const lens = useMemo(() => steps.map((s) => stepSeconds(s, PACE_BY_INTENSITY[s.intensity])), [steps]);
  // Where we are: the step and the seconds into it. Advanced by the GPS tick.
  const [pos, setPos] = useState({ idx: 0, el: 0 });
  const stepIdx = pos.idx;
  const stepElapsed = pos.el;
  const last = useRef(0);

  const step = steps[Math.min(stepIdx, steps.length - 1)];
  const stepLen = step ? stepSeconds(step, PACE_BY_INTENSITY[step.intensity]) : 1;
  const pace = step ? PACE_BY_INTENSITY[step.intensity] : 360;

  // Simulated GPS tick.
  useEffect(() => {
    last.current = Date.now();
    if (!running) return;
    const t = setInterval(() => {
      const now = Date.now();
      const dt = ((now - last.current) / 1000) * speed;
      last.current = now;
      setElapsed((e) => e + dt);
      setDist((x) => x + dt / pace);
      setPos((p) => {
        const el = p.el + dt;
        return el >= lens[p.idx] && p.idx < lens.length - 1 ? { idx: p.idx + 1, el: 0 } : { idx: p.idx, el };
      });
    }, 250);
    return () => clearInterval(t);
  }, [running, speed, pace, lens]);

  // Advance through steps.
  useEffect(() => {
    if (stepIdx > 0) tap('success');
  }, [stepIdx]);

  const allDone = stepIdx >= steps.length - 1 && stepElapsed >= stepLen;

  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = running ? withRepeat(withSequence(withTiming(1.12, { duration: 800 }), withTiming(1, { duration: 800 })), -1) : withTiming(1);
  }, [running, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }], opacity: 2 - pulse.value }));

  if (!workout || !step) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="h2" color="#fff">No workout to record</Txt>
        <Button title="Back" onPress={() => router.back()} style={{ marginTop: S.lg }} />
      </SafeAreaView>
    );
  }

  const m = CATALOG[workout.type];
  const accent = step.intensity >= 3 ? m.color : step.kind === 'walk' || step.kind === 'recover' ? '#94A3B8' : C.success;

  const finish = () => {
    dispatch({
      type: 'finishRun',
      workoutId: planned?.id,
      distanceKm: Math.round(dist * 100) / 100,
      durationMin: Math.max(1, Math.round(elapsed / 60)),
      source: 'app',
      showUp: !!showup,
    });
    router.replace('/complete');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <CloseButton icon="chevron-down" color="#A5A3C8" onPress={() => router.back()} />
          <Txt v="h3" color="#fff">{workout.title}</Txt>
          <Pressable onPress={() => { tap(); setSpeed((s) => (s === 1 ? 30 : 1)); }}>
            <Pill icon="flash" text={speed === 1 ? 'GPS (demo)' : 'Demo ×30'} color={speed === 1 ? '#A5A3C8' : '#FFD66B'} tint={C.nightSoft} />
          </Pressable>
        </View>

        <View style={{ marginTop: S.xl, backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.md }}>
          <WorkoutChart workout={workout} activeIndex={stepIdx} height={44} dark />
          <Txt v="tiny" color="#A5A3C8" style={{ marginTop: S.sm }}>
            STEP {stepIdx + 1} OF {steps.length}
          </Txt>
        </View>

        <View style={{ alignItems: 'center', marginTop: S.xl }}>
          <View style={{ alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={[{ position: 'absolute', width: 236, height: 236, borderRadius: 118, borderWidth: 3, borderColor: accent }, pulseStyle]} />
            <Ring size={220} stroke={16} value={stepElapsed / stepLen} color={accent} track={C.nightSoft}>
              <Txt v="label" color={accent}>{step.kind === 'warmup' ? 'Warm-up' : step.kind === 'cooldown' ? 'Cool-down' : step.kind === 'recover' ? 'Recover' : step.kind === 'walk' ? 'Walk' : 'Run'}</Txt>
              <Txt v="display" color="#fff" style={{ fontSize: 48, lineHeight: 54 }}>{fmt(stepLen - stepElapsed)}</Txt>
              <Txt v="small" color="#C9C7E6" center style={{ maxWidth: 160 }}>{step.label}</Txt>
            </Ring>
          </View>
        </View>

        <View style={{ flexDirection: 'row', marginTop: S.xl }}>
          <Big label="TIME" value={fmt(elapsed)} />
          <Big label="KM" value={dist.toFixed(2)} />
          <Big label="PACE /KM" value={fmtPace(pace)} />
        </View>

        {steps[stepIdx + 1] && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: S.lg, alignSelf: 'center' }}>
            <Icon name="arrow-forward" size={16} color="#A5A3C8" />
            <Txt v="small" color="#A5A3C8">Next: {steps[stepIdx + 1].label}</Txt>
          </View>
        )}

        <View style={{ flex: 1 }} />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' }}>
          <RoundButton icon="play-skip-forward" label="Skip step" onPress={() => setPos((p) => ({ idx: Math.min(steps.length - 1, p.idx + 1), el: 0 }))} />
          <Pressable
            onPress={() => { tap('medium'); setRunning((r) => !r); }}
            style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: shade(running ? C.brand : C.success, 0.2), paddingBottom: 6 }}>
            <View style={{ flex: 1, borderRadius: 46, backgroundColor: running ? C.brand : C.success, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={running ? 'pause' : 'play'} size={42} color="#fff" />
            </View>
          </Pressable>
          <RoundButton icon="stop" label="Finish" onPress={finish} color={allDone ? C.success : undefined} />
        </View>
        {allDone && (
          <View style={{ marginTop: S.lg }}>
            <Button title="Workout complete, finish" color={C.success} onPress={finish} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function Big({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Txt v="h1" color="#fff" style={{ fontFamily: F.black }}>{value}</Txt>
      <Txt v="tiny" color="#A5A3C8">{label}</Txt>
    </View>
  );
}

function RoundButton({ icon, label, onPress, color }: { icon: string; label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={{ alignItems: 'center', gap: 6 }}>
      <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: color ?? C.nightSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={26} color="#fff" />
      </View>
      <Txt v="tiny" color="#A5A3C8">{label}</Txt>
    </Pressable>
  );
}
