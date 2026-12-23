/**
 * Workout detail: purpose, range, the structured steps, and
 * actions (start in app, just show up, move).
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CATALOG, formatRange } from '@/domain/catalog';
import { DAY_LONG, addDays, prettyDate, weekday } from '@/domain/dates';
import { canStillMove } from '@/domain/habitEngine';
import { clashFor } from '@/domain/hardDays';
import { minPerKm } from '@/domain/mileage';
import { removeWorkout } from '@/domain/planEngine';
import type { WorkoutStep } from '@/domain/types';
import { variantById } from '@/domain/workoutLibrary';
import { isTweaked, judgeEdit, longestAllowed, ofPlanned, originalOf, rootId } from '@/domain/workoutTweaks';
import { useDerived, useStore } from '@/state/store';
import { CloseButton, Sheet } from '@/ui/chrome';
import { WorkoutChart } from '@/ui/graphics';
import { HardDayCard } from '@/ui/hardDay';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S, shade } from '@/ui/theme';
import { WorkoutEditor } from '@/ui/workoutEditor';

const INTENSITY = ['', 'Very easy', 'Easy', 'Steady', 'Hard', 'Very hard'];

function stepText(s: WorkoutStep) {
  const amount = s.unit === 's' ? `${s.value} sec` : s.unit === 'm' ? `${s.value} m` : `${s.value} ${s.unit}`;
  return s.repeat ? `${s.repeat} × ${amount}` : amount;
}

export default function WorkoutDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, dispatch } = useStore();
  const d = useDerived();
  const [moving, setMoving] = useState(false);
  const [editing, setEditing] = useState(false);
  const w = state.plan?.workouts.find((x) => x.id === id);
  if (!w) {
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Txt v="h2">Workout not found</Txt>
        <Button title="Back" onPress={() => router.back()} style={{ marginTop: S.lg }} />
      </SafeAreaView>
    );
  }
  const m = CATALOG[w.type];
  const variant = variantById(rootId(w.variantId) ?? '');
  const original = originalOf(w, state.customWorkouts, d.sizing, state.goal);
  const run = state.runs.find((r) => r.id === w.finishedRunId);
  const upcoming = !run && w.date >= d.today;
  const isToday = w.date === d.today;
  const movable = canStillMove(w, d.today);
  const clash = upcoming ? clashFor(w, state.runs, state.plan) : undefined;
  const raceDay = w.type === 'timetrial' && w.date === state.goal.race?.date;
  const canTweak = upcoming && !raceDay && w.type !== 'showup';

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <LinearGradient colors={[m.color, shade(m.color, 0.15)]} style={{ paddingBottom: S.xl, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 }}>
          <SafeAreaView edges={['top']}>
            <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.lg }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: S.sm }}>
                <CloseButton icon="chevron-down" color="#fff" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} />
                <Pill text={`${DAY_LONG[weekday(w.date)]} · ${prettyDate(w.date)}`} color="#fff" tint="rgba(255,255,255,0.22)" />
              </View>
              <Rise>
                <View style={{ width: 64, height: 64, borderRadius: R.lg, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', marginTop: S.md }}>
                  <Icon name={m.icon} size={34} color="#fff" />
                </View>
                <Txt v="display" color="#fff" style={{ marginTop: S.md }}>{w.title}</Txt>
                <Txt v="h2" color="rgba(255,255,255,0.92)">{formatRange(w.range)}</Txt>
                <Txt v="body" color="rgba(255,255,255,0.9)" style={{ marginTop: S.sm }}>{w.purpose}</Txt>
                <View style={{ marginTop: S.lg, backgroundColor: 'rgba(0,0,0,0.14)', borderRadius: R.md, padding: S.md }}>
                  <WorkoutChart workout={w} height={60} />
                </View>
              </Rise>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.lg }}>
          {clash && (
            <Rise delay={60} style={{ marginTop: S.lg }}>
              <HardDayCard clash={clash} onMove={() => setMoving(true)} />
            </Rise>
          )}
          {run ? (
            <Rise delay={80} style={{ marginTop: S.lg }}>
              <Card color={C.successTint} border="#BBF0CF" onPress={() => router.push(`/run/${run.id}`)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, marginBottom: S.md }}>
                  <Icon name="checkmark-circle" size={24} color={C.success} />
                  <Txt v="h3" color={C.successDark}>Done · from {run.source === 'app' ? 'the RunnX recorder' : run.source === 'watch' ? 'your watch' : 'manual entry'}</Txt>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  <Metric label="KM" value={`${run.distanceKm}`} />
                  <Metric label="MIN" value={`${run.durationMin}`} />
                  <Metric label="PACE" value={run.avgPaceSecPerKm ? `${Math.floor(run.avgPaceSecPerKm / 60)}:${String(run.avgPaceSecPerKm % 60).padStart(2, '0')}` : '–'} />
                  <Metric label="XP" value={`+${run.xp}`} color={C.xp} />
                </View>
              </Card>
            </Rise>
          ) : (
            <Rise delay={80} style={{ marginTop: S.lg }}>
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <Icon name="phone-portrait" size={26} color={C.inkSoft} />
                <View style={{ flex: 1 }}>
                  <Txt v="h3">Record it with RunnX</Txt>
                  <Txt v="small" color={C.muted}>
                    Take your phone along. RunnX records with GPS and guides you through each step.
                  </Txt>
                </View>
              </Card>
            </Rise>
          )}

          {!run && w.date <= d.today && w.date >= addDays(d.today, -14) && (
            <Button title="Already ran? Log it" icon="create-outline" variant="ghost" color={C.inkSoft} onPress={() => router.push({ pathname: '/log', params: { workoutId: w.id } })} style={{ marginTop: S.sm }} />
          )}

          <Rise delay={140}>
            <Card color={C.successTint} border="#BBF0CF" style={{ marginTop: S.md, flexDirection: 'row', gap: S.sm }}>
              <Icon name="bulb" size={22} color={C.successDark} />
              <View style={{ flex: 1 }}>
                <Txt v="label" color={C.successDark}>Why this run</Txt>
                <Txt v="small" color={C.successDark} style={{ fontFamily: F.bold }}>{m.why}</Txt>
              </View>
            </Card>
          </Rise>

          {variant && (
            <Rise delay={170}>
              <Card style={{ marginTop: S.md, gap: 4 }}>
                <Txt v="label" color={C.muted}>How to run it</Txt>
                <Txt v="small" color={C.ink}>{variant.howTo}</Txt>
                <Txt v="tiny" color={C.muted} style={{ marginTop: 4 }}>{variant.why} Source: {variant.source}.</Txt>
              </Card>
            </Rise>
          )}

          <SectionTitle right={canTweak && <Button title="Tweak" icon="options" size="md" variant="outline" color={C.xp} onPress={() => setEditing(true)} />}>Steps</SectionTitle>
          {isTweaked(w.variantId) && <Txt v="small" color={C.muted} style={{ marginBottom: S.sm }}>{original.name === w.title ? 'Tweaked by you.' : `Tweaked by you, from ${original.name}.`}</Txt>}
          <View style={{ gap: S.sm }}>
            {w.steps.map((s, i) => (
              <Rise key={i} delay={200 + i * 60}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: '#fff', borderRadius: R.md, borderWidth: 2, borderColor: C.line, padding: S.md }}>
                  <View style={{ width: 8, alignSelf: 'stretch', borderRadius: 4, backgroundColor: s.intensity >= 3 ? m.color : s.kind === 'walk' || s.kind === 'recover' ? C.line : '#94D3A2' }} />
                  <View style={{ flex: 1 }}>
                    <Txt v="h3" style={{ fontSize: 16 }}>{s.label}</Txt>
                    <Txt v="small" color={C.muted}>{INTENSITY[s.intensity]}</Txt>
                  </View>
                  <Txt v="h3" color={C.inkSoft}>{stepText(s)}</Txt>
                </View>
              </Rise>
            ))}
          </View>
        </View>
      </ScrollView>

      {(upcoming || movable) && (
        <SafeAreaView edges={['bottom']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopWidth: 2, borderTopColor: C.line }}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, gap: S.sm }}>
            {!isToday && <Txt v="small" center color={C.inkSoft}>{upcoming ? `You can start this on ${DAY_LONG[weekday(w.date)]}. Want it on another day? Move it.` : 'Missed it? Move it to a day you can run.'}</Txt>}
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Button title={isToday ? 'Move' : 'Move to another day'} icon="swap-horizontal" variant="outline" color={C.xp} style={{ flex: 1 }} onPress={() => setMoving(true)} />
              {isToday && <Button title="Start run" icon="play" color={m.color} style={{ flex: 2 }} onPress={() => router.push(`/record?id=${w.id}`)} />}
            </View>
          </View>
        </SafeAreaView>
      )}
      <RescheduleSheet workout={moving ? w : null} onClose={() => setMoving(false)} />
      <Sheet visible={editing} onClose={() => setEditing(false)}>
        {editing && (
          <WorkoutEditor
            session={ofPlanned(w)}
            original={original}
            judge={(s) => judgeEdit(d.checkInput, w, s)}
            maxMinutes={longestAllowed({ ...d.checkInput, plan: removeWorkout(d.checkInput.plan, w.id) }, w.weekIndex, w.date)}
            perKm={minPerKm(d.checkInput.runner)}
            canKeep
            saveLabel="Save changes"
            onSave={(s) => {
              if (s !== original || isTweaked(w.variantId)) dispatch({ type: 'updateWorkout', id: w.id, patch: { title: s.name, purpose: s.summary, range: s.range, steps: s.steps, variantId: s.variantId, xpMultiplier: s.xpMultiplier } });
              setEditing(false);
            }}
          />
        )}
      </Sheet>
    </View>
  );
}

function Metric({ label, value, color = C.ink }: { label: string; value: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Txt v="h2" color={color}>{value}</Txt>
      <Txt v="tiny" color={C.muted}>{label}</Txt>
    </View>
  );
}
