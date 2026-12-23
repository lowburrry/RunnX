/**
 * The week builder: runners place their own runs, and the codebook rates
 * each choice and explains itself. Absolute codes can't be broken: those
 * choices are locked and flagged runs get one-tap fixes. Guidelines warn,
 * tips teach. Used in onboarding and on the Plan tab.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CATALOG, REST_COLOR, formatRange } from '@/domain/catalog';
import { DAY_LONG, DAY_SHORT, addDays, weekday } from '@/domain/dates';
import { checkWeek, safeRange, sizingFor, typesFor, weekStatus, type CheckInput, type Finding, type Fix, type Tier } from '@/domain/guardrails';
import { timeFor } from '@/domain/habitEngine';
import { defaultRange, type Sizing, type VariantPick } from '@/domain/planEngine';
import type { FinishedRun, Goal, PlannedWorkout, Range, TimeSlot, WorkoutType } from '@/domain/types';
import { LOAD_LABELS, variantsFor } from '@/domain/workoutLibrary';
import { isRangeRun, judgeOnDay, longestAllowed, ofOwn, ofVariant, pickOf, rootId, standardSession, type Session } from '@/domain/workoutTweaks';

import { Sheet } from './chrome';
import { TypeBadge } from './graphics';
import { Button, Card, Icon, Pill, Rise, Txt, tap } from './kit';
import { ChoiceRow, VERDICT_RANK } from './reschedule';
import { RuleSheet, TIER_STYLE } from './ruleInfo';
import { C, F, R, S } from './theme';
import { WeekAfter, WeekDistance } from './weekDistance';
import { VerdictNote, WorkoutEditor, timeText } from './workoutEditor';

export const SLOTS: { id: TimeSlot; label: string; at: string; icon: string }[] = [
  { id: 'morning', label: 'Morning', at: '7am', icon: 'partly-sunny' },
  { id: 'lunch', label: 'Lunch', at: '12pm', icon: 'sunny' },
  { id: 'evening', label: 'After work', at: '6pm', icon: 'moon' },
];
export const slotOf = (id: TimeSlot) => SLOTS.find((s) => s.id === id) ?? SLOTS[2];

const MAX_DAYS = 6;

/** Run days, each with its own time slot: set one time for all, then change any single day. */
export function DaySlotPicker({ habit, onChange }: { habit: Goal['habit']; onChange: (patch: Partial<Pick<Goal['habit'], 'days' | 'time' | 'times'>>) => void }) {
  const days = [...habit.days].sort((x, y) => x - y);
  const full = days.length >= MAX_DAYS;
  const shared = days.every((d) => timeFor(habit, d) === timeFor(habit, days[0])) ? timeFor(habit, days[0]) : null;

  const toggle = (d: number) => {
    if (days.includes(d)) {
      tap();
      onChange({ days: days.filter((x) => x !== d), times: Object.fromEntries(Object.entries(habit.times ?? {}).filter(([k]) => Number(k) !== d)) });
    } else if (full) tap('error');
    else {
      tap();
      onChange({ days: [...days, d].sort((x, y) => x - y) });
    }
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {DAY_SHORT.map((label, d) => {
          const on = days.includes(d);
          return (
            <Pressable key={label} style={{ flex: 1 }} onPress={() => toggle(d)} accessibilityRole="checkbox" accessibilityLabel={DAY_LONG[d]} accessibilityState={{ checked: on, disabled: full && !on }}>
              <View style={{ height: 50, borderRadius: R.tile, borderWidth: 2, borderBottomWidth: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.brand : '#fff', borderColor: on ? C.brandDark : C.line, opacity: full && !on ? 0.5 : 1 }}>
                <Txt v="h3" color={on ? '#fff' : C.inkSoft} style={{ fontSize: 14 }}>{label}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
      {full && <Txt v="small" color={C.muted} style={{ marginTop: S.sm }}>Six is the most. Keep one day for rest.</Txt>}

      {days.length > 0 && (
        <Rise style={{ marginTop: S.xl }}>
          <Txt v="label" color={C.muted} style={{ marginBottom: S.sm }}>{days.length > 1 ? 'When? Same time for all' : 'When?'}</Txt>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            {SLOTS.map((s) => {
              const on = shared === s.id;
              return (
                <Pressable key={s.id} style={{ flex: 1 }} onPress={() => { tap(); onChange({ time: s.id, times: {} }); }} accessibilityRole="radio" accessibilityLabel={days.length > 1 ? `${s.label} for all days` : s.label} accessibilityState={{ checked: on }}>
                  <View style={{ alignItems: 'center', gap: 2, paddingVertical: S.md, borderRadius: R.md, borderWidth: 2, borderBottomWidth: 4, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brandTint : '#fff' }}>
                    <Icon name={s.icon} size={22} color={on ? C.brand : C.muted} />
                    <Txt v="h3" color={on ? C.brandDark : C.ink} style={{ fontSize: 15 }}>{s.label}</Txt>
                    <Txt v="tiny" color={C.muted}>{s.at}</Txt>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Rise>
      )}

      {days.length > 1 && (
        <Rise delay={60} style={{ marginTop: S.xl }}>
          <Txt v="label" color={C.muted} style={{ marginBottom: S.sm }}>Or change one day</Txt>
          <View style={{ gap: S.sm }}>
            {days.map((d) => (
              <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                <Txt v="h3" style={{ width: 40, fontSize: 15 }}>{DAY_SHORT[d]}</Txt>
                <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.line, borderRadius: R.md, padding: 4 }}>
                  {SLOTS.map((s) => {
                    const on = timeFor(habit, d) === s.id;
                    return (
                      <Pressable key={s.id} style={{ flex: 1 }} onPress={() => { tap(); onChange({ times: { ...habit.times, [d]: s.id } }); }} accessibilityRole="radio" accessibilityLabel={`${DAY_LONG[d]}: ${s.label}`} accessibilityState={{ checked: on }}>
                        <View style={{ paddingVertical: 10, borderRadius: R.chip, alignItems: 'center', backgroundColor: on ? '#fff' : 'transparent' }}>
                          <Txt v="small" color={on ? C.brand : C.inkSoft} style={{ fontFamily: on ? F.black : F.bold }}>{s.label}</Txt>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        </Rise>
      )}
    </View>
  );
}

export interface WeekBuilderProps {
  input: CheckInput;
  weekIndex: number;
  today: string;
  stage: number;
  sizing: Sizing;
  /** Weekdays (0 = Monday) the runner said they can run. */
  preferredDays?: number[];
  /** The runner's own workouts, offered next to the catalog's. */
  custom?: (VariantPick & { type: WorkoutType })[];
  onAdd: (date: string, type: WorkoutType, range: Range, variant?: VariantPick) => void;
  /** Applies a fix offered for a broken absolute code. */
  onFix?: (f: Finding, fix: Fix) => void;
  onRemove?: (w: PlannedWorkout) => void;
  onMove?: (w: PlannedWorkout) => void;
  /** Open a workout's detail; off in onboarding. */
  openable?: boolean;
}

export function WeekBuilder(p: WeekBuilderProps) {
  const [adding, setAdding] = useState<string | null>(null);
  const plan = p.input.plan;
  const week = plan.weeks[p.weekIndex];
  const workouts = plan.workouts.filter((w) => w.weekIndex === p.weekIndex);
  const findings = checkWeek(p.input, p.weekIndex);
  const weekOver = addDays(week.startDate, 6) < p.today;
  const anyDay = !p.preferredDays?.length;

  return (
    <View style={{ gap: S.lg }}>
      <WeekDistance input={p.input} weekIndex={p.weekIndex} over={weekOver} />
      <View style={{ gap: S.sm }}>
        {DAY_SHORT.map((day, i) => {
          const date = addDays(week.startDate, i);
          const ws = workouts.filter((w) => w.date === date);
          const extra = (p.input.runs ?? []).filter((r) => r.date === date && !plan.workouts.some((w) => w.finishedRunId === r.id));
          const past = date < p.today;
          const preferred = p.preferredDays?.includes(i);
          return (
            <Rise key={`${p.weekIndex}-${i}`} delay={i * 30}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <View style={{ width: 42, alignItems: 'center', opacity: past ? 0.5 : 1 }}>
                  <Txt v="label" color={date === p.today ? C.brand : C.muted}>{day}</Txt>
                  <Txt v="h3" color={date === p.today ? C.brand : C.ink}>{Number(date.slice(8))}</Txt>
                </View>
                <View style={{ flex: 1, gap: S.sm }}>
                  {ws.map((w) => (
                    <BuiltRun key={w.id} w={w} past={past} flagged={findings.some((f) => f.workoutId === w.id)} openable={p.openable} fixed={w.type === 'timetrial' && w.date === p.input.goal.race?.date} onRemove={p.onRemove} onMove={p.onMove} />
                  ))}
                  {extra.map((r) => <ExtraRun key={r.id} run={r} openable={p.openable} />)}
                  {!past && ws.length === 0 && (
                    <Pressable onPress={() => { tap(); setAdding(date); }}>
                      {({ pressed }) => (
                        <View style={{ height: 52, borderRadius: R.md, borderWidth: 2, borderStyle: 'dashed', borderColor: pressed ? C.brand : preferred ? '#FFC2A6' : C.line, backgroundColor: pressed ? C.brandTint : 'transparent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.md, gap: S.sm }}>
                          <Icon name="add-circle" size={22} color={preferred ? C.brand : C.lineDark} />
                          <Txt v="small" color={preferred ? C.brand : REST_COLOR} style={{ fontFamily: F.bold }}>{preferred || anyDay ? 'Add a run' : 'Rest · tap to add a run'}</Txt>
                        </View>
                      )}
                    </Pressable>
                  )}
                  {past && ws.length === 0 && extra.length === 0 && (
                    <View accessibilityState={{ disabled: true }} style={{ height: 44, borderRadius: R.md, backgroundColor: weekOver ? 'transparent' : C.line, opacity: weekOver ? 1 : 0.6, flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingHorizontal: S.md }}>
                      {!weekOver && <Icon name="lock-closed" size={15} color={C.inkSoft} />}
                      <Txt v="small" color={weekOver ? REST_COLOR : C.inkSoft}>{weekOver ? 'Rest' : 'Already past'}</Txt>
                    </View>
                  )}
                </View>
              </View>
            </Rise>
          );
        })}
      </View>

      <Guardrails findings={findings} empty={workouts.length === 0} onFix={p.onFix} />

      <AddSheet key={adding ?? 'closed'} {...p} date={adding} onClose={() => setAdding(null)} />
    </View>
  );
}

/** A run outside the plan, on the day it was run. */
function ExtraRun({ run, openable }: { run: FinishedRun; openable?: boolean }) {
  return (
    <Card onPress={openable ? () => router.push(`/run/${run.id}`) : undefined} color={C.successTint} border="#BBF0CF" style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: 10, paddingHorizontal: S.md }}>
      <TypeBadge type={run.isRace ? 'timetrial' : run.kind ?? 'easy'} size={34} />
      <View style={{ flex: 1 }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{run.isRace ? 'Race' : run.kind ? CATALOG[run.kind].label : 'Run'}</Txt>
        <Txt v="tiny" color={C.muted}>{run.distanceKm ? `${run.distanceKm} km` : `${Math.round(run.durationMin)} min`} · extra run</Txt>
      </View>
      <Icon name="checkmark-circle" size={24} color={C.success} />
    </Card>
  );
}

/** `fixed` is the race itself, which moves with the goal instead. */
function BuiltRun({ w, past, flagged, openable, fixed, onRemove, onMove }: { w: PlannedWorkout; past: boolean; flagged: boolean; openable?: boolean; fixed: boolean; onRemove?: (w: PlannedWorkout) => void; onMove?: (w: PlannedWorkout) => void }) {
  const done = !!w.finishedRunId;
  return (
    <Card
      onPress={openable ? () => router.push(`/workout/${w.id}`) : undefined}
      border={done ? '#BBF0CF' : flagged ? '#FCD9A0' : C.line}
      color={done ? C.successTint : flagged ? '#FFFBF2' : '#fff'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: 10, paddingHorizontal: S.md, opacity: past && !done ? 0.55 : 1 }}>
      <TypeBadge type={w.type} size={34} />
      <View style={{ flex: 1 }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{w.title}</Txt>
        <Txt v="tiny" color={C.muted}>
          {formatRange(w.range)}
          {w.movedFrom ? ' · moved' : ''}
        </Txt>
      </View>
      {flagged && <Icon name="alert-circle" size={20} color={C.warn} />}
      {done ? (
        <Icon name="checkmark-circle" size={24} color={C.success} />
      ) : past ? (
        <Icon name="close-circle" size={22} color={C.muted} />
      ) : (
        <View style={{ flexDirection: 'row', gap: S.md }}>
          {w.syncStatus === 'sent' && <Icon name="watch" size={16} color={C.muted} />}
          {onMove && !fixed && (
            <Pressable hitSlop={8} onPress={() => { tap(); onMove(w); }} accessibilityLabel="Move to another day">
              <Icon name="calendar-outline" size={21} color={C.xp} />
            </Pressable>
          )}
          {onRemove && !fixed && (
            <Pressable hitSlop={8} onPress={() => { tap(); onRemove(w); }} accessibilityLabel="Remove">
              <Icon name="trash-outline" size={20} color={C.muted} />
            </Pressable>
          )}
        </View>
      )}
    </Card>
  );
}

export const SEV: Record<Tier, { icon: string; color: string; bg: string; border: string; label: string }> = TIER_STYLE;

const FIX_LABEL: Record<Fix, { title: string; icon: string }> = {
  remove: { title: 'Remove it', icon: 'trash-outline' },
  easy: { title: 'Make it easy', icon: 'leaf' },
  shorten: { title: 'Shorten it', icon: 'contract' },
};

const STATUS = {
  ready: { icon: 'shield-checkmark', color: C.successDark, bg: C.successTint, border: '#BBF0CF', text: 'Every safety rule holds. This week can be saved.' },
  needs: { icon: 'construct', color: '#B45309', bg: C.warnTint, border: '#FCD9A0', text: 'Almost there: this week still needs something.' },
  broken: { icon: 'ban', color: '#B91C1C', bg: '#FEECEC', border: '#FBC4C4', text: 'Something here breaks a safety rule. Use a fix below.' },
};

/** What the rules say about this week. Tap any to see why and how. */
export function Guardrails({ findings, empty, onFix }: { findings: Finding[]; empty: boolean; onFix?: (f: Finding, fix: Fix) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  if (empty) {
    return (
      <Card color={C.xpTint} border="#D6D0FF" style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <Icon name="construct" size={24} color={C.xp} />
        <Txt v="small" color={C.xp} style={{ flex: 1, fontFamily: F.bold }}>Tap a day to add a run. RunnX checks each choice as you go and tells you why.</Txt>
      </Card>
    );
  }
  const st = STATUS[weekStatus(findings)];
  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center', backgroundColor: st.bg, borderColor: st.border, borderWidth: 2, borderRadius: R.md, padding: S.md }}>
        <Icon name={st.icon} size={24} color={st.color} />
        <Txt v="small" color={st.color} style={{ flex: 1, fontFamily: F.bold }}>{findings.length === 0 ? 'A well-balanced week. Nicely built.' : st.text}</Txt>
      </View>
      {findings.map((f, i) => {
        const s = SEV[f.tier];
        return (
          <Pressable key={i} onPress={() => { tap(); setOpen(f.ruleId); }}>
            <View style={{ backgroundColor: s.bg, borderColor: s.border, borderWidth: 2, borderRadius: R.md, padding: S.md, gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'flex-start' }}>
                <Icon name={s.icon} size={20} color={s.color} />
                <View style={{ flex: 1 }}>
                  <Txt v="tiny" color={s.color}>{s.label.toUpperCase()}{f.kind === 'missing' ? ' · STILL NEEDED' : ''}</Txt>
                  <Txt v="small" color={s.color} style={{ fontFamily: F.bold }}>{f.message}</Txt>
                </View>
                <Icon name="information-circle-outline" size={18} color={s.color} />
              </View>
              {onFix && f.tier === 'absolute' && f.kind === 'limit' && f.fixes && f.workoutId && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginLeft: 28, marginTop: 4 }}>
                  {f.fixes.map((fx) => (
                    <Pressable key={fx} onPress={() => { tap('success'); onFix(f, fx); }}>
                      {({ pressed }) => (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: pressed ? s.border : '#fff', borderWidth: 2, borderColor: s.border }}>
                          <Icon name={FIX_LABEL[fx].icon} size={14} color={s.color} />
                          <Txt v="tiny" color={s.color} style={{ fontFamily: F.black }}>
                            {fx === 'shorten' && f.maxText ? `Shorten to ${f.maxText}` : FIX_LABEL[fx].title}
                          </Txt>
                        </View>
                      )}
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </Pressable>
        );
      })}
      <RuleSheet id={open} onClose={() => setOpen(null)} />
    </View>
  );
}

/** Adding a run: pick the kind, then the session and how far, all checked live. */
function AddSheet(p: WeekBuilderProps & { date: string | null; onClose: () => void }) {
  const [type, setType] = useState<WorkoutType | null>(null);
  const [range, setRange] = useState<Range | null>(null);
  /** A library, own or tweaked session; null is the standard one. */
  const [chosen, setChosen] = useState<Session | null>(null);
  const [mineNow, setMineNow] = useState<Session | null>(null);
  const [editing, setEditing] = useState(false);
  const goal = p.input.goal;
  const date = p.date;
  const options = useMemo(() => {
    if (!date) return [];
    const sizing = sizingFor(p.input, p.weekIndex, p.sizing);
    return typesFor(p.stage, sizing.experience)
      .map((t) => {
        const r = safeRange(p.input, p.weekIndex, date, defaultRange(t, sizing, goal));
        return { t, range: r, ...judgeOnDay(p.input, p.weekIndex, date, standardSession(t, r)) };
      })
      .sort((a, b) => VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict]);
  }, [date, p.stage, p.sizing, p.input, p.weekIndex, goal]);

  if (!date) return <Sheet visible={false} onClose={p.onClose}>{null}</Sheet>;
  const dayIdx = weekday(date);

  if (!type || !range) {
    return (
      <Sheet visible onClose={p.onClose} title={`Add a run on ${DAY_LONG[dayIdx]}`}>
        <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: S.sm }}>
          {options.map((o) => (
            <ChoiceRow
              key={o.t}
              label={`${CATALOG[o.t].label} · ${formatRange(o.range)}`}
              reason={o.reason || CATALOG[o.t].purpose}
              verdict={o.verdict}
              leading={<TypeBadge type={o.t} size={36} />}
              onPress={() => { tap(); setType(o.t); setRange(o.range); }}
            />
          ))}
        </ScrollView>
      </Sheet>
    );
  }

  const library = variantsFor(type);
  const mine = (p.custom ?? []).filter((c) => c.type === type).map(ofOwn);
  const session = chosen ?? standardSession(type, range);
  const judge = (s: Session) => judgeOnDay(p.input, p.weekIndex, date, s);
  const judged = judge(session);
  const byRange = isRangeRun(type, session.steps);
  const groups = ([1, 2, 3, 4, 5] as const).map((load) => ({ load, items: library.filter((x) => x.load === load) })).filter((g) => g.items.length > 0);
  const choose = (s: Session | null) => { tap(); setChosen(s); };

  if (editing) {
    const root = rootId(session.variantId);
    const original = [...library.map(ofVariant), ...mine].find((x) => x.variantId === root) ?? standardSession(type, range);
    return (
      <Sheet visible onClose={p.onClose}>
        <WorkoutEditor
          session={session}
          original={original}
          judge={judge}
          maxMinutes={longestAllowed(p.input, p.weekIndex, date)}
          canKeep={p.openable}
          saveLabel="Use this version"
          onBack={() => setEditing(false)}
          onSave={(s) => {
            const changed = s !== original;
            setChosen(changed || s.variantId ? s : null);
            setMineNow(changed ? s : null);
            setEditing(false);
          }}
        />
      </Sheet>
    );
  }

  return (
    <Sheet visible onClose={p.onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.md }}>
        <Pressable hitSlop={10} onPress={() => { tap(); setType(null); setRange(null); setChosen(null); setMineNow(null); }} accessibilityRole="button" accessibilityLabel="Back">
          <Icon name="arrow-back" size={24} color={C.muted} />
        </Pressable>
        <TypeBadge type={type} size={34} />
        <View style={{ flex: 1 }}>
          <Txt v="h2">{CATALOG[type].label}</Txt>
          <Txt v="tiny" color={C.muted}>{DAY_LONG[dayIdx]}</Txt>
        </View>
      </View>
      <ScrollView style={{ maxHeight: 400 }} contentContainerStyle={{ gap: S.md }}>
        <View>
          <Txt v="label" color={C.muted} style={{ marginBottom: S.sm }}>{byRange ? 'How far' : 'Total time'}</Txt>
          <Txt v="h2">{chosen ? timeText(session) : formatRange(range)}</Txt>
          <Txt v="tiny" color={C.muted} style={{ marginTop: 6 }}>
            {byRange ? 'Tap Tweak to adjust the range or give this run a name.' : 'Want more or fewer repeats? Tap Tweak and make it yours.'}
          </Txt>
        </View>

        {(library.length > 0 || mine.length > 0) && (
          <View style={{ gap: S.sm }}>
            <Txt v="label" color={C.muted}>Session</Txt>
            {mineNow && <VariantRow name={mineNow.name} summary={`${timeText(mineNow)}, just how you set it.`} tag="Tweaked" selected={chosen === mineNow} onPress={() => choose(mineNow)} />}
            <VariantRow name="Standard" summary={CATALOG[type].purpose} selected={!chosen} onPress={() => choose(null)} />
            {mine.map((c) => (
              <VariantRow key={c.variantId} name={c.name} summary={c.summary || 'Your own workout'} tag="Yours" selected={chosen?.variantId === c.variantId} onPress={() => choose(c)} />
            ))}
            {groups.map((g) => (
              <View key={g.load} style={{ gap: S.sm }}>
                <Txt v="tiny" color={C.muted}>{LOAD_LABELS[g.load].toUpperCase()}</Txt>
                {g.items.map((x) => (
                  <VariantRow key={x.id} name={x.name} summary={x.summary} xp={x.xpMultiplier} selected={chosen?.variantId === x.id} onPress={() => choose(ofVariant(x))} />
                ))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <WeekAfter input={p.input} weekIndex={p.weekIndex} run={session} />
      {!!judged.reason && <VerdictNote judged={judged} />}
      <View style={{ marginTop: S.md, flexDirection: 'row', gap: S.sm }}>
        <Button title="Tweak" icon="options" variant="outline" color={C.xp} style={{ flex: 1 }} onPress={() => setEditing(true)} />
        <Button
          title={judged.verdict === 'blocked' ? 'Can’t add this' : 'Add run'}
          icon="add"
          disabled={judged.verdict === 'blocked'}
          color={C.success}
          style={{ flex: 1.4 }}
          onPress={() => { tap('success'); p.onAdd(date, type, session.range, pickOf(session)); p.onClose(); }}
        />
      </View>
    </Sheet>
  );
}

function VariantRow({ name, summary, selected, onPress, xp, tag }: { name: string; summary: string; selected: boolean; onPress: () => void; xp?: number; tag?: string }) {
  return (
    <Pressable onPress={onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, borderRadius: R.md, borderWidth: 2, borderColor: selected ? C.brand : C.line, backgroundColor: selected ? C.brandTint : '#fff' }}>
        <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? C.brand : C.lineDark} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" style={{ fontSize: 15 }}>{name}</Txt>
          <Txt v="small" color={C.inkSoft} numberOfLines={2}>{summary}</Txt>
        </View>
        {tag && <Pill text={tag} color={C.xp} tint={C.xpTint} />}
        {!!xp && xp > 1 && <Pill text={`×${xp.toFixed(1)} XP`} color={C.xp} tint={C.xpTint} />}
      </View>
    </Pressable>
  );
}
