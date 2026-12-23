/**
 * Today: today's run, this week's streak, quests and the weekly check-in.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View, type ScrollViewInstance } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { CATALOG, formatRange } from '@/domain/catalog';
import { DAY_LETTER, DAY_LONG, addDays, prettyDate, weekday } from '@/domain/dates';
import { isFinished } from '@/domain/quests';
import { tipsFor } from '@/domain/tips';
import type { FinishedRun, PlannedWorkout } from '@/domain/types';
import { useQuestSkips } from '@/state/questSkips';
import { useDerived, useStore } from '@/state/store';
import { ProtectorCelebration } from '@/ui/celebrations';
import { ChallengeCard } from '@/ui/challengeCard';
import { Screen, Sheet, StatusBar } from '@/ui/chrome';
import { Flame, TypeBadge, WorkoutChart } from '@/ui/graphics';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { LiveRunBanner } from '@/ui/liveRunBanner';
import { QuestCard, useCollect, useInstallQuest, useQuestCatchUp, useQuests } from '@/ui/quests';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S } from '@/ui/theme';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Today() {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const [moving, setMoving] = useState<PlannedWorkout | null>(null);
  const [checkIn, setCheckIn] = useState(false);
  const { collect, celebration } = useCollect();
  const { ids: skipped } = useQuestSkips();
  useInstallQuest();
  useQuestCatchUp();
  const { tip } = useLocalSearchParams<{ tip?: string }>();
  const scroll = useRef<ScrollViewInstance>(null);
  const tipY = useRef(0);
  // The coach tip quest lands here: bring the tip into view.
  useEffect(() => {
    if (!tip) return;
    const t = setTimeout(() => {
      scroll.current?.scrollTo({ y: Math.max(0, tipY.current - 160), animated: true });
      router.setParams({ tip: undefined });
    }, 450);
    return () => clearTimeout(t);
  }, [tip]);
  const plan = state.plan;
  if (!plan) return null;

  const todayRun = d.todayWorkouts.find((w) => !w.finishedRunId);
  const ranToday = state.runs.filter((r) => r.date === d.today).at(-1);
  const wd = weekday(d.today);
  const thisWeek = plan.workouts.filter((w) => d.current && w.weekIndex === d.current.week.index);
  const stillToRun = thisWeek.filter((w) => !w.finishedRunId && w.date >= d.today);
  const showCheckIn = wd >= 5 && stillToRun.length > 0;
  const showChallenge = !!state.goal.race || (state.runs.length > 0 && !skipped.includes('challenge'));
  const nothingPlanned = d.canBuild && thisWeek.every((w) => w.type === 'timetrial');
  const showPlanCard = nothingPlanned && !todayRun && !ranToday;

  return (
    <View style={{ flex: 1 }}>
      <Screen scrollRef={scroll}>
        <StatusBar />
        <Rise>
          <Txt v="h1">{greeting()}, {state.runner.name}</Txt>
          <Txt v="body" color={C.inkSoft}>
            {DAY_LONG[wd]}, {prettyDate(d.today)}
          </Txt>
        </Rise>

        <LiveRunBanner />

        {state.runner.injuryPaused && (
          <Rise delay={60} style={{ marginTop: S.lg }}>
            <Card color={C.shieldTint} border={C.shieldLine} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
              <Icon name="bandage" size={26} color={C.shield} />
              <Txt v="small" color={C.shieldDark} style={{ flex: 1, fontFamily: F.bold }}>Injury pause is on. Your streak is frozen, so rest without worrying.</Txt>
            </Card>
          </Rise>
        )}

        <Rise delay={80} style={{ marginTop: S.lg }}>
          <WeekCard workouts={thisWeek} />
        </Rise>

        <Rise delay={160} style={{ marginTop: S.lg }}>
          {todayRun ? (
            <TodayRun workout={todayRun} onMove={() => setMoving(todayRun)} />
          ) : !d.canBuild ? (
            <FreeRunCard />
          ) : ranToday ? (
            <DoneCard run={ranToday} workout={thisWeek.find((w) => w.finishedRunId === ranToday.id)} />
          ) : showPlanCard ? (
            <OpenWeekCard first={state.runs.length === 0} />
          ) : (
            <RestCard next={d.nextWorkout} />
          )}
          <Button variant="ghost" title={ranToday ? 'Log another run' : 'Already ran? Log it'} icon="create-outline" color={C.inkSoft} onPress={() => router.push('/log')} style={{ marginTop: S.xs }} />
        </Rise>

        <View onLayout={(e) => { tipY.current = e.nativeEvent.layout.y; }}>
          <Rise delay={200} style={{ marginTop: S.sm }}>
            <CoachTip kind={todayRun?.type ?? (d.canBuild && !ranToday ? 'rest' : 'easy')} />
          </Rise>
        </View>

        {showCheckIn && (
          <Rise delay={220} style={{ marginTop: S.lg }}>
            <Card onPress={() => setCheckIn(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <View style={{ width: 44, height: 44, borderRadius: R.md, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="chatbubbles" size={22} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Txt v="h3" >Weekly check-in</Txt>
                <Txt v="small" color={C.inkSoft}>Anything in the way this week?</Txt>
              </View>
              <Icon name="chevron-forward" size={20} color={C.muted} />
            </Card>
          </Rise>
        )}

        {showChallenge && (
          <Rise delay={260} style={{ marginTop: S.lg }}>
            <ChallengeCard />
          </Rise>
        )}

        <Quests hide={!state.goal.race && showChallenge ? 'challenge' : undefined} onCollect={collect} />

        <RescheduleSheet workout={moving} onClose={() => setMoving(null)} />
        <CheckInSheet visible={checkIn} workouts={stillToRun} onClose={() => setCheckIn(false)} onMove={(w) => { setCheckIn(false); setTimeout(() => setMoving(w), 250); }} />
      </Screen>
      {d.protectorUsed ? (
        <ProtectorCelebration streak={d.streak} protectorsLeft={d.protectors} onDone={() => dispatch({ type: 'seeProtector', week: d.protectorUsed! })} />
      ) : (
        celebration
      )}
    </View>
  );
}

/** A tip that fits today. Tapping it swaps in another one. */
function CoachTip({ kind }: { kind: PlannedWorkout['type'] | 'rest' }) {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const [n, setN] = useState(0);
  const show = useSharedValue(1);
  const spin = useSharedValue(0);
  const tips = tipsFor(kind, d.today, { builds: d.canBuild, race: !!state.goal.race, isNew: state.runs.length === 0 });
  const tip = tips[n % tips.length];
  const text = useAnimatedStyle(() => ({ opacity: show.value, transform: [{ translateY: (1 - show.value) * 14 }] }));
  const icon = useAnimatedStyle(() => ({ transform: [{ scale: 0.7 + show.value * 0.3 }] }));
  const arrow = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));
  const another = () => {
    tap();
    setN(n + 1);
    show.set(withSequence(withTiming(0, { duration: 0 }), withSpring(1, { damping: 14, stiffness: 170 })));
    spin.set(withTiming((n + 1) * 360, { duration: 450 }));
    if (state.quests.some((q) => q.id === 'tip' && q.progress < q.goal)) dispatch({ type: 'completeQuest', id: 'tip' });
  };
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Another coach tip" onPress={another}>
      <View style={{ flexDirection: 'row', gap: S.md, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: S.md, alignItems: 'center', minHeight: 92 }}>
        <Animated.View style={[{ width: 36, height: 36, borderRadius: R.sm, backgroundColor: C.successTint, alignItems: 'center', justifyContent: 'center' }, icon]}>
          <Icon name={tip.icon} size={18} color={C.successDark} />
        </Animated.View>
        <View style={{ flex: 1 }}>
          <Txt v="tiny" color={C.muted}>Coach tip</Txt>
          <Animated.View style={text}>
            <Txt v="small">{tip.text}</Txt>
          </Animated.View>
        </View>
        <Animated.View style={arrow}>
          <Icon name="refresh" size={20} color={C.muted} />
        </Animated.View>
      </View>
    </Pressable>
  );
}

const QUESTS_SHOWN = 3;

/** A few quests at a time: ones to collect first, then what suits the runner now. */
function Quests({ hide, onCollect }: { hide?: string; onCollect: (id: string) => void }) {
  const { ready, suggested, visible } = useQuests();
  if (!ready) return null;
  const open = suggested.filter((q) => q.id !== hide || isFinished(q));
  const collectable = open.filter(isFinished);
  const next = open.filter((q) => !isFinished(q));
  // Always leaves room for something new to try.
  const queue = [...collectable.slice(0, next.length ? QUESTS_SHOWN - 1 : QUESTS_SHOWN), ...next].slice(0, QUESTS_SHOWN);
  const claimed = visible.filter((q) => q.claimed).length;
  return (
    <>
      <SectionTitle right={claimed > 0 ? <Pill icon="checkmark-circle" text={`${claimed} done`} color={C.successDark} tint={C.successTint} /> : undefined}>Quests</SectionTitle>
      <View style={{ gap: S.sm }}>
        {queue.length === 0 && <Txt v="body" color={C.inkSoft}>All done. You know your way around now!</Txt>}
        {queue.map((q, i) => (
          <Rise key={q.id} delay={260 + i * 70}>
            <QuestCard quest={q} onCollect={() => onCollect(q.id)} />
          </Rise>
        ))}
        <Button variant="ghost" title="See all quests" icon="list" onPress={() => router.push('/quest')} />
      </View>
    </>
  );
}

/** This week's streak: a dot per day, filled when done. */
function WeekCard({ workouts }: { workouts: PlannedWorkout[] }) {
  const { state } = useStore();
  const d = useDerived();
  const target = d.current?.week.targetRuns ?? 3;
  const done = d.current?.done ?? 0;
  const monday = d.current?.week.startDate ?? d.today;
  const left = Math.max(0, target - done);
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <Txt v="label" color={C.muted}>This week</Txt>
          <Txt v="h2">
            {done} of {target} runs
          </Txt>
        </View>
        {d.streak > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.brandTint, paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.pill }}>
            <Flame size={22} />
            <Txt v="h3" color={C.flameDeep} style={{ fontSize: 15 }}>{d.streak} week streak</Txt>
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="How weekly streaks work" hitSlop={10} onPress={() => { tap(); router.push('/quest/streaks'); }}>
            <Icon name="information-circle-outline" color={C.inkSoft} size={23} />
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: S.lg }}>
        {DAY_LETTER.map((l, i) => {
          const date = addDays(monday, i);
          const w = workouts.find((x) => x.date === date);
          return <DayDot key={i} letter={l} workout={w} ran={state.runs.some((r) => r.date === date)} isToday={date === d.today} rest={workouts.length > 0} delay={i * 60} />;
        })}
      </View>
      <Txt v="small" color={C.inkSoft} style={{ marginTop: S.md }}>
        {weekLine(done, left, d.streak, !!d.current?.week.isRecovery)}
      </Txt>
    </Card>
  );
}

function weekLine(done: number, left: number, streak: number, recovery: boolean) {
  if (left === 0) return 'Week kept! Everything else this week is a bonus.';
  const runs = `${left} ${done ? 'more ' : ''}run${left > 1 ? 's' : ''}`;
  if (recovery) return `A lighter week. ${runs} and it’s kept.`;
  return streak > 0 ? `${runs} to keep your streak going.` : `${runs} to start your streak, any days.`;
}

function DayDot({ letter, workout, ran, isToday, rest, delay }: { letter: string; workout?: PlannedWorkout; ran: boolean; isToday: boolean; rest: boolean; delay: number }) {
  const s = useSharedValue(0.4);
  useEffect(() => {
    s.value = withDelay(delay, withSpring(1, { damping: 9, stiffness: 180 }));
  }, [delay, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const done = !!workout?.finishedRunId || ran;
  const color = workout ? CATALOG[workout.type].color : C.line;
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <Txt v="tiny" color={isToday ? C.brand : C.muted}>{letter}</Txt>
      <Animated.View
        style={[
          {
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: done ? C.flame : workout ? '#fff' : C.bg,
            borderWidth: workout && !done ? 2 : 0,
            borderColor: color,
          },
          isToday && !done && { borderWidth: 2, borderColor: C.brand, backgroundColor: C.brandTint },
          anim,
        ]}>
        {done ? <Icon name="checkmark" size={20} color="#fff" /> : workout ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /> : rest && <Icon name="moon" size={13} color={C.lineDark} />}
      </Animated.View>
    </View>
  );
}

function TodayRun({ workout, onMove }: { workout: PlannedWorkout; onMove: () => void }) {
  return (
    <View style={{ borderRadius: R.xl, backgroundColor: C.night, padding: S.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <TypeBadge type={workout.type} size={26} />
        <Txt v="label" color={C.nightText}>Today’s run</Txt>
      </View>
      <Txt v="display" color="#fff" style={{ marginTop: S.md }} onPress={() => router.push(`/workout/${workout.id}`)}>
        {workout.title}
      </Txt>
      <Txt v="h3" color="#fff" style={{ marginTop: 4 }}>{formatRange(workout.range)}</Txt>
      <Txt v="body" color={C.nightText} style={{ marginTop: S.sm }}>{workout.purpose}</Txt>
      <View style={{ marginTop: S.lg, marginBottom: S.lg, backgroundColor: C.nightSoft, borderRadius: R.md, padding: S.md }}>
        <WorkoutChart workout={{ ...workout }} height={46} dark />
      </View>
      <Button title="Start run" icon="play" onPress={() => router.push(`/record?id=${workout.id}`)} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: S.sm }}>
        <Button variant="ghost" title="Just show up · 10 min" icon="walk" color="#fff" onPress={() => router.push(`/record?id=${workout.id}&showup=1`)} />
        <Button variant="ghost" title="Move" icon="swap-horizontal" color="#fff" onPress={onMove} />
      </View>
    </View>
  );
}

function DoneCard({ run, workout }: { run: FinishedRun; workout?: PlannedWorkout }) {
  return (
    <Card onPress={() => router.push(`/run/${run.id}`)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.success, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="checkmark" size={32} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="label" color={C.successDark}>Done today</Txt>
          <Txt v="h2">{workout?.title ?? 'Nice run!'}</Txt>
          <Txt v="small" color={C.inkSoft}>{runLine(run)}</Txt>
        </View>
      </View>
    </Card>
  );
}

const runLine = (r: FinishedRun) => [r.distanceKm > 0 && `${r.distanceKm} km`, `${Math.round(r.durationMin)} min`, `+${r.xp} XP`].filter(Boolean).join(' · ');

function RestCard({ next }: { next?: PlannedWorkout }) {
  return (
    <Card color={C.night} border={C.nightSoft}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Icon name="moon" size={40} color={C.nightWarn} />
        <View style={{ flex: 1 }}>
          <Txt v="label" color={C.nightMuted}>Rest day</Txt>
          <Txt v="h2" color="#fff">Rest is training too</Txt>
          <Txt v="small" color={C.nightText}>Your body gets fitter on the days in between. Rest never costs your streak.</Txt>
        </View>
      </View>
      {next && (
        <Card color={C.nightSoft} border={C.nightLine} style={{ marginTop: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }} onPress={() => router.push(`/workout/${next.id}`)}>
          <TypeBadge type={next.type} size={38} />
          <View style={{ flex: 1 }}>
            <Txt v="tiny" color={C.nightMuted}>Next · {DAY_LONG[weekday(next.date)]}</Txt>
            <Txt v="h3" color="#fff">{next.title} · {formatRange(next.range)}</Txt>
          </View>
          <Icon name="chevron-forward" size={18} color={C.nightMuted} />
        </Card>
      )}
    </Card>
  );
}

function CheckInSheet({ visible, workouts, onClose, onMove }: { visible: boolean; workouts: PlannedWorkout[]; onClose: () => void; onMove: (w: PlannedWorkout) => void }) {
  if (!visible) return null;
  return (
    <SheetLazy onClose={onClose}>
      <Txt v="small" color={C.inkSoft} style={{ marginBottom: S.lg }}>Busy day, travel, a late night? Move runs now and your streak stays safe.</Txt>
      <View style={{ gap: S.sm }}>
        {workouts.length === 0 && <Txt v="body" color={C.muted}>No runs left this week. Enjoy the rest!</Txt>}
        {workouts.map((w) => (
          <Card key={w.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
            <TypeBadge type={w.type} size={38} />
            <View style={{ flex: 1 }}>
              <Txt v="tiny" color={C.muted}>{DAY_LONG[weekday(w.date)]}</Txt>
              <Txt v="h3">{w.title}</Txt>
            </View>
            <Button title="Move" size="md" onPress={() => onMove(w)} />
          </Card>
        ))}
      </View>
      <View style={{ marginTop: S.lg }}>
        <Button title="All good this week" onPress={onClose} />
      </View>
    </SheetLazy>
  );
}

function SheetLazy({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <Sheet visible onClose={onClose} title="Anything in the way this week?">
      {children}
    </Sheet>
  );
}

/** Absolute beginners: any run counts. Shows the one safety number that matters. */
function FreeRunCard() {
  const { state } = useStore();
  const d = useDerived();
  const from = addDays(d.today, -30);
  const longest = Math.max(0, ...state.runs.filter((r) => r.date >= from).map((r) => r.durationMin));
  const ranToday = state.runs.some((r) => r.date === d.today);
  return (
    <View style={{ borderRadius: R.xl, backgroundColor: C.night, padding: S.xl }}>
      <Txt v="label" color={C.nightText}>{ranToday ? 'Ran today' : 'Any run counts'}</Txt>
      <Txt v="display" color="#fff" style={{ marginTop: S.sm }}>{ranToday ? 'Nice work!' : longest ? 'Go for a run' : 'Your first run'}</Txt>
      <Txt v="body" color={C.nightText} style={{ marginTop: S.sm }}>
        {longest || ranToday ? 'Any day, any length. Ten minutes counts as much as an hour for your streak.' : 'Ten easy minutes is plenty. Walk whenever you like, it all counts.'}
      </Txt>
      {longest > 0 && (
        <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', backgroundColor: C.nightSoft, borderRadius: R.md, padding: S.md, marginTop: S.lg }}>
          <Icon name="resize" size={18} color="#fff" />
          <Txt v="small" color="#fff" style={{ flex: 1, fontFamily: F.bold }}>
            Your longest run lately is {Math.round(longest)} min. Up to about {Math.round(longest * 1.1)} min is a gentle next step.
          </Txt>
        </View>
      )}
      <View style={{ marginTop: S.lg }}>
        <Button title={ranToday ? 'Run again' : 'Start a run'} icon="play" onPress={() => router.push('/record?free=1')} />
      </View>
    </View>
  );
}

function OpenWeekCard({ first }: { first: boolean }) {
  return (
    <Card style={{ gap: S.sm }}>
      <Txt v="label" color={C.brandDark}>Nothing planned yet</Txt>
      <Txt v="h2">{first ? 'Start with an easy run' : 'Your week is open'}</Txt>
      <Txt v="small" color={C.inkSoft}>{first ? 'No plan needed. Go at a pace you can talk at.' : 'Make a plan, or head out when it suits you.'}</Txt>
      <Button
        title={first ? 'Start a run' : 'Plan this week'}
        icon={first ? 'play' : 'calendar'}
        size="md"
        onPress={() => first ? router.push('/record?free=1') : router.navigate({ pathname: '/plan', params: { view: 'week' } })}
      />
    </Card>
  );
}
