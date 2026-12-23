/**
 * Recorder: gets GPS ready, records the run in a view that suits the workout,
 * and saves it. The run itself lives in state/liveRun.ts, so leaving this
 * screen or reloading never loses it.
 */
import AsyncStorage from '@/lib/storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { saveRoute } from '@/data/routes';
import { CATALOG, expandSteps, formatRange } from '@/domain/catalog';
import { DAY_LONG, prettyDate, toISO, weekday } from '@/domain/dates';
import { canStillMove, openWorkoutsOn } from '@/domain/habitEngine';
import { clashFor } from '@/domain/hardDays';
import { formatDuration } from '@/domain/raceReview';
import { amountText, layoutOf, rangeValue, type LiveRun, type RunSetup } from '@/domain/recorder';
import { fullTrack } from '@/domain/runMath';
import { HAS_SOUND, playCue, unlockCues } from '@/lib/cues';
import { gpsPermission, openGpsSettings } from '@/lib/location';
import { clearRun, elapsedMs, nextStep, pauseRun, resumeRun, signalOf, startRun, turnOffGps, turnOnGps, useLiveRun, wrapUp, type Gps } from '@/state/liveRun';
import type { PlannedWorkout } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { CloseButton, Sheet } from '@/ui/chrome';
import { TypeBadge } from '@/ui/graphics';
import { HardDayCard } from '@/ui/hardDay';
import { Button, Icon, Pill, Rise, Txt, tap } from '@/ui/kit';
import { CueBanner, DIM, FreeView, HoldToFinish, LiveNote, RaceView, RangeView, SignalPill, StepsChart, StepsView, stepColor } from '@/ui/recordViews';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S, shade } from '@/ui/theme';
import { EffortChips, WhichRun, missingAnswer, savedAnswer, type RunAnswer } from '@/ui/whichRun';

const WEB = Platform.OS === 'web';
const TIPS_KEY = 'runnx/recorder/screenTip';
const SOUND_KEY = 'runnx/recorder/sound';

function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

/** A yes/no remembered on this device. null while it loads. */
function useFlag(key: string): [boolean | null, (on: boolean) => void] {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(key).then((v) => setOn(v === '1')).catch(() => setOn(false));
  }, [key]);
  return [on, (next) => { setOn(next); AsyncStorage.setItem(key, next ? '1' : '0').catch(() => {}); }];
}

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

interface Saving {
  km?: number;
  answer?: RunAnswer;
  effort?: number;
}

export default function Record() {
  const { id, showup, free } = useLocalSearchParams<{ id?: string; showup?: string; free?: string }>();
  const { state, dispatch } = useStore();
  const { loaded, run, gps, screenStaysOn } = useLiveRun();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const { today } = useDerived();
  const [moving, setMoving] = useState(false);
  const [anyway, setAnyway] = useState(false);
  const planned = state.plan?.workouts.find((w) => w.id === id);
  const raceDate = state.goal.race?.date;

  const setup = useMemo<RunSetup | null>(() => {
    if (showup) return { workoutId: planned?.id, showUp: true, type: 'showup', title: 'Just show up', range: { min: 10, max: 10, unit: 'min' }, steps: [{ kind: 'run', label: 'Any pace you like', value: 10, unit: 'min', intensity: 1 }] };
    if (planned) return { workoutId: planned.id, type: planned.type, title: planned.title, range: planned.range, steps: expandSteps(planned.steps), isRace: planned.type === 'timetrial' && planned.date === raceDate };
    return free ? { free: true, type: 'easy', title: 'Free run', steps: [{ kind: 'run', label: 'Any pace, any length', value: 60, unit: 'min', intensity: 2 }] } : null;
  }, [planned, showup, free, raceDate]);

  // Closed between saving and clearing: the run is already in the log.
  const alreadySaved = !!run && state.runs.some((r) => r.id === run.id);
  useEffect(() => {
    if (alreadySaved && !saving) clearRun();
  }, [alreadySaved, saving]);

  const save = async ({ km: typedKm, answer, effort }: Saving = {}) => {
    if (savingRef.current) return;
    const done = wrapUp();
    if (!done) return;
    savingRef.current = true;
    setSaving(true);
    const { run: r, summary, route } = done;
    const { distanceKm, durationMin, ...details } = summary;
    const hasRoute = !!route && (await saveRoute(r.id, route));
    const own = answer && savedAnswer(answer);
    dispatch({
      type: 'finishRun',
      id: r.id,
      workoutId: own?.workoutId ?? r.workoutId,
      kind: r.free ? own?.kind : r.type,
      distanceKm: typedKm ?? distanceKm,
      durationMin,
      source: 'app',
      showUp: r.showUp,
      date: toISO(new Date(r.startedAt)),
      details: { ...details, startedAt: new Date(r.startedAt).toISOString(), hasRoute: hasRoute || undefined, isRace: r.isRace || own?.isRace, effort },
    });
    clearRun();
    router.replace('/complete');
  };
  const discard = () => {
    setSaving(true);
    clearRun();
    leave();
  };

  if (!loaded || saving || alreadySaved) return <View style={{ flex: 1, backgroundColor: C.night }} />;
  if (run?.recovered) return <Recovered run={run} onSave={save} onDiscard={discard} />;
  if (run) return <Recording run={run} gps={gps} screenStaysOn={screenStaysOn} onSave={save} onDiscard={discard} />;
  if (!setup) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.night, alignItems: 'center', justifyContent: 'center', padding: S.xl }}>
        <Txt v="h2" color="#fff" center>This run isn’t in your plan any more</Txt>
        <Button title="Start a free run" color={C.success} onPress={() => router.replace('/record?free=1')} style={{ marginTop: S.lg, alignSelf: 'stretch' }} />
        <Button title="Back" variant="ghost" color={DIM} onPress={leave} style={{ marginTop: S.sm }} />
      </SafeAreaView>
    );
  }
  if (planned && (planned.finishedRunId || planned.date !== today)) return <NotToday workout={planned} />;
  const clash = planned && !showup && !anyway ? clashFor(planned, state.runs, state.plan) : undefined;
  if (clash) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
        <View style={[frame, { padding: S.lg }]}>
          <CloseButton icon="chevron-down" color={DIM} onPress={leave} />
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <HardDayCard clash={clash} onMove={() => setMoving(true)} onKeep={() => setAnyway(true)} />
          </View>
        </View>
        <RescheduleSheet workout={moving ? clash.workout : null} onClose={() => setMoving(false)} />
      </SafeAreaView>
    );
  }
  return <GetReady setup={setup} gps={gps} />;
}

/** A workout only counts on its own day, so any other day it can be moved but not started. */
function NotToday({ workout }: { workout: PlannedWorkout }) {
  const { today } = useDerived();
  const [moving, setMoving] = useState(false);
  const done = !!workout.finishedRunId;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
      <View style={[frame, { padding: S.xl, justifyContent: 'center', gap: S.lg }]}>
        <View style={{ alignItems: 'center', gap: S.md }}>
          <TypeBadge type={workout.type} size={72} />
          <Txt v="h1" color="#fff" center>{done ? 'You’ve already done this one' : `This one is planned for ${DAY_LONG[weekday(workout.date)]} ${prettyDate(workout.date)}`}</Txt>
          <Txt v="body" color={DIM} center>
            {done ? 'Fancy another? A free run is saved on its own.' : 'You complete a workout on the day it’s planned. Move it to today, or go for a free run that’s saved on its own.'}
          </Txt>
        </View>
        {canStillMove(workout, today) && <Button title="Move it" icon="swap-horizontal" onPress={() => setMoving(true)} />}
        <Button title="Start a free run" variant="outline" onPress={() => router.replace('/record?free=1')} />
        <Button title="Back" variant="ghost" color={DIM} onPress={leave} />
      </View>
      <RescheduleSheet workout={moving ? workout : null} onClose={() => setMoving(false)} />
    </SafeAreaView>
  );
}

const frame = { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' } as const;

function GetReady({ setup, gps }: { setup: RunSetup; gps: Gps }) {
  const now = useNow(1000);
  const [count, setCount] = useState<number | null>(null);
  const [withGps, setWithGps] = useState(true);
  const [tipSeen, setTipSeen] = useFlag(TIPS_KEY);
  const [help, setHelp] = useState(false);
  const signal = signalOf(gps, now);
  const m = CATALOG[setup.type];

  // Already allowed: start looking right away, so GPS is settled by the time they run.
  useEffect(() => {
    let left = false;
    gpsPermission().then((p) => { if (p === 'granted' && !left) turnOnGps(); }).catch(() => {});
    return () => {
      left = true;
      turnOffGps();
    };
  }, []);

  useEffect(() => {
    if (count === null) return;
    const t = setTimeout(() => {
      if (count > 1) {
        tap();
        setCount(count - 1);
      } else startRun(setup, withGps);
    }, 800);
    return () => clearTimeout(t);
  }, [count, setup, withGps]);

  const go = (useGps: boolean) => {
    unlockCues();
    setWithGps(useGps);
    setCount(3);
  };
  const ready = signal === 'good' || signal === 'weak' || signal === 'searching';
  const blocked = signal === 'denied' || signal === 'unavailable';

  if (count !== null) {
    return (
      <Pressable accessibilityLabel="Start now" onPress={() => startRun(setup, withGps)} style={{ flex: 1, backgroundColor: m.color, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View key={count} entering={ZoomIn.duration(260)}>
          <Txt v="display" color="#fff" style={{ fontSize: 170, lineHeight: 190 }}>{count}</Txt>
        </Animated.View>
        <Txt v="h3" color="rgba(255,255,255,0.9)">Tap to skip the countdown</Txt>
      </Pressable>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
      <View style={frame}>
        <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <CloseButton icon="chevron-down" color={DIM} onPress={leave} />
            <Pressable accessibilityRole="button" accessibilityLabel="How GPS works" hitSlop={12} onPress={() => { tap(); setHelp(true); }}>
              <Icon name="information-circle-outline" size={26} color={DIM} />
            </Pressable>
          </View>
          <Rise style={{ alignItems: 'center', gap: S.sm }}>
            <TypeBadge type={setup.type} size={72} />
            <Txt v="h1" color="#fff" center>{setup.title}</Txt>
            <Txt v="body" color={DIM} center>{setup.range ? formatRange(setup.range) : 'Any pace, any length. Stop when you like.'}</Txt>
          </Rise>
          {setup.steps.length > 1 && <Steps setup={setup} />}
          <GpsCard signal={signal} acc={gps.acc} />
          {WEB && tipSeen === false && (
            <Rise style={{ backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.lg, gap: S.sm }}>
              <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
                <Icon name="phone-portrait" size={24} color="#FFD66B" />
                <Txt v="h3" color="#fff" style={{ flex: 1 }}>Keep RunnX open while you run</Txt>
              </View>
              <Txt v="small" color={DIM}>This version lives in your browser, and phones stop browsers when the screen locks or you switch apps. RunnX tries to keep the screen on. If it does go dark, your time is safe but the route gets a gap.</Txt>
              <Button title="Got it" size="md" color={C.xp} onPress={() => setTipSeen(true)} style={{ alignSelf: 'flex-start' }} />
            </Rise>
          )}
        </ScrollView>
        <View style={{ padding: S.lg, gap: S.xs }}>
          {ready ? (
            <Button title={signal === 'good' ? 'Start' : 'Start without waiting'} icon="play" color={signal === 'good' ? C.success : C.xp} onPress={() => go(true)} />
          ) : (
            <Button title={blocked ? 'Try GPS again' : 'Turn on GPS'} icon="locate" color={C.success} onPress={() => { unlockCues(); turnOnGps(); }} />
          )}
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', flexWrap: 'wrap' }}>
            <Button title="Time only" icon="time" variant="ghost" color={DIM} onPress={() => go(false)} />
            <Button title="Log by hand" icon="create" variant="ghost" color={DIM} onPress={() => router.replace(setup.workoutId ? `/log?workoutId=${setup.workoutId}` : '/log')} />
          </View>
        </View>
      </View>
      <GpsHelp visible={help} onClose={() => setHelp(false)} />
    </SafeAreaView>
  );
}

function Steps({ setup }: { setup: RunSetup }) {
  const rows: { key: number; label: string; amount: string; times: number; color: string }[] = [];
  setup.steps.forEach((s, i) => {
    const amount = amountText(s);
    const seen = rows.find((r) => r.label === s.label && r.amount === amount);
    if (seen) seen.times++;
    else rows.push({ key: i, label: s.label, amount, times: 1, color: stepColor(s.kind, setup.type) });
  });
  return (
    <View style={{ backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.lg, gap: S.sm }}>
      <StepsChart run={{ ...setup, id: '', steps: setup.steps } as LiveRun} />
      {rows.map((r) => (
        <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: r.color }} />
          <Txt v="small" color="#fff" style={{ flex: 1 }}>{r.label}</Txt>
          <Txt v="small" color={DIM} style={{ fontFamily: F.bold }}>{r.times > 1 ? `${r.times} × ` : ''}{r.amount}</Txt>
        </View>
      ))}
    </View>
  );
}

function GpsCard({ signal, acc }: { signal: ReturnType<typeof signalOf>; acc?: number }) {
  const denied = WEB
    ? 'Location is blocked for RunnX. On iPhone: Settings, Privacy & Security, Location Services, then Safari Websites. On Android: the lock icon by the address, or the app’s site settings. Then try again.'
    : 'Location is blocked for RunnX. Turn it on in your phone’s settings, then come back.';
  const [icon, title, text, color] = {
    off: ['navigate-circle', 'Measure this run with GPS?', 'RunnX uses your location to work out distance and pace. Your route stays on this phone.', '#7DD3FC'],
    denied: ['close-circle', 'GPS isn’t allowed', denied, '#FCA5A5'],
    unavailable: ['close-circle', 'No GPS on this device', 'You can still run on time, or add the distance yourself afterwards.', '#FCA5A5'],
    searching: ['search', 'Looking for GPS', 'Open sky helps. Give it a few seconds, or start now and distance begins when GPS does.', '#FFD66B'],
    weak: ['cellular-outline', 'Weak signal', `${acc === undefined ? 'Your device hasn’t reported how precise its location is.' : `Your position is only known to about ${Math.round(acc)} m.`} Open sky helps. On iPhone, check that Precise Location is on.`, '#FFD66B'],
    good: ['checkmark-circle', 'GPS is ready', `Accurate to about ${Math.max(1, Math.round(acc ?? 0))} m. Off you go!`, '#86EFAC'],
  }[signal];
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: S.md, backgroundColor: C.nightSoft, borderRadius: R.lg, padding: S.lg }}>
      <Icon name={icon} size={28} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="h3" color="#fff">{title}</Txt>
        <Txt v="small" color={DIM}>{text}</Txt>
        {signal === 'denied' && openGpsSettings && <Button title="Open settings" size="md" color={C.xp} onPress={openGpsSettings} style={{ alignSelf: 'flex-start', marginTop: S.sm }} />}
      </View>
    </View>
  );
}

function GpsHelp({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  if (!visible) return null;
  return (
    <Sheet visible onClose={onClose} title="How RunnX measures your run">
      <View style={{ gap: S.lg }}>
        {[
          ['locate', 'What', 'Your phone reports where you are about once a second. RunnX smooths out the wobble, ignores impossible jumps and adds up the rest.'],
          ['help-circle', 'Why it can be off', 'Tall buildings, trees and tight corners bend GPS. A few percent either way is normal, on watches too. Climb only shows when your phone measures height precisely.'],
          ['footsteps', 'How to help it', 'Wait for “GPS is ready” before you start, and carry your phone on your arm or in a top pocket.'],
        ].map(([icon, title, text]) => (
          <View key={title} style={{ flexDirection: 'row', gap: S.md }}>
            <Icon name={icon} size={24} color={C.xp} />
            <View style={{ flex: 1 }}>
              <Txt v="h3">{title}</Txt>
              <Txt v="small" color={C.inkSoft}>{text}</Txt>
            </View>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const SHORT_MS = 2 * 60000;

function Recording({ run, gps, screenStaysOn, onSave, onDiscard }: { run: LiveRun; gps: Gps; screenStaysOn: boolean; onSave: (saving?: Saving) => void; onDiscard: () => void }) {
  const now = useNow(500);
  const { canBuild } = useDerived();
  const [ending, setEnding] = useState(false);
  const [muted, setMuted] = useFlag(SOUND_KEY);
  const signal = run.gps ? signalOf(gps, now) : 'off';
  const track = fullTrack(run.tracker, now);
  const stepIndex = run.marks.length - 1;
  const step = run.steps[stepIndex];
  const layout = layoutOf(run, stepIndex);
  const paused = run.tracker.runningSince === undefined;
  const hasNext = run.steps.length > 1 && stepIndex < run.steps.length - 1;
  const Body = { free: FreeView, range: RangeView, steps: StepsView, race: RaceView }[layout];

  const cue = run.cue;
  const [firstCue] = useState(cue?.n ?? 0);
  const freshCue = cue && cue.n > firstCue ? cue : null;
  const cueN = freshCue?.n;
  const cueKind = freshCue?.kind;
  useEffect(() => {
    if (cueN) playCue(cueKind === 'step' ? 'step' : 'done', !muted);
    // Muting shouldn't replay the last cue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cueN, cueKind]);

  // Too short, nothing measured, or a free run RunnX knows nothing about: ask before saving.
  const needsAsking = (run.free && canBuild) || elapsedMs(run, now) < SHORT_MS || run.tracker.dist < 50;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
      <View style={frame}>
        {freshCue && <CueBanner key={freshCue.n} cue={freshCue} color={freshCue.kind === 'step' ? stepColor(step.kind, run.type) : C.success} />}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: S.lg, paddingTop: S.lg, gap: S.sm }}>
          <SignalPill signal={signal} />
          <Txt v="h3" color="#fff" center numberOfLines={1} style={{ flex: 1 }}>{run.title}</Txt>
          {HAS_SOUND && run.steps.length > 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Turn step sounds on' : 'Turn step sounds off'} hitSlop={12} onPress={() => { unlockCues(); setMuted(!muted); }} style={{ width: 40, alignItems: 'flex-end' }}>
              <Icon name={muted ? 'volume-mute' : 'volume-high'} size={24} color={DIM} />
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: S.lg, gap: S.lg }} showsVerticalScrollIndicator={false}>
          <Body run={run} track={track} now={now} />
          <LiveNote run={run} signal={signal} now={now} />
          {!screenStaysOn && !paused && (
            <Txt v="tiny" color={DIM} center>Your phone won’t let RunnX keep the screen on. Set auto-lock to Never for this run.</Txt>
          )}
        </ScrollView>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', padding: S.lg, paddingTop: S.sm }}>
          {hasNext ? (
            <Pressable accessibilityRole="button" onPress={() => { tap(); nextStep(); }} style={{ alignItems: 'center', gap: 6, width: 92 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: C.nightSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="play-skip-forward" size={26} color="#fff" />
              </View>
              <Txt v="tiny" color={DIM}>Next step</Txt>
            </Pressable>
          ) : (
            <View style={{ width: 92 }} />
          )}
          <BigToggle paused={paused} />
          <HoldToFinish color={run.goalReached ? C.success : undefined} onHold={() => (needsAsking ? setEnding(true) : onSave())} onTap={() => setEnding(true)} />
        </View>
      </View>
      {ending && <FinishSheet run={run} now={now} onClose={() => setEnding(false)} onSave={onSave} onDiscard={onDiscard} />}
    </SafeAreaView>
  );
}

function BigToggle({ paused }: { paused: boolean }) {
  const color = paused ? C.success : C.brand;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={paused ? 'Resume' : 'Pause'}
      onPress={() => { tap('medium'); unlockCues(); (paused ? resumeRun : pauseRun)(); }}
      style={{ alignItems: 'center', gap: 6 }}>
      <View style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: shade(color, 0.2), paddingBottom: 6 }}>
        <View style={{ flex: 1, borderRadius: 46, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={paused ? 'play' : 'pause'} size={42} color="#fff" />
        </View>
      </View>
      <Txt v="tiny" color={paused ? '#86EFAC' : DIM}>{paused ? 'Paused. Tap to go on' : 'Pause'}</Txt>
    </Pressable>
  );
}

const parseKm = (text: string) => {
  const km = Math.round(parseFloat(text.replace(',', '.')) * 100) / 100;
  return km > 0 && km <= 200 ? km : undefined;
};

function FinishSheet({ run, now, onClose, onSave, onDiscard }: { run: LiveRun; now: number; onClose: () => void; onSave: (saving?: Saving) => void; onDiscard: () => void }) {
  const { state } = useStore();
  const { canBuild } = useDerived();
  const { height } = useWindowDimensions();
  const open = run.free ? openWorkoutsOn(state.plan, toISO(new Date(run.startedAt))) : [];
  const ask = !!run.free && (canBuild || open.length > 0);
  const [answer, setAnswer] = useState<RunAnswer | undefined>(open.length ? undefined : {});
  const [effort, setEffort] = useState<number>();
  const missing = ask ? missingAnswer(answer, canBuild, effort) : null;
  const [sure, setSure] = useState(false);
  const [text, setText] = useState('');
  const ms = elapsedMs(run, now);
  const noDistance = run.tracker.dist < 50;
  const short = ms < SHORT_MS;
  const value = rangeValue(run, now);
  const early = run.range && !run.showUp && !short && value > 0 && value < run.range.min * 0.95;
  return (
    <Sheet visible onClose={onClose} title={short ? 'That was a quick one' : 'Finish this run?'}>
      <View style={{ gap: S.md }}>
        <Txt v="body" color={C.inkSoft}>
          {formatDuration(ms / 1000)}{noDistance ? '' : ` · ${(run.tracker.dist / 1000).toFixed(2)} km`}
          {short ? '. Started by accident? You can throw it away.' : early ? `. The plan was ${formatRange(run.range!)}. Stopping early is fine, and what you did counts.` : '. Nice work.'}
        </Txt>
        {noDistance && !short && (
          <View style={{ gap: S.xs }}>
            <Txt v="h3">How far was it?</Txt>
            <TextInput accessibilityLabel="Distance in km" value={text} onChangeText={setText} keyboardType="decimal-pad" placeholder="km, if you know" placeholderTextColor={C.muted} style={{ fontFamily: F.bold, fontSize: 18, color: C.ink, borderWidth: 2, borderColor: C.line, borderRadius: R.md, padding: S.md }} />
          </View>
        )}
        {ask && (
          <ScrollView style={{ maxHeight: Math.max(150, height - (noDistance && !short ? 560 : 460)) }} contentContainerStyle={{ gap: S.lg }}>
            <WhichRun open={open} answer={answer} onChange={setAnswer} askKind={canBuild} />
            {answer?.kind === 'unsure' && <EffortChips value={effort} onChange={setEffort} />}
          </ScrollView>
        )}
        <Button title={missing ?? 'Save run'} icon={missing ? undefined : 'checkmark'} disabled={!!missing} color={C.success} onPress={() => onSave({ km: noDistance ? parseKm(text) : undefined, answer: ask ? answer : undefined, effort })} />
        <Button title="Keep going" variant="outline" color={C.xp} onPress={onClose} />
        <Button title={sure ? 'Tap again to throw it away' : 'Discard run'} icon="trash" variant="ghost" color={C.danger} onPress={() => (sure ? onDiscard() : setSure(true))} />
      </View>
    </Sheet>
  );
}

function Recovered({ run, onSave, onDiscard }: { run: LiveRun; onSave: (saving?: Saving) => void; onDiscard: () => void }) {
  const [sure, setSure] = useState(false);
  const [ending, setEnding] = useState(false);
  const { canBuild } = useDerived();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.night }}>
      <View style={[frame, { padding: S.xl, justifyContent: 'center', gap: S.lg }]}>
        <View style={{ alignItems: 'center', gap: S.md }}>
          <Icon name="shield-checkmark" size={64} color={C.success} />
          <Txt v="h1" color="#fff" center>Your run is safe</Txt>
          <Txt v="body" color={DIM} center>
            RunnX was closed during “{run.title}”. We kept everything up to {new Date(run.savedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.
          </Txt>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Pill icon="time" text={formatDuration(elapsedMs(run, run.savedAt) / 1000)} color="#fff" tint={C.nightSoft} />
            <Pill icon="footsteps" text={`${(run.tracker.dist / 1000).toFixed(2)} km`} color="#fff" tint={C.nightSoft} />
          </View>
        </View>
        <Button title="Save it as it is" icon="checkmark" color={C.success} onPress={() => (run.free && canBuild ? setEnding(true) : onSave())} />
        <Button title="Carry on running" icon="play" color={C.xp} onPress={() => { unlockCues(); resumeRun(); }} />
        <Button title={sure ? 'Tap again to throw it away' : 'Discard run'} variant="ghost" color="#FCA5A5" onPress={() => (sure ? onDiscard() : setSure(true))} />
      </View>
      {ending && <FinishSheet run={run} now={run.savedAt} onClose={() => setEnding(false)} onSave={onSave} onDiscard={onDiscard} />}
    </SafeAreaView>
  );
}
