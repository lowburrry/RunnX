/**
 * Workout detail: purpose, range, the structured steps, watch status, and
 * actions (start in app, just show up, move).
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CATALOG, formatRange } from '@/domain/catalog';
import { DAY_LONG, prettyDate, weekday } from '@/domain/dates';
import type { WorkoutStep } from '@/domain/types';
import { variantById } from '@/domain/workoutLibrary';
import { useDerived, useStore } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { WorkoutChart } from '@/ui/graphics';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S, shade } from '@/ui/theme';

const INTENSITY = ['', 'Very easy', 'Easy', 'Steady', 'Hard', 'Very hard'];

function stepText(s: WorkoutStep) {
  const amount = s.unit === 's' ? `${s.value} sec` : s.unit === 'm' ? `${s.value} m` : `${s.value} ${s.unit}`;
  return s.repeat ? `${s.repeat} × ${amount}` : amount;
}

export default function WorkoutDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const d = useDerived();
  const [moving, setMoving] = useState(false);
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
  const variant = w.variantId ? variantById(w.variantId) : undefined;
  const run = state.runs.find((r) => r.id === w.finishedRunId);
  const upcoming = !run && w.date >= d.today;
  const watch = state.runner.watches.includes('apple');

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <LinearGradient colors={[m.color, shade(m.color, 0.15)]} style={{ paddingBottom: S.xl, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }}>
          <SafeAreaView edges={['top']}>
            <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.lg }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: S.sm }}>
                <CloseButton icon="chevron-down" color="#fff" onPress={() => (router.canGoBack() ? router.back() : router.replace('/today'))} />
                <Pill text={`${DAY_LONG[weekday(w.date)]} · ${prettyDate(w.date)}`} color="#fff" tint="rgba(255,255,255,0.22)" />
              </View>
              <Rise>
                <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', marginTop: S.md }}>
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
          {run ? (
            <Rise delay={80} style={{ marginTop: S.lg }}>
              <Card color={C.successTint} border="#BBF0CF">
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
                <Icon name={w.syncStatus === 'sent' ? 'watch' : w.syncStatus === 'queued' ? 'sync' : 'phone-portrait'} size={26} color={w.syncStatus === 'sent' ? C.success : C.inkSoft} />
                <View style={{ flex: 1 }}>
                  <Txt v="h3">{w.syncStatus === 'sent' ? 'On your Apple Watch' : w.syncStatus === 'queued' ? 'Updating your watch' : watch ? 'Sent when it’s within 2 weeks' : 'Record it with RunnX'}</Txt>
                  <Txt v="small" color={C.muted}>
                    {w.syncStatus === 'sent' ? 'Start it from the Workout app. The run comes back here when you finish.' : 'The app guides you step by step, with GPS.'}
                  </Txt>
                </View>
              </Card>
            </Rise>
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

          <SectionTitle>Steps</SectionTitle>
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

      {upcoming && (
        <SafeAreaView edges={['bottom']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', borderTopWidth: 2, borderTopColor: C.line }}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, flexDirection: 'row', gap: S.sm }}>
            <Button title="Move" icon="swap-horizontal" variant="outline" color={C.xp} style={{ flex: 1 }} onPress={() => setMoving(true)} />
            <Button title={w.date === d.today ? 'Start run' : 'Start early'} icon="play" color={m.color} style={{ flex: 2 }} onPress={() => router.push(`/record?id=${w.id}`)} />
          </View>
        </SafeAreaView>
      )}
      <RescheduleSheet workout={moving ? w : null} onClose={() => setMoving(false)} />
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
