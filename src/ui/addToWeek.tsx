/**
 * Put a workout on a day: this week and next as a small calendar, every day
 * judged live, best days first. Tweak it if you like, add it, watch it land.
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { CATALOG } from '@/domain/catalog';
import { DAY_LETTER, DAY_LONG, DAY_SHORT, addDays, prettyDate, weekday } from '@/domain/dates';
import type { CheckInput } from '@/domain/guardrails';
import { baseXpFor } from '@/domain/habitEngine';
import { minPerKm } from '@/domain/mileage';
import { weekIndexOf, type Sizing } from '@/domain/planEngine';
import type { PlannedWorkout } from '@/domain/types';
import { companyFor, isTweaked, judgeOnDay, longestAllowed, pickOf, sessionMinutes, type Company, type Judged, type Session } from '@/domain/workoutTweaks';
import { useDerived, useStore } from '@/state/store';

import { Sheet } from './chrome';
import { TypeBadge } from './graphics';
import { Button, Icon, Pill, Rise, Txt, tap } from './kit';
import { VERDICT, VERDICT_RANK } from './reschedule';
import { C, F, R, S } from './theme';
import { VerdictNote, WorkoutEditor, timeText } from './workoutEditor';

interface Landed extends Judged {
  /** Easy runs that have to come along for the week to stay mostly easy. */
  company?: Company[];
}

interface Day extends Landed {
  date: string;
  weekIndex: number;
  past: boolean;
  workouts: PlannedWorkout[];
  /** Lower is better; past days have none. */
  score: number;
}

/** The week's rules, in words that help on this screen. */
function judgeLanding(input: CheckInput, weekIndex: number, date: string, session: Session, sizing: Sizing, today: string): Landed {
  const judged = judgeOnDay(input, weekIndex, date, session);
  if (judged.verdict !== 'blocked') return judged;
  if (judged.ruleId === 'C1' && !input.goal.race) return { ...judged, reason: `${CATALOG[session.type].label} works best close to a race or time goal. Set one, and it opens up in the later weeks.` };
  const company = companyFor(input, weekIndex, date, session, sizing, today);
  if (!company) return judged;
  const names = [...company].sort((a, b) => a.date.localeCompare(b.date)).map((c) => DAY_SHORT[weekday(c.date)]).join(' and ');
  return { ...judged, verdict: 'warn', company, reason: `Hard runs need easy ones around them. Add ${company.length === 1 ? 'an easy run' : `${company.length} easy runs`} with it (${names}) and the week balances.` };
}

function daysFor(input: CheckInput, session: Session, weeks: number[], today: string, sizing: Sizing): Day[] {
  const { plan, goal } = input;
  const ran = (date: string) => (input.runs ?? []).some((r) => r.date === date);
  return weeks.flatMap((weekIndex) =>
    DAY_LONG.map((_, i): Day => {
      const date = addDays(plan.weeks[weekIndex].startDate, i);
      const workouts = plan.workouts.filter((w) => w.date === date);
      const base = { date, weekIndex, workouts };
      if (date < today) return { ...base, past: true, verdict: 'blocked', reason: 'That day has gone. Pick one ahead.', score: Infinity };
      if (workouts.some((w) => w.type === 'timetrial')) return { ...base, past: false, verdict: 'blocked', reason: 'Your big effort is on this day. Keep it clear.', score: Infinity };
      let judged = judgeLanding(input, weekIndex, date, session, sizing, today);
      const taken = workouts.length > 0 || ran(date);
      if (taken && judged.verdict === 'good') judged = { verdict: 'ok', reason: `${workouts[0] ? `${workouts[0].title} is already here` : 'You already ran today'}. Two runs in a day is a lot, so a free day is kinder.` };
      const usual = goal.habit.days.includes(i);
      const near = plan.workouts.filter((w) => w.date === addDays(date, 1) || w.date === addDays(date, -1)).length;
      const weekend = (session.type === 'long' || session.type === 'longpace') && i >= 5;
      const score = VERDICT_RANK[judged.verdict] * 100 + (taken ? 50 : 0) + (usual ? 0 : 10) + near * 4 - (weekend ? 6 : 0) + (weekIndex - weeks[0]) * 3.5 + i * 0.5;
      if (judged.verdict === 'good' && usual) judged = { ...judged, reason: 'One of your run days, and it fits the rest of your week.' };
      return { ...base, ...judged, past: false, score };
    }),
  );
}

const shortDay = (d: Day, first: number) => `${d.weekIndex > first ? 'Next ' : ''}${DAY_SHORT[weekday(d.date)]}`;
const describe = (d: Day) => `${DAY_LONG[weekday(d.date)]} ${prettyDate(d.date)}: ${d.past ? 'past' : d.verdict === 'blocked' ? 'not possible' : d.verdict === 'warn' ? 'possible, with a warning' : 'fits'}${d.workouts.length ? `, ${d.workouts.map((w) => w.title).join(', ')} planned` : ''}`;

export function AddToWeek({ session, onClose }: { session: Session | null; onClose: () => void }) {
  const { state } = useStore();
  if (!session || !state.plan) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  return <AddFlow key={session.variantId} start={session} onClose={onClose} />;
}

function AddFlow({ start, onClose }: { start: Session; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const { height } = useWindowDimensions();
  const plan = state.plan!;
  const { today, checkInput } = d;
  const perKm = minPerKm(checkInput.runner);
  const first = d.current?.week.index ?? weekIndexOf(plan, today);
  const [session, setSession] = useState(start);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<'plain' | 'fitted' | null>(null);
  const [added, setAdded] = useState<{ day: Day; known: Set<string> } | null>(null);

  const days = useMemo(() => daysFor(checkInput, session, [first, first + 1].filter((i) => plan.weeks[i]), today, d.sizing), [checkInput, session, first, plan, today, d.sizing]);
  const ranked = days.filter((x) => Number.isFinite(x.score)).sort((a, b) => a.score - b.score);
  const best = ranked.filter((x) => x.verdict === ranked[0].verdict && x.verdict !== 'blocked' && x.workouts.length === 0).slice(0, 3);
  const day = days.find((x) => x.date === picked) ?? ranked[0];
  const landed = added ? plan.workouts.find((w) => w.date === added.day.date && !added.known.has(w.id)) : undefined;

  if (added) {
    return (
      <Sheet visible onClose={onClose}>
        <Landing day={added.day} week={days.filter((x) => x.weekIndex === added.day.weekIndex)} session={session} />
        <View style={{ gap: S.sm, marginTop: S.xl }}>
          <Button
            title={d.canBuild ? 'See my plan' : 'See my run'}
            icon="calendar"
            onPress={() => {
              onClose();
              if (d.canBuild) router.dismissTo('/plan');
              else if (landed) router.push(`/workout/${landed.id}`);
            }}
          />
          <Button title="Add another" icon="add" variant="ghost" color={C.xp} onPress={onClose} />
        </View>
      </Sheet>
    );
  }

  const cap = day && longestAllowed(checkInput, day.weekIndex, day.date);

  if (editing && day) {
    return (
      <Sheet visible onClose={onClose}>
        <WorkoutEditor
          session={session}
          original={start}
          startFitted={editing === 'fitted'}
          judge={(s) => judgeLanding(checkInput, day.weekIndex, day.date, s, d.sizing, today)}
          maxMinutes={cap}
          perKm={perKm}
          canKeep
          saveLabel="Use this version"
          onBack={() => setEditing(null)}
          onSave={(s) => { setSession(s); setPicked(day.date); setEditing(null); }}
        />
      </Sheet>
    );
  }

  const add = () => {
    if (!day || day.verdict === 'blocked') return;
    dispatch({ type: 'addRun', weekIndex: day.weekIndex, date: day.date, workoutType: session.type, range: session.range, variant: pickOf(session) });
    for (const c of day.company ?? []) dispatch({ type: 'addRun', weekIndex: day.weekIndex, date: c.date, workoutType: c.session.type, range: c.session.range });
    dispatch({ type: 'completeQuest', id: 'catalog-add' });
    setAdded({ day, known: new Set(plan.workouts.map((w) => w.id)) });
  };
  const blocked = !day || day.verdict === 'blocked';
  const tooLong = blocked && !!cap && Math.max(sessionMinutes(session), session.range.unit === 'min' ? session.range.max : session.range.max * perKm) > cap;

  return (
    <Sheet visible onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <TypeBadge type={session.type} size={42} />
        <View style={{ flex: 1 }}>
          <Txt v="h2" numberOfLines={2} style={{ fontSize: 19, lineHeight: 24 }}>{session.name}</Txt>
          <Txt v="small" color={C.muted}>{timeText(session)} · {baseXpFor(session)} XP{isTweaked(session.variantId) ? ' · tweaked by you' : ''}</Txt>
        </View>
      </View>

      <ScrollView style={{ maxHeight: height * 0.52, marginTop: S.md }} contentContainerStyle={{ gap: S.md }}>
        {best.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm }}>
            <Txt v="small" color={C.inkSoft} style={{ fontFamily: F.bold }}>Best days</Txt>
            {best.map((x) => (
              <Pressable key={x.date} hitSlop={6} onPress={() => { tap(); setPicked(x.date); }} accessibilityRole="button" accessibilityLabel={`Pick ${shortDay(x, first)}`}>
                <Pill icon="star" text={shortDay(x, first)} color={x.date === day?.date ? '#fff' : C.successDark} tint={x.date === day?.date ? C.success : C.successTint} />
              </Pressable>
            ))}
          </View>
        )}
        {[first, first + 1].filter((i) => plan.weeks[i]).map((i) => (
          <View key={i} style={{ gap: 6 }}>
            <Txt v="label" color={C.muted}>{i === first ? 'This week' : 'Next week'}</Txt>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {days.filter((x) => x.weekIndex === i).map((x) => (
                <DayCell key={x.date} day={x} today={x.date === today} selected={x.date === day?.date} comesAlong={!!day?.company?.some((c) => c.date === x.date)} onPress={() => { tap(x.verdict === 'blocked' ? 'error' : 'light'); setPicked(x.date); }} />
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      {day && (
        <>
          <Txt v="h3" style={{ marginTop: S.md }}>{DAY_LONG[weekday(day.date)]} {prettyDate(day.date)}</Txt>
          <VerdictNote judged={day} good={day.workouts.length === 0 ? 'A free day that fits the rest of your week.' : undefined} />
        </>
      )}
      <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.md }}>
        <Button title="Tweak" icon="options" variant="outline" color={C.xp} style={{ flex: tooLong ? 0 : 1 }} onPress={() => setEditing('plain')} />
        {tooLong ? (
          <Button title={`Trim to ${cap} min`} icon="contract" color={C.xp} style={{ flex: 1 }} onPress={() => setEditing('fitted')} />
        ) : (
          <Button title={blocked ? 'Not here' : day.company ? `Add all ${day.company.length + 1}` : `Add to ${DAY_SHORT[weekday(day.date)]}`} icon={blocked ? 'lock-closed' : 'add'} color={C.success} disabled={blocked} style={{ flex: 1.4 }} onPress={add} />
        )}
      </View>
    </Sheet>
  );
}

function DayCell({ day, today, selected, comesAlong, onPress }: { day: Day; today: boolean; selected: boolean; comesAlong: boolean; onPress: () => void }) {
  const v = VERDICT[day.verdict];
  const blocked = day.verdict === 'blocked';
  return (
    <Pressable style={{ flex: 1 }} disabled={day.past} onPress={onPress} accessibilityRole="radio" accessibilityLabel={describe(day)} accessibilityState={{ checked: selected, disabled: day.past }}>
      <View style={{ alignItems: 'center', gap: 3, paddingVertical: 7, borderRadius: R.tile, borderWidth: 2, borderBottomWidth: 4, borderColor: selected ? v.color : C.line, backgroundColor: day.past ? C.bg : selected || !blocked ? v.bg : '#fff', opacity: day.past ? 0.4 : 1 }}>
        <Txt v="tiny" color={today ? C.brand : C.muted}>{DAY_LETTER[weekday(day.date)]}</Txt>
        <Txt v="h3" color={today ? C.brand : blocked ? C.muted : C.ink} style={{ fontSize: 16, lineHeight: 19 }}>{Number(day.date.slice(8))}</Txt>
        <View style={{ height: 18, justifyContent: 'center' }}>
          {day.workouts[0] ? <MiniBadge w={day.workouts[0]} /> : comesAlong && <View style={{ width: 18, height: 18, borderRadius: 6, borderWidth: 2, borderStyle: 'dashed', borderColor: CATALOG.easy.color, alignItems: 'center', justifyContent: 'center' }}><Icon name="add" size={11} color={CATALOG.easy.color} /></View>}
        </View>
        <Icon name={day.past ? 'remove' : blocked ? 'lock-closed' : v.icon} size={13} color={day.past ? C.muted : v.color} />
      </View>
    </Pressable>
  );
}

function MiniBadge({ w }: { w: PlannedWorkout }) {
  return (
    <View style={{ width: 18, height: 18, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: w.finishedRunId ? C.success : CATALOG[w.type].color }}>
      <Icon name={w.finishedRunId ? 'checkmark' : CATALOG[w.type].icon} size={11} color="#fff" />
    </View>
  );
}

const FALL_MS = 430;

/** The workout drops onto its day, squashes a little, and the day lights up. */
function Landing({ day, week, session }: { day: Day; week: Day[]; session: Session }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(reduced ? 0 : -130);
  const squash = useSharedValue(1);
  const glow = useSharedValue(reduced ? 1 : 0);
  const ring = useSharedValue(0);
  useEffect(() => {
    const haptic = setTimeout(() => tap('success'), reduced ? 0 : 200 + FALL_MS);
    if (!reduced) {
      y.set(withDelay(200, withTiming(0, { duration: FALL_MS, easing: Easing.in(Easing.quad) })));
      squash.set(withDelay(200 + FALL_MS, withSequence(withTiming(0.62, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 220 }))));
      glow.set(withDelay(200 + FALL_MS, withTiming(1, { duration: 200 })));
      ring.set(withDelay(200 + FALL_MS, withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) })));
    }
    return () => clearTimeout(haptic);
  }, [reduced, y, squash, glow, ring]);
  const badge = useAnimatedStyle(() => ({ transform: [{ translateY: y.value + (1 - squash.value) * 14 }, { scaleX: 2 - squash.value }, { scaleY: squash.value }] }));
  const lit = useAnimatedStyle(() => ({ opacity: glow.value }));
  const wave = useAnimatedStyle(() => ({ opacity: ring.value === 0 ? 0 : 1 - ring.value, transform: [{ scale: 0.6 + ring.value * 1.7 }] }));
  const color = CATALOG[session.type].color;
  const name = DAY_LONG[weekday(day.date)];
  return (
    <View accessible accessibilityLabel={`${session.name} added to ${name}`}>
      <View style={{ height: 70 }} />
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {week.map((x) => {
          const here = x.date === day.date;
          return (
            <View key={x.date} style={{ flex: 1, alignItems: 'center', gap: 6, zIndex: here ? 1 : 0 }}>
              <Txt v="tiny" color={here ? color : C.muted}>{DAY_LETTER[weekday(x.date)]}</Txt>
              <View style={{ width: '100%', height: 54, borderRadius: R.tile, borderWidth: 2, borderColor: C.line, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
                {here ? (
                  <>
                    <Animated.View style={[{ position: 'absolute', top: -2, left: -2, right: -2, bottom: -2, borderRadius: R.tile, borderWidth: 2, borderColor: color, backgroundColor: CATALOG[session.type].tint }, lit]} />
                    <Animated.View style={[{ position: 'absolute', width: 48, height: 48, borderRadius: 24, borderWidth: 4, borderColor: color }, wave]} />
                    <Animated.View style={badge}><TypeBadge type={session.type} size={34} /></Animated.View>
                  </>
                ) : (
                  x.workouts[0] && <MiniBadge w={x.workouts[0]} />
                )}
              </View>
              <Txt v="tiny" color={here ? C.ink : C.muted}>{Number(x.date.slice(8))}</Txt>
            </View>
          );
        })}
      </View>
      <Rise delay={reduced ? 0 : 200 + FALL_MS} style={{ marginTop: S.xl, alignItems: 'center', gap: 4 }}>
        <Txt v="h1" center>{name} it is!</Txt>
        <Txt v="body" color={C.inkSoft} center>{session.name}</Txt>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: S.sm }}>
          <Pill icon="time" text={timeText(session)} color={C.inkSoft} tint={C.line} />
          <Pill icon="star" text={`${baseXpFor(session)} XP waiting`} color={C.xp} tint={C.xpTint} />
        </View>
        <Txt v="small" color={C.muted} center style={{ marginTop: S.sm }}>Plans change. You can move or tweak it any time.</Txt>
      </Rise>
    </View>
  );
}
