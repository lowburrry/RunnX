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
import { checkWeek, judgeChange, safeRange, typesFor, weekStatus, type CheckInput, type Finding, type Fix, type Tier } from '@/domain/guardrails';
import { addWorkout, defaultRange, type Sizing, type VariantPick } from '@/domain/planEngine';
import type { PlannedWorkout, Range, WorkoutType } from '@/domain/types';
import { LOAD_LABELS, variantsFor, type WorkoutVariant } from '@/domain/workoutLibrary';

import { Sheet } from './chrome';
import { TypeBadge } from './graphics';
import { Button, Card, Icon, Pill, Rise, Txt, tap } from './kit';
import { ChoiceRow, VERDICT, VERDICT_RANK } from './reschedule';
import { RuleSheet, TIER_STYLE } from './ruleInfo';
import { C, F, R, S } from './theme';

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

  return (
    <View>
      <View style={{ gap: S.sm }}>
        {DAY_SHORT.map((day, i) => {
          const date = addDays(week.startDate, i);
          const ws = workouts.filter((w) => w.date === date);
          const past = date < p.today;
          const preferred = p.preferredDays?.includes(i);
          return (
            <Rise key={`${p.weekIndex}-${i}`} delay={i * 30}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                <View style={{ width: 42, alignItems: 'center' }}>
                  <Txt v="label" color={date === p.today ? C.brand : C.muted}>{day}</Txt>
                  <Txt v="h3" color={date === p.today ? C.brand : C.ink}>{Number(date.slice(8))}</Txt>
                </View>
                <View style={{ flex: 1, gap: S.sm }}>
                  {ws.map((w) => (
                    <BuiltRun key={w.id} w={w} past={past} flagged={findings.some((f) => f.workoutId === w.id)} openable={p.openable} onRemove={p.onRemove} onMove={p.onMove} />
                  ))}
                  {!past && ws.length === 0 && (
                    <Pressable onPress={() => { tap(); setAdding(date); }}>
                      {({ pressed }) => (
                        <View style={{ height: 52, borderRadius: R.md, borderWidth: 2, borderStyle: 'dashed', borderColor: pressed ? C.brand : preferred ? '#FFC2A6' : C.line, backgroundColor: pressed ? C.brandTint : 'transparent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.md, gap: S.sm }}>
                          <Icon name="add-circle" size={22} color={preferred ? C.brand : C.lineDark} />
                          <Txt v="small" color={preferred ? C.brand : REST_COLOR} style={{ fontFamily: F.bold }}>{preferred ? 'Add a run' : 'Rest · tap to add a run'}</Txt>
                        </View>
                      )}
                    </Pressable>
                  )}
                  {past && ws.length === 0 && (
                    <View style={{ height: 44, justifyContent: 'center', paddingHorizontal: S.md }}>
                      <Txt v="small" color={REST_COLOR}>Rest</Txt>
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

function BuiltRun({ w, past, flagged, openable, onRemove, onMove }: { w: PlannedWorkout; past: boolean; flagged: boolean; openable?: boolean; onRemove?: (w: PlannedWorkout) => void; onMove?: (w: PlannedWorkout) => void }) {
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
          {onMove && w.type !== 'timetrial' && (
            <Pressable hitSlop={8} onPress={() => { tap(); onMove(w); }} accessibilityLabel="Move to another day">
              <Icon name="calendar-outline" size={21} color={C.xp} />
            </Pressable>
          )}
          {onRemove && w.type !== 'timetrial' && (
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
      <Card color={C.xpTint} border="#D6D0FF" style={{ marginTop: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <Icon name="construct" size={24} color={C.xp} />
        <Txt v="small" color={C.xp} style={{ flex: 1, fontFamily: F.bold }}>Tap a day to add a run. RunnX checks each choice as you go and tells you why.</Txt>
      </Card>
    );
  }
  const st = STATUS[weekStatus(findings)];
  return (
    <View style={{ marginTop: S.lg, gap: S.sm }}>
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
                            {fx === 'shorten' && f.maxMinutes ? `Shorten to ${f.maxMinutes} min` : FIX_LABEL[fx].title}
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
      <Txt v="tiny" color={C.muted} center>Red rules always apply. Guidelines are advice you can overrule. Tap any to see why.</Txt>
      <RuleSheet id={open} onClose={() => setOpen(null)} />
    </View>
  );
}

const toPick = (v: WorkoutVariant | (VariantPick & { type: WorkoutType })): VariantPick => ({ id: v.id, name: v.name, summary: v.summary, steps: v.steps, xpMultiplier: v.xpMultiplier });
const QUALITY_BY_TIME: WorkoutType[] = ['tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'hills', 'strides'];

/** Adding a run: pick the kind, then the session and how far, all checked live. */
function AddSheet(p: WeekBuilderProps & { date: string | null; onClose: () => void }) {
  const [type, setType] = useState<WorkoutType | null>(null);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [range, setRange] = useState<Range | null>(null);
  const goal = p.input.goal;
  const date = p.date;
  const options = useMemo(() => {
    if (!date) return [];
    return typesFor(p.stage, p.sizing.experience)
      .map((t) => {
        const r = safeRange(p.input, p.weekIndex, date, defaultRange(t, p.sizing, goal));
        const after = addWorkout(p.input.plan, p.weekIndex, date, t, r, goal);
        return { t, range: r, ...judgeChange(p.input, after, p.weekIndex) };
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
              reason={o.reason || (CATALOG[o.t].optional ?? CATALOG[o.t].purpose)}
              verdict={o.verdict}
              leading={<TypeBadge type={o.t} size={36} />}
              onPress={() => { tap(); setType(o.t); setRange(o.range); setVariantId(null); }}
            />
          ))}
        </ScrollView>
      </Sheet>
    );
  }

  const library = variantsFor(type);
  const mine = (p.custom ?? []).filter((c) => c.type === type);
  const variant = library.find((v) => v.id === variantId) ?? mine.find((v) => v.id === variantId);
  const byTime = !!variant && QUALITY_BY_TIME.includes(type) && 'approxMinutes' in variant;
  const after = addWorkout(p.input.plan, p.weekIndex, date, type, range, goal, variant ? toPick(variant) : undefined);
  const judged = judgeChange(p.input, after, p.weekIndex);
  const v = VERDICT[judged.verdict];

  const chooseVariant = (id: string | null) => {
    tap();
    setVariantId(id);
    const chosen = library.find((x) => x.id === id);
    if (chosen && QUALITY_BY_TIME.includes(type)) {
      const m = Math.round(chosen.approxMinutes / 5) * 5;
      setRange({ min: m, max: m + 10, unit: 'min' });
    } else if (!id || !chosen) {
      setRange(safeRange(p.input, p.weekIndex, date, defaultRange(type, p.sizing, goal)));
    }
  };

  const groups = ([1, 2, 3, 4, 5] as const).map((load) => ({ load, items: library.filter((x) => x.load === load) })).filter((g) => g.items.length > 0);

  return (
    <Sheet visible onClose={p.onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.md }}>
        <Pressable hitSlop={10} onPress={() => { tap(); setType(null); setRange(null); }}>
          <Icon name="arrow-back" size={24} color={C.muted} />
        </Pressable>
        <TypeBadge type={type} size={34} />
        <View style={{ flex: 1 }}>
          <Txt v="h2">{CATALOG[type].label}</Txt>
          <Txt v="tiny" color={C.muted}>{DAY_LONG[dayIdx]}</Txt>
        </View>
      </View>
      <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: S.md }}>
        {CATALOG[type].optional && (
          <View style={{ flexDirection: 'row', gap: S.sm, backgroundColor: C.warnTint, borderRadius: R.md, padding: S.md }}>
            <Icon name="bulb" size={18} color="#B45309" />
            <Txt v="small" color="#92400E" style={{ flex: 1 }}>{CATALOG[type].optional}</Txt>
          </View>
        )}

        <View>
          <Txt v="label" color={C.muted} style={{ marginBottom: S.sm }}>{byTime ? 'Total time' : 'How far'}</Txt>
          <RangeEditor range={range} onChange={setRange} />
          <Txt v="tiny" color={C.muted} style={{ marginTop: 6 }}>A range to land in, not a fixed number. Widen it if you like some room.</Txt>
        </View>

        {(library.length > 0 || mine.length > 0) && (
          <View style={{ gap: S.sm }}>
            <Txt v="label" color={C.muted}>Session</Txt>
            <VariantRow name="Standard" summary={CATALOG[type].purpose} selected={!variantId} onPress={() => chooseVariant(null)} />
            {mine.map((c) => (
              <VariantRow key={c.id} name={c.name} summary={c.summary ?? 'Your own workout'} tag="Yours" selected={variantId === c.id} onPress={() => chooseVariant(c.id)} />
            ))}
            {groups.map((g) => (
              <View key={g.load} style={{ gap: S.sm }}>
                <Txt v="tiny" color={C.muted}>{LOAD_LABELS[g.load].toUpperCase()}</Txt>
                {g.items.map((x) => (
                  <VariantRow key={x.id} name={x.name} summary={x.summary} xp={x.xpMultiplier} selected={variantId === x.id} onPress={() => chooseVariant(x.id)} />
                ))}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {!!judged.reason && (
        <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.md, backgroundColor: v.bg, borderRadius: R.md, padding: S.md }}>
          <Icon name={v.icon} size={18} color={v.color} />
          <Txt v="small" color={v.color} style={{ flex: 1, fontFamily: F.bold }}>{judged.reason}</Txt>
        </View>
      )}
      <View style={{ marginTop: S.md }}>
        <Button
          title={judged.verdict === 'blocked' ? 'Can’t add this' : 'Add run'}
          icon="add"
          disabled={judged.verdict === 'blocked'}
          color={C.success}
          onPress={() => { tap('success'); p.onAdd(date, type, range, variant ? toPick(variant) : undefined); p.onClose(); }}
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

/** Edit the low and high end of a range with steppers. */
export function RangeEditor({ range, onChange }: { range: Range; onChange: (r: Range) => void }) {
  const step = range.unit === 'km' ? 0.5 : 5;
  const floor = range.unit === 'km' ? 1 : 5;
  const round = (n: number) => Math.round(n * 10) / 10;
  const set = (min: number, max: number) => onChange({ ...range, min: round(Math.max(floor, Math.min(min, max))), max: round(Math.max(floor, max, min)) });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <Stepper label="From" value={range.min} unit={range.unit} onMinus={() => set(range.min - step, range.max)} onPlus={() => set(range.min + step, Math.max(range.max, range.min + step))} />
      <Txt v="h3" color={C.muted}>–</Txt>
      <Stepper label="To" value={range.max} unit={range.unit} onMinus={() => set(Math.min(range.min, range.max - step), range.max - step)} onPlus={() => set(range.min, range.max + step)} />
    </View>
  );
}

function Stepper({ label, value, unit, onMinus, onPlus }: { label: string; value: number; unit: string; onMinus: () => void; onPlus: () => void }) {
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 2, borderColor: C.line, borderRadius: R.md, paddingHorizontal: S.sm, paddingVertical: 6, backgroundColor: '#fff' }}>
      <Pressable hitSlop={8} onPress={() => { tap(); onMinus(); }}>
        <Icon name="remove-circle" size={28} color={C.lineDark} />
      </Pressable>
      <View style={{ alignItems: 'center' }}>
        <Txt v="tiny" color={C.muted}>{label.toUpperCase()}</Txt>
        <Txt v="h3">{value} {unit}</Txt>
      </View>
      <Pressable hitSlop={8} onPress={() => { tap(); onPlus(); }}>
        <Icon name="add-circle" size={28} color={C.brand} />
      </Pressable>
    </View>
  );
}
