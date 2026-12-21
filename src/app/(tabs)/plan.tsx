/**
 * Plan: the runner builds their own weeks. RunnX gives the block its frame
 * (phases) and the guardrails rate and explain every choice.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { UNLOCK_PATH, formatRange } from '@/domain/catalog';
import { addDays, prettyDate } from '@/domain/dates';
import { capRange, checkWeek, minutesOf, weekStatus } from '@/domain/guardrails';
import type { PhaseName, PlannedWorkout } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S } from '@/ui/theme';
import { WeekBuilder } from '@/ui/weekBuilder';

export const PHASE_COLOR: Record<PhaseName, string> = { base: '#22C55E', build: '#3B82F6', peak: '#F97316', taper: '#A855F7' };

const PHASE_LINE: Record<PhaseName, string> = {
  base: 'Base: build easy mileage and the habit. Little intensity.',
  build: 'Build: add quality sessions on top of your base.',
  peak: 'Peak: your hardest, most race-specific weeks.',
  taper: 'Taper: run less, stay sharp, arrive fresh.',
};

export default function PlanTab() {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const plan = state.plan;
  const [view, setView] = useState<'week' | 'block'>('week');
  const [weekIdx, setWeekIdx] = useState(d.current?.week.index ?? 0);
  const [moving, setMoving] = useState<PlannedWorkout | null>(null);
  if (!plan) return null;
  if (!d.canBuild) return <SimpleWeek />;

  const week = plan.weeks[weekIdx];
  const hasPrev = weekIdx > 0 && plan.workouts.some((w) => w.weekIndex === weekIdx - 1 && w.type !== 'timetrial');
  const editable = addDays(week.startDate, 6) >= d.today;

  return (
    <Screen>
      <StatusBar />
      <Txt v="h1">Your plan</Txt>
      <Txt v="body" color={C.inkSoft}>You build it. RunnX checks it against 40 running codes and tells you why.</Txt>

      <View style={{ flexDirection: 'row', backgroundColor: C.line, borderRadius: R.md, padding: 4, marginTop: S.lg }}>
        {(['week', 'block'] as const).map((v) => (
          <Pressable key={v} onPress={() => { tap(); setView(v); }} style={{ flex: 1 }}>
            <View style={{ paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: view === v ? '#fff' : 'transparent' }}>
              <Txt v="label" color={view === v ? C.ink : C.muted}>{v === 'week' ? 'Week' : 'Full block'}</Txt>
            </View>
          </Pressable>
        ))}
      </View>

      {view === 'week' ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.xl }}>
            <Pressable hitSlop={10} disabled={weekIdx === 0} onPress={() => { tap(); setWeekIdx(weekIdx - 1); }}>
              <Icon name="chevron-back-circle" size={34} color={weekIdx === 0 ? C.line : C.ink} />
            </Pressable>
            <View style={{ alignItems: 'center' }}>
              <Txt v="h2">Week {weekIdx + 1}</Txt>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 2 }}>
                <Pill text={week.phase} color={PHASE_COLOR[week.phase]} tint={PHASE_COLOR[week.phase] + '1F'} />
                {week.isRecovery && <Pill icon="leaf" text="Recovery week" color={C.success} tint={C.successTint} />}
                {week.index === d.current?.week.index && <Pill text="This week" color={C.brand} tint={C.brandTint} />}
              </View>
            </View>
            <Pressable hitSlop={10} disabled={weekIdx === plan.weeks.length - 1} onPress={() => { tap(); setWeekIdx(weekIdx + 1); }}>
              <Icon name="chevron-forward-circle" size={34} color={weekIdx === plan.weeks.length - 1 ? C.line : C.ink} />
            </Pressable>
          </View>
          <Txt v="small" color={C.muted} center style={{ marginTop: S.sm }}>
            {prettyDate(week.startDate)} – {prettyDate(addDays(week.startDate, 6))} · streak goal {week.targetRuns} runs
          </Txt>
          <Txt v="small" color={PHASE_COLOR[week.phase]} center style={{ marginTop: 2, fontFamily: F.bold }}>{PHASE_LINE[week.phase]}</Txt>

          {editable && hasPrev && (
            <View style={{ marginTop: S.md }}>
              <Button title="Copy last week" icon="copy" size="md" variant="outline" color={C.xp} onPress={() => dispatch({ type: 'copyWeek', from: weekIdx - 1, to: weekIdx })} />
            </View>
          )}

          <View style={{ marginTop: S.lg }}>
            <WeekBuilder
              input={d.checkInput}
              weekIndex={weekIdx}
              today={d.today}
              stage={d.stage}
              experience={state.runner.experience}
              preferredDays={state.goal.habit.days}
              onAdd={(date, t, range) => dispatch({ type: 'addRun', weekIndex: weekIdx, date, workoutType: t, range })}
              onFix={(f, fix) => {
                const w = state.plan?.workouts.find((x) => x.id === f.workoutId);
                if (!w) return;
                if (fix === 'remove') dispatch({ type: 'removeRun', id: w.id });
                if (fix === 'easy') dispatch({ type: 'swap', id: w.id, to: 'easy' });
                if (fix === 'shorten' && f.maxMinutes) dispatch({ type: 'resize', id: w.id, range: capRange(w.range, f.maxMinutes) });
              }}
              onRemove={(w) => dispatch({ type: 'removeRun', id: w.id })}
              onMove={setMoving}
              openable
            />
          </View>
        </>
      ) : (
        <BlockView currentWeek={d.current?.week.index ?? 0} onPickWeek={(i) => { setWeekIdx(i); setView('week'); }} />
      )}

      <SectionTitle>Learn to build</SectionTitle>
      <View style={{ gap: S.sm }}>
        <Button title="Training principles" icon="school" color={C.success} onPress={() => router.push('/principles')} />
        <Button title="Workout catalog" icon="albums" variant="outline" color="#3B82F6" onPress={() => router.push('/catalog')} />
      </View>

      <RescheduleSheet workout={moving} onClose={() => setMoving(null)} />
    </Screen>
  );
}

/** The whole block: phases across the top, the volume you've planned per week. */
function BlockView({ currentWeek, onPickWeek }: { currentWeek: number; onPickWeek: (i: number) => void }) {
  const { state } = useStore();
  const plan = state.plan!;
  const vols = plan.weeks.map((w) => plan.workouts.filter((x) => x.weekIndex === w.index && x.type !== 'timetrial').reduce((s, x) => s + minutesOf(x), 0));
  const max = Math.max(...vols, 1);
  const { checkInput } = useDerived();
  const issues = plan.weeks.map((w) => (weekStatus(checkWeek(checkInput, w.index)) === 'ready' ? 0 : 1));
  return (
    <View style={{ marginTop: S.xl }}>
      <View style={{ flexDirection: 'row', gap: 4, marginBottom: S.md }}>
        {plan.phases.map((p) => (
          <View key={p.name} style={{ flex: p.endWeek - p.startWeek + 1, backgroundColor: PHASE_COLOR[p.name], borderRadius: 10, paddingVertical: 8, alignItems: 'center' }}>
            <Txt v="label" color="#fff" style={{ fontSize: 11 }}>{p.name}</Txt>
          </View>
        ))}
      </View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 170, gap: 4 }}>
          {plan.weeks.map((w, i) => {
            const empty = vols[i] === 0;
            const h = empty ? 10 : Math.max(14, (vols[i] / max) * 140);
            const isCur = w.index === currentWeek;
            return (
              <Pressable key={w.index} style={{ flex: 1, alignItems: 'center' }} onPress={() => { tap(); onPickWeek(w.index); }}>
                {issues[i] > 0 && !empty && <Icon name="alert-circle" size={12} color={C.warn} />}
                <Rise delay={w.index * 40} style={{ width: '100%', alignItems: 'center' }}>
                  <View style={{ width: '100%', height: h, borderRadius: 6, backgroundColor: empty ? 'transparent' : PHASE_COLOR[w.phase] + (isCur ? 'FF' : 'AA'), borderWidth: empty ? 2 : isCur ? 2 : 0, borderStyle: empty ? 'dashed' : 'solid', borderColor: empty ? C.line : C.ink }} />
                </Rise>
                <Txt v="tiny" color={isCur ? C.ink : C.muted} style={{ marginTop: 4, fontSize: 10 }}>{w.index + 1}</Txt>
              </Pressable>
            );
          })}
        </View>
        <Txt v="small" color={C.muted} style={{ marginTop: S.md }}>
          Planned time per week. Dashed weeks are still empty. Tap a week to build it.
        </Txt>
      </Card>
      {state.goal.race && (
        <Txt v="small" color={C.inkSoft} center style={{ marginTop: S.md }}>
          Race day sits in week {plan.workouts.find((w) => w.type === 'timetrial')!.weekIndex + 1} · {formatRange(plan.workouts.find((w) => w.type === 'timetrial')!.range)}
        </Txt>
      )}
    </View>
  );
}

/**
 * Absolute beginners don't build a plan: a weekly run count, any days, any
 * length. Plan building unlocks on the level path.
 */
function SimpleWeek() {
  const { state } = useStore();
  const d = useDerived();
  const target = d.current?.week.targetRuns ?? state.goal.habit.runsPerWeek;
  const monday = d.current?.week.startDate ?? d.today;
  const runs = state.runs.filter((r) => r.date >= monday && r.date <= addDays(monday, 6));
  const unlock = UNLOCK_PATH[1];
  return (
    <Screen>
      <StatusBar />
      <Txt v="h1">Your week</Txt>
      <Txt v="body" color={C.inkSoft}>No plan to follow yet. Just run {target} times this week, on any days, for as long as feels good.</Txt>

      <Rise delay={80} style={{ marginTop: S.xl }}>
        <Card style={{ alignItems: 'center', paddingVertical: S.xl }}>
          <View style={{ flexDirection: 'row', gap: S.md, flexWrap: 'wrap', justifyContent: 'center' }}>
            {Array.from({ length: target }, (_, i) => {
              const r = runs[i];
              return (
                <View key={i} style={{ width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: r ? C.flame : C.bg, borderWidth: r ? 0 : 3, borderStyle: 'dashed', borderColor: C.lineDark, borderBottomWidth: r ? 5 : 3, borderBottomColor: r ? C.flameDeep : C.lineDark }}>
                  {r ? <Icon name="checkmark" size={34} color="#fff" /> : <Txt v="h2" color={C.muted}>{i + 1}</Txt>}
                </View>
              );
            })}
          </View>
          <Txt v="h2" style={{ marginTop: S.lg }}>{Math.min(runs.length, target)} of {target} runs</Txt>
          <Txt v="small" color={C.inkSoft} center>
            {runs.length >= target ? 'Week kept! Any extra run is a bonus.' : 'Every run counts: 10 minutes or an hour.'}
          </Txt>
        </Card>
      </Rise>

      {runs.length > 0 && (
        <>
          <SectionTitle>This week's runs</SectionTitle>
          <View style={{ gap: S.sm }}>
            {runs.map((r) => (
              <Card key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
                <Icon name="footsteps" size={22} color={C.flame} />
                <Txt v="h3" style={{ flex: 1 }}>{prettyDate(r.date)}</Txt>
                <Txt v="small" color={C.inkSoft}>{r.durationMin} min · {r.distanceKm} km</Txt>
              </Card>
            ))}
          </View>
        </>
      )}

      <SectionTitle>Two safety rules</SectionTitle>
      <View style={{ gap: S.sm }}>
        <Card color={C.warnTint} border="#FCD9A0" style={{ flexDirection: 'row', gap: S.md }}>
          <Icon name="resize" size={22} color="#B45309" />
          <Txt v="small" color="#92400E" style={{ flex: 1, fontFamily: F.bold }}>Keep each run within about 10% of your longest run in the last month. Big jumps are what cause injuries.</Txt>
        </Card>
        <Card color={C.shieldTint} border="#B8E6FC" style={{ flexDirection: 'row', gap: S.md }}>
          <Icon name="bandage" size={22} color={C.shield} />
          <Txt v="small" color="#0369A1" style={{ flex: 1, fontFamily: F.bold }}>If something hurts enough to change how you run, stop. Use the injury pause; your streak is safe.</Txt>
        </Card>
      </View>

      <SectionTitle>Next unlock</SectionTitle>
      <Card color={C.xpTint} border="#D6D0FF" style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Icon name="lock-closed" size={26} color={C.xp} />
        <View style={{ flex: 1 }}>
          <Txt v="h3">{unlock.title}</Txt>
          <Txt v="small" color={C.inkSoft}>Level {unlock.level} and {unlock.keptWeeks} kept weeks. You're on level {d.level.level} with {d.keptTotal}.</Txt>
        </View>
      </Card>
      <View style={{ marginTop: S.md }}>
        <Button title="Training principles" icon="school" variant="outline" color={C.success} onPress={() => router.push('/principles')} />
      </View>
    </Screen>
  );
}
