/**
 * Today: today's run, this week's streak, quests and the weekly check-in.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { CATALOG, formatRange } from '@/domain/catalog';
import { DAY_LETTER, DAY_LONG, addDays, daysBetween, weekday } from '@/domain/dates';
import { tipFor } from '@/domain/tips';
import type { PlannedWorkout } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { Screen, Sheet, StatusBar } from '@/ui/chrome';
import { Flame, TypeBadge, WorkoutChart } from '@/ui/graphics';
import { InstallGuide } from '@/ui/installGuide';
import { Button, Card, Icon, Pill, ProgressBar, Rise, SectionTitle, Txt } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S, shade } from '@/ui/theme';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export default function Today() {
  const { state } = useStore();
  const d = useDerived();
  const [moving, setMoving] = useState<PlannedWorkout | null>(null);
  const [checkIn, setCheckIn] = useState(false);
  const plan = state.plan;
  if (!plan) return null;

  const todayRun = d.todayWorkouts.find((w) => !w.finishedRunId);
  const todayDone = d.todayWorkouts.find((w) => w.finishedRunId);
  const wd = weekday(d.today);
  const showCheckIn = wd === 6 || wd === 0;
  const thisWeek = plan.workouts.filter((w) => d.current && w.weekIndex === d.current.week.index);
  const race = state.goal.race;

  return (
    <Screen>
      <StatusBar />
      <Rise>
        <Txt v="h1">{greeting()}, {state.runner.name}</Txt>
        <Txt v="body" color={C.inkSoft}>
          {DAY_LONG[wd]} · Week {(d.current?.week.index ?? 0) + 1} of {plan.weeks.length} · {d.current?.week.phase ?? 'base'} phase
        </Txt>
      </Rise>

      <InstallGuide />

      {state.runner.injuryPaused && (
        <Rise delay={60} style={{ marginTop: S.lg }}>
          <Card color={C.shieldTint} border="#B8E6FC" style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
            <Icon name="bandage" size={26} color={C.shield} />
            <Txt v="small" color="#0369A1" style={{ flex: 1, fontFamily: F.bold }}>Injury pause is on. Your streak is frozen, so rest without worrying.</Txt>
          </Card>
        </Rise>
      )}

      <Rise delay={80} style={{ marginTop: S.lg }}>
        <WeekCard workouts={thisWeek} />
      </Rise>

      <Rise delay={160} style={{ marginTop: S.lg }}>
        {todayRun ? (
          <TodayRun workout={todayRun} watchName={state.runner.watches.includes('apple') ? 'Apple Watch' : undefined} onMove={() => setMoving(todayRun)} />
        ) : todayDone ? (
          <DoneCard workout={todayDone} />
        ) : !d.canBuild ? (
          <FreeRunCard />
        ) : thisWeek.filter((w) => w.type !== 'timetrial').length === 0 ? (
          <PlanWeekCard />
        ) : (
          <RestCard next={d.nextWorkout} />
        )}
      </Rise>

      <Rise delay={200} style={{ marginTop: S.lg }}>
        <CoachTip kind={todayRun?.type ?? todayDone?.type ?? 'rest'} today={d.today} />
      </Rise>

      {showCheckIn && (
        <Rise delay={220} style={{ marginTop: S.lg }}>
          <Card color={C.xpTint} border="#D6D0FF" onPress={() => setCheckIn(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.xp, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="chatbubbles" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Txt v="h3" color={shade(C.xp, 0.2)}>Weekly check-in</Txt>
              <Txt v="small" color={C.inkSoft}>Anything in the way this week?</Txt>
            </View>
            <Icon name="chevron-forward" size={20} color={C.xp} />
          </Card>
        </Rise>
      )}

      {race && (
        <Rise delay={260} style={{ marginTop: S.lg }}>
          <Card color={C.night} border={C.nightSoft} style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
            <View style={{ alignItems: 'center' }}>
              <Txt v="display" color="#fff">{Math.max(0, daysBetween(d.today, race.date))}</Txt>
              <Txt v="label" color="#A5A3C8">days</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <Txt v="label" color={C.flame}>Challenge</Txt>
              <Txt v="h3" color="#fff">{race.distance.toUpperCase()} {race.kind === 'race' ? 'race' : 'time trial'}</Txt>
              <Txt v="small" color="#A5A3C8">Countdown to your finale</Txt>
            </View>
            <Icon name="trophy" size={34} color={C.flame} />
          </Card>
        </Rise>
      )}

      <SectionTitle right={<Pill icon="sparkles" text="Learn the app" color={C.xp} tint={C.xpTint} />}>Quests</SectionTitle>
      <View style={{ gap: S.sm }}>
        {state.quests.map((q, i) => {
          const done = q.progress >= q.goal;
          return (
            <Rise key={q.id} delay={300 + i * 70}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md, opacity: done ? 0.75 : 1 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: done ? C.success : C.warnTint, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={done ? 'checkmark' : q.icon} size={22} color={done ? '#fff' : C.warn} />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Txt v="h3" style={{ fontSize: 15 }}>{q.title}</Txt>
                  <ProgressBar value={q.progress / q.goal} color={done ? C.success : C.flame} height={10} />
                </View>
                <Txt v="tiny" color={C.xp}>+{q.xp} XP</Txt>
              </Card>
            </Rise>
          );
        })}
      </View>

      <RescheduleSheet workout={moving} onClose={() => setMoving(null)} />
      <CheckInSheet visible={checkIn} workouts={thisWeek.filter((w) => !w.finishedRunId && w.date >= d.today)} onClose={() => setCheckIn(false)} onMove={(w) => { setCheckIn(false); setTimeout(() => setMoving(w), 250); }} />
    </Screen>
  );
}

function CoachTip({ kind, today }: { kind: PlannedWorkout['type'] | 'rest'; today: string }) {
  const tip = tipFor(kind, today);
  return (
    <View style={{ flexDirection: 'row', gap: S.md, backgroundColor: C.successTint, borderRadius: R.lg, padding: S.md, alignItems: 'center' }}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: C.success, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={tip.icon} size={18} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="tiny" color={C.successDark}>COACH TIP</Txt>
        <Txt v="small" color={C.successDark} style={{ fontFamily: F.bold }}>{tip.text}</Txt>
      </View>
    </View>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: d.streak ? C.brandTint : C.bg, paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.pill }}>
          <Flame size={22} lit={d.streak > 0} />
          <Txt v="h3" color={d.streak ? C.flameDeep : C.muted}>{d.streak} wk streak</Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: S.lg }}>
        {DAY_LETTER.map((l, i) => {
          const date = addDays(monday, i);
          const w = workouts.find((x) => x.date === date);
          return <DayDot key={i} letter={l} workout={w} ran={state.runs.some((r) => r.date === date)} isToday={date === d.today} delay={i * 60} />;
        })}
      </View>
      <View style={{ marginTop: S.lg }}>
        <ProgressBar value={done / target} color={C.flame} />
      </View>
      <Txt v="small" color={C.inkSoft} style={{ marginTop: S.sm }}>
        {left === 0 ? 'Week kept! Everything else this week is a bonus.' : d.current?.week.isRecovery ? `Recovery week: ${left} more run${left > 1 ? 's' : ''} keeps your streak.` : `${left} more run${left > 1 ? 's' : ''} keeps your streak alive.`}
      </Txt>
    </Card>
  );
}

function DayDot({ letter, workout, ran, isToday, delay }: { letter: string; workout?: PlannedWorkout; ran: boolean; isToday: boolean; delay: number }) {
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
            borderWidth: workout && !done ? 3 : 0,
            borderColor: color,
            borderBottomWidth: done ? 3 : workout ? 3 : 0,
            borderBottomColor: done ? C.flameDeep : color,
          },
          isToday && !done && { borderColor: C.brand, borderBottomColor: C.brandDark, backgroundColor: C.brandTint },
          anim,
        ]}>
        {done ? <Icon name="checkmark" size={20} color="#fff" /> : workout ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} /> : <Icon name="moon" size={13} color={C.lineDark} />}
      </Animated.View>
    </View>
  );
}

function TodayRun({ workout, watchName, onMove }: { workout: PlannedWorkout; watchName?: string; onMove: () => void }) {
  const m = CATALOG[workout.type];
  return (
    <View style={{ borderRadius: R.xl, backgroundColor: shade(m.color, 0.22), paddingBottom: 6 }}>
      <LinearGradient colors={[m.color, shade(m.color, 0.1)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: R.xl, padding: S.xl }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Txt v="label" color="rgba(255,255,255,0.85)">Today’s run</Txt>
          <Pill
            icon={watchName ? 'watch' : 'phone-portrait'}
            text={workout.syncStatus === 'sent' ? `Sent to your ${watchName}` : workout.syncStatus === 'queued' ? 'Updating your watch…' : 'Record in the app'}
            color="#fff"
            tint="rgba(255,255,255,0.22)"
          />
        </View>
        <Txt v="display" color="#fff" style={{ marginTop: S.md }} onPress={() => router.push(`/workout/${workout.id}`)}>
          {workout.title}
        </Txt>
        <Txt v="h3" color="rgba(255,255,255,0.92)" style={{ marginTop: 2 }}>{formatRange(workout.range)}</Txt>
        <Txt v="body" color="rgba(255,255,255,0.88)" style={{ marginTop: S.sm }}>{workout.purpose}</Txt>
        <View style={{ marginTop: S.lg, marginBottom: S.lg, backgroundColor: 'rgba(0,0,0,0.12)', borderRadius: R.md, padding: S.md }}>
          <WorkoutChart workout={{ ...workout }} height={46} />
        </View>
        <Button title="Start run" icon="play" color="#fff" textColor={shade(m.color, 0.25)} onPress={() => router.push(`/record?id=${workout.id}`)} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: S.sm }}>
          <Button variant="ghost" title="Just show up · 10 min" icon="walk" color="#fff" onPress={() => router.push(`/record?id=${workout.id}&showup=1`)} />
          <Button variant="ghost" title="Move" icon="swap-horizontal" color="#fff" onPress={onMove} />
        </View>
      </LinearGradient>
    </View>
  );
}

function DoneCard({ workout }: { workout: PlannedWorkout }) {
  const { state } = useStore();
  const run = state.runs.find((r) => r.id === workout.finishedRunId);
  return (
    <Card color={C.successTint} border="#BBF0CF" onPress={() => router.push(`/workout/${workout.id}`)}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.success, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: C.successDark }}>
          <Icon name="checkmark" size={32} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="label" color={C.successDark}>Done today</Txt>
          <Txt v="h2">{workout.title}</Txt>
          {run && (
            <Txt v="small" color={C.inkSoft}>
              {run.distanceKm} km · {run.durationMin} min · +{run.xp} XP
            </Txt>
          )}
        </View>
      </View>
    </Card>
  );
}

function RestCard({ next }: { next?: PlannedWorkout }) {
  return (
    <Card color={C.night} border={C.nightSoft}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Icon name="moon" size={40} color="#FFD66B" />
        <View style={{ flex: 1 }}>
          <Txt v="label" color="#A5A3C8">Rest day</Txt>
          <Txt v="h2" color="#fff">Rest is training too</Txt>
          <Txt v="small" color="#C9C7E6">Your body builds fitness on the days in between. This never costs your streak.</Txt>
        </View>
      </View>
      {next && (
        <Card color={C.nightSoft} border="#34315A" style={{ marginTop: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }} onPress={() => router.push(`/workout/${next.id}`)}>
          <TypeBadge type={next.type} size={38} />
          <View style={{ flex: 1 }}>
            <Txt v="tiny" color="#A5A3C8">NEXT · {DAY_LONG[weekday(next.date)].toUpperCase()}</Txt>
            <Txt v="h3" color="#fff">{next.title} · {formatRange(next.range)}</Txt>
          </View>
          <Icon name="chevron-forward" size={18} color="#A5A3C8" />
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
              <Txt v="tiny" color={C.muted}>{DAY_LONG[weekday(w.date)].toUpperCase()}</Txt>
              <Txt v="h3">{w.title}</Txt>
            </View>
            <Button title="Move" size="md" color={C.xp} onPress={() => onMove(w)} />
          </Card>
        ))}
      </View>
      <View style={{ marginTop: S.lg }}>
        <Button title="All good this week" color={C.success} onPress={onClose} />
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
    <View style={{ borderRadius: R.xl, backgroundColor: shade(C.brand, 0.22), paddingBottom: 6 }}>
      <LinearGradient colors={[C.brand, C.flame]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: R.xl, padding: S.xl }}>
        <Txt v="label" color="rgba(255,255,255,0.85)">{ranToday ? 'Ran today' : 'Any run counts'}</Txt>
        <Txt v="display" color="#fff" style={{ marginTop: S.sm }}>{ranToday ? 'Nice work!' : 'Go for a run'}</Txt>
        <Txt v="body" color="rgba(255,255,255,0.92)" style={{ marginTop: S.sm }}>
          Any day, any length. Ten minutes counts as much as an hour for your streak.
        </Txt>
        {longest > 0 && (
          <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.14)', borderRadius: R.md, padding: S.md, marginTop: S.lg }}>
            <Icon name="resize" size={18} color="#fff" />
            <Txt v="small" color="#fff" style={{ flex: 1, fontFamily: F.bold }}>
              Your longest run lately is {longest} min. Keep today under about {Math.round(longest * 1.1)} min.
            </Txt>
          </View>
        )}
        <View style={{ marginTop: S.lg }}>
          <Button title={ranToday ? 'Run again' : 'Start a run'} icon="play" color="#fff" textColor={C.brandDark} onPress={() => router.push('/record?free=1')} />
        </View>
      </LinearGradient>
    </View>
  );
}

/** Builders with nothing planned this week yet. */
function PlanWeekCard() {
  return (
    <Card color={C.xpTint} border="#D6D0FF" onPress={() => router.push('/plan')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: C.xp, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="construct" size={26} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h2" color={shade(C.xp, 0.2)}>Plan this week</Txt>
          <Txt v="small" color={C.inkSoft}>Nothing planned yet. Build your week; the codebook checks it as you go.</Txt>
        </View>
        <Icon name="chevron-forward" size={22} color={C.xp} />
      </View>
    </Card>
  );
}
