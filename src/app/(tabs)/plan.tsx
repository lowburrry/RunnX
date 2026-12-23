/**
 * Plan: the runner builds their own weeks. RunnX gives the block its frame
 * (phases) and the guardrails rate and explain every choice.
 */
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { PHASES, inBlock, weekFocus } from '@/domain/blockEngine';
import { CATALOG, UNLOCK_PATH, formatRange, unlockText } from '@/domain/catalog';
import { DAY_LETTER, addDays, daysBetween, fromISO, mondayOf, prettyDate, toISO } from '@/domain/dates';
import { capRange } from '@/domain/guardrails';
import type { PlannedWorkout } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { BlockIdeas, useBlock, useBlockWeeks } from '@/ui/blockIdeas';
import { BlockView } from '@/ui/blockView';
import { Screen, StatusBar } from '@/ui/chrome';
import { TypeBadge } from '@/ui/graphics';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { RuleInfo } from '@/ui/ruleInfo';
import { C, F, R, S } from '@/ui/theme';
import { WeekBuilder } from '@/ui/weekBuilder';

export default function PlanTab() {
  const { view: requested } = useLocalSearchParams<{ view?: string }>();
  const { state, dispatch } = useStore();
  const d = useDerived();
  const { block, easyOnly } = useBlock();
  const view = requested === 'month' || requested === 'block' ? requested : 'week';
  const { ideas } = useBlockWeeks(view === 'week' ? block : null);
  const plan = state.plan;
  const [pickedWeek, setWeekIdx] = useState<number>();
  const [moving, setMoving] = useState<PlannedWorkout | null>(null);
  const hasBlock = !!block;
  useFocusEffect(useCallback(() => {
    if (view === 'month') dispatch({ type: 'completeQuest', id: 'calendar' });
    if (view === 'block' && hasBlock) dispatch({ type: 'completeQuest', id: 'block' });
  }, [dispatch, view, hasBlock]));
  if (!plan) return null;

  const weekIdx = Math.min(pickedWeek ?? d.current?.week.index ?? 0, plan.weeks.length - 1);
  const week = plan.weeks[weekIdx];
  const phase = inBlock(block, weekIdx) ? PHASES[week.phase] : null;
  const openWeek = (i: number) => {
    setWeekIdx(i);
    router.setParams({ view: 'week' });
  };
  // Copying only fills days that are still ahead, and leaves finished runs alone.
  const inWeek = plan.workouts.filter((w) => w.weekIndex === weekIdx && w.type !== 'timetrial');
  const copies = plan.workouts
    .filter((w) => w.weekIndex === weekIdx - 1 && w.type !== 'timetrial')
    .map((w) => ({ w, date: addDays(week.startDate, daysBetween(plan.weeks[weekIdx - 1].startDate, w.date)) }))
    .filter(({ date }) => date >= d.today && !inWeek.some((x) => x.date === date && x.finishedRunId));
  const copyLastWeek = () => {
    if (week.startDate > d.today) {
      dispatch({ type: 'copyWeek', from: weekIdx - 1, to: weekIdx });
      return;
    }
    for (const x of inWeek) if (x.date >= d.today && !x.finishedRunId) dispatch({ type: 'removeRun', id: x.id });
    for (const { w, date } of copies) {
      const variant = w.variantId ? { id: w.variantId, name: w.title, summary: w.purpose, steps: w.steps, xpMultiplier: w.xpMultiplier ?? 1 } : undefined;
      dispatch({ type: 'addRun', weekIndex: weekIdx, date, workoutType: w.type, range: w.range, variant });
    }
  };

  return (
    <Screen key={view}>
      <StatusBar />
      <Txt v="h1">Your plan</Txt>
      <Txt v="body" color={C.inkSoft}>{d.canBuild ? 'You build it. RunnX checks it and tells you why. Nothing here is set in stone: move or change any run, any week.' : 'Run on the days that work for you. A challenge is there if you want something to aim for.'}</Txt>

      <View style={{ flexDirection: 'row', backgroundColor: C.line, borderRadius: R.md, padding: 4, marginTop: S.lg }}>
        {(['week', 'month', 'block'] as const).map((v) => (
          <Pressable key={v} onPress={() => { tap(); router.setParams({ view: v }); }} style={{ flex: 1 }} accessibilityRole="button" accessibilityState={{ selected: view === v }}>
            <View style={{ paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: view === v ? '#fff' : 'transparent' }}>
              <Txt v="label" color={view === v ? C.ink : C.muted}>{v === 'week' ? 'Week' : v === 'month' ? 'Month' : 'Full block'}</Txt>
            </View>
          </Pressable>
        ))}
      </View>

      {view === 'week' && !d.canBuild && !block ? <SimpleWeek /> : view === 'week' ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: S.xl }}>
            <Pressable hitSlop={10} disabled={weekIdx === 0} onPress={() => { tap(); setWeekIdx(weekIdx - 1); }}>
              <Icon name="chevron-back-circle" size={34} color={weekIdx === 0 ? C.line : C.ink} />
            </Pressable>
            <View style={{ alignItems: 'center' }}>
              <Txt v="h2">Week {phase && block ? weekIdx - block.start + 1 : weekIdx + 1}</Txt>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 2 }}>
                {phase && <Pill text={phase.label} color={phase.color} tint={phase.color + '1F'} />}
                {phase && week.isRecovery && <Pill icon="leaf" text="Lighter week" color={C.success} tint={C.successTint} />}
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
          {phase && block && (
            <Txt v="small" color={phase.color} center style={{ fontFamily: F.bold, marginTop: 2 }}>{weekFocus(block, weekIdx, easyOnly)}</Txt>
          )}

          {d.canBuild && copies.length > 0 && (
            <View style={{ marginTop: S.md }}>
              <Button title="Copy last week" icon="copy" size="md" variant="outline" color={C.xp} onPress={copyLastWeek} />
            </View>
          )}

          {phase && block && addDays(week.startDate, 6) >= d.today && (
            <View style={{ marginTop: S.lg }}>
              <BlockIdeas key={weekIdx} block={block} weekIndex={weekIdx} ideas={ideas.get(weekIdx) ?? []} row />
            </View>
          )}
          {d.canBuild ? <View style={{ marginTop: S.lg }}>
            <WeekBuilder
              input={d.checkInput}
              weekIndex={weekIdx}
              today={d.today}
              stage={d.stage}
              sizing={d.sizing}
              custom={state.customWorkouts}
              preferredDays={state.goal.habit.days}
              onAdd={(date, t, range, variant) => dispatch({ type: 'addRun', weekIndex: weekIdx, date, workoutType: t, range, variant })}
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
          </View> : (
            <WeekOverview weekIndex={weekIdx} />
          )}
        </>
      ) : view === 'month' ? (
        <MonthView onPickWeek={openWeek} />
      ) : (
        <BlockView onOpenWeek={openWeek} />
      )}

      {d.canBuild && <>
        <SectionTitle>Learn to build</SectionTitle>
        <Button title="Workout catalog" icon="albums" color="#3B82F6" onPress={() => router.push('/catalog')} />
      </>}

      <RescheduleSheet workout={moving} onClose={() => setMoving(null)} />
    </Screen>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A month at a glance: past runs done and missed, and what's coming. Tap a day to see it. */
function MonthView({ onPickWeek }: { onPickWeek: (i: number) => void }) {
  const { state } = useStore();
  const d = useDerived();
  const plan = state.plan!;
  const now = fromISO(d.today);
  const [cursor, setCursor] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(d.today);
  const first = toISO(new Date(cursor.y, cursor.m, 1));
  const gridStart = mondayOf(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const rows = cells[35].slice(0, 7) === first.slice(0, 7) ? 6 : 5;
  const shift = (n: number) => {
    tap();
    const dt = new Date(cursor.y, cursor.m + n, 1);
    setCursor({ y: dt.getFullYear(), m: dt.getMonth() });
  };
  const dayWorkouts = plan.workouts.filter((w) => w.date === selected);
  const unfinished = dayWorkouts.find((w) => !w.finishedRunId);
  const dayRuns = state.runs.filter((r) => r.date === selected && !plan.workouts.some((w) => w.finishedRunId === r.id));
  const weekOfSelected = plan.weeks.find((w) => selected >= w.startDate && selected <= addDays(w.startDate, 6));

  return (
    <View style={{ marginTop: S.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: S.md }}>
        <Pressable hitSlop={10} onPress={() => shift(-1)}>
          <Icon name="chevron-back-circle" size={34} color={C.ink} />
        </Pressable>
        <Txt v="h2">{MONTHS[cursor.m]} {cursor.y}</Txt>
        <Pressable hitSlop={10} onPress={() => shift(1)}>
          <Icon name="chevron-forward-circle" size={34} color={C.ink} />
        </Pressable>
      </View>
      <Card style={{ padding: S.md }}>
        <View style={{ flexDirection: 'row' }}>
          {DAY_LETTER.map((l, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', paddingBottom: 6 }}>
              <Txt v="tiny" color={C.muted}>{l}</Txt>
            </View>
          ))}
        </View>
        {Array.from({ length: rows }, (_, row) => (
          <View key={row} style={{ flexDirection: 'row' }}>
            {cells.slice(row * 7, row * 7 + 7).map((date) => {
              const inMonth = date.slice(0, 7) === first.slice(0, 7);
              const ws = plan.workouts.filter((w) => w.date === date);
              const ran = state.runs.some((r) => r.date === date);
              const past = date < d.today;
              const done = ws.some((w) => w.finishedRunId) || ran;
              const missed = past && !done && ws.some((w) => w.type !== 'timetrial');
              const isSel = date === selected;
              const isToday = date === d.today;
              return (
                <Pressable key={date} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }} onPress={() => { tap(); setSelected(date); }} accessibilityRole="button" accessibilityLabel={prettyDate(date)} accessibilityState={{ selected: isSel }}>
                  <View style={{ width: 38, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: isSel ? C.ink : isToday ? C.brandTint : 'transparent', opacity: inMonth ? 1 : 0.35 }}>
                    <Txt v="small" color={isSel ? '#fff' : isToday ? C.brand : C.ink} style={{ fontFamily: F.bold }}>{Number(date.slice(8))}</Txt>
                    <View style={{ flexDirection: 'row', gap: 2, height: 9, alignItems: 'center' }}>
                      {done ? (
                        <Icon name="checkmark-circle" size={9} color={isSel ? '#fff' : C.success} />
                      ) : (
                        ws.slice(0, 2).map((w) => <View key={w.id} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: missed ? C.lineDark : CATALOG[w.type].color }} />)
                      )}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, marginTop: S.sm, justifyContent: 'center' }}>
          <Legend dot={C.success} text="Done" icon="checkmark-circle" />
          <Legend dot="#3B82F6" text="Planned" />
          <Legend dot={C.lineDark} text="Missed" />
        </View>
      </Card>

      <View style={{ marginTop: S.lg, gap: S.sm }}>
        <Txt v="label" color={C.muted}>{prettyDate(selected)}{selected === d.today ? ' · today' : ''}</Txt>
        {dayWorkouts.length === 0 && dayRuns.length === 0 && <Txt v="small" color={C.muted}>Rest day.</Txt>}
        {dayWorkouts.map((w) => {
          const run = state.runs.find((r) => r.id === w.finishedRunId);
          return (
            <Card key={w.id} onPress={() => router.push(run ? `/run/${run.id}` : `/workout/${w.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
              <TypeBadge type={w.type} size={36} />
              <View style={{ flex: 1 }}>
                <Txt v="h3" style={{ fontSize: 15 }}>{w.title}</Txt>
                <Txt v="tiny" color={C.muted}>{run ? `Done · ${run.distanceKm} km · ${run.durationMin} min` : formatRange(w.range)}</Txt>
              </View>
              <Icon name={run ? 'checkmark-circle' : 'chevron-forward'} size={20} color={run ? C.success : C.muted} />
            </Card>
          );
        })}
        {dayRuns.map((r) => (
          <Card key={r.id} onPress={() => router.push(`/run/${r.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
            <Icon name="footsteps" size={22} color={C.flame} />
            <Txt v="h3" style={{ flex: 1, fontSize: 15 }}>Extra run</Txt>
            <Txt v="small" color={C.inkSoft}>{r.distanceKm} km · {r.durationMin} min</Txt>
          </Card>
        ))}
        {selected <= d.today && selected >= addDays(d.today, -14) && (
          <Button title="Log a run" icon="create" size="md" variant="outline" color={C.success} onPress={() => router.push({ pathname: '/log', params: { date: selected, ...(unfinished ? { workoutId: unfinished.id } : {}) } })} />
        )}
        {weekOfSelected && addDays(weekOfSelected.startDate, 6) >= d.today && (d.canBuild || state.goal.race) && (
          <Button title={`Edit week ${weekOfSelected.index + 1}`} icon="create" size="md" variant="outline" color="#3B82F6" onPress={() => onPickWeek(weekOfSelected.index)} />
        )}
      </View>
    </View>
  );
}

function Legend({ dot, text, icon }: { dot: string; text: string; icon?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {icon ? <Icon name={icon} size={11} color={dot} /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />}
      <Txt v="tiny" color={C.muted}>{text}</Txt>
    </View>
  );
}

function WeekOverview({ weekIndex }: { weekIndex: number }) {
  const { state } = useStore();
  const workouts = state.plan!.workouts.filter((w) => w.weekIndex === weekIndex);
  return (
    <View style={{ gap: S.sm }}>
      <SectionTitle>In this week</SectionTitle>
      {workouts.length === 0 && <Txt v="small" color={C.muted}>No runs planned. Add an idea, or head out when you feel like it.</Txt>}
      {workouts.map((w) => (
        <Card key={w.id} onPress={() => router.push(`/workout/${w.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <TypeBadge type={w.type} size={36} />
          <View style={{ flex: 1 }}>
            <Txt v="h3">{w.title}</Txt>
            <Txt v="small" color={C.muted}>{prettyDate(w.date)} · {formatRange(w.range)}</Txt>
          </View>
          <Icon name="chevron-forward" size={18} color={C.muted} />
        </Card>
      ))}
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
    <View style={{ marginTop: S.lg }}>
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
          <SectionTitle>This week’s runs</SectionTitle>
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
          <RuleInfo id="B1" color="#B45309" />
        </Card>
        <Card color={C.shieldTint} border="#B8E6FC" style={{ flexDirection: 'row', gap: S.md }}>
          <Icon name="bandage" size={22} color={C.shield} />
          <Txt v="small" color="#0369A1" style={{ flex: 1, fontFamily: F.bold }}>If something hurts enough to change how you run, stop. Use the injury pause; your streak is safe.</Txt>
          <RuleInfo id="F1" color={C.shield} />
        </Card>
      </View>

      <SectionTitle>Next unlock</SectionTitle>
      <Card color={C.xpTint} border="#D6D0FF" style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Icon name="lock-closed" size={26} color={C.xp} />
        <View style={{ flex: 1 }}>
          <Txt v="h3">{unlock.title}</Txt>
          <Txt v="small" color={C.inkSoft}>{unlockText(unlock)}. You’re on level {d.level.level}.</Txt>
        </View>
      </Card>
    </View>
  );
}
