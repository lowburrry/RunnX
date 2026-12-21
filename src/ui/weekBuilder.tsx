/**
 * The week builder: runners place their own runs, and the codebook rates
 * each choice and explains itself. Absolute codes can't be broken: those
 * choices are locked and flagged runs get one-tap fixes. Guidelines warn,
 * tips teach. Used in onboarding and on the Plan tab.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CATALOG, REST_COLOR, formatRange } from '@/domain/catalog';
import { DAY_LONG, DAY_SHORT, addDays } from '@/domain/dates';
import { checkWeek, judgeChange, ruleById, safeRange, typesFor, weekStatus, type CheckInput, type Finding, type Fix, type Tier } from '@/domain/guardrails';
import { addWorkout, defaultRange } from '@/domain/planEngine';
import type { PlannedWorkout, Range, Runner, WorkoutType } from '@/domain/types';

import { Sheet } from './chrome';
import { TypeBadge } from './graphics';
import { Card, Icon, Rise, Txt, tap } from './kit';
import { ChoiceRow, VERDICT_RANK } from './reschedule';
import { C, F, R, S } from './theme';

export interface WeekBuilderProps {
  input: CheckInput;
  weekIndex: number;
  today: string;
  stage: number;
  experience: Runner['experience'];
  /** Weekdays (0 = Monday) the runner said they can run. */
  preferredDays?: number[];
  onAdd: (date: string, type: WorkoutType, range: Range) => void;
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
            <Rise key={`${p.weekIndex}-${i}`} delay={i * 40}>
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
                          <Txt v="small" color={preferred ? C.brand : REST_COLOR} style={{ fontFamily: F.bold }}>{preferred ? 'Add a run (your run day)' : 'Rest · tap to add a run'}</Txt>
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

      <AddSheet {...p} date={adding} onClose={() => setAdding(null)} />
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
            <Pressable hitSlop={8} onPress={() => { tap(); onMove(w); }}>
              <Icon name="swap-horizontal" size={22} color={C.xp} />
            </Pressable>
          )}
          {onRemove && w.type !== 'timetrial' && (
            <Pressable hitSlop={8} onPress={() => { tap(); onRemove(w); }}>
              <Icon name="trash-outline" size={20} color={C.muted} />
            </Pressable>
          )}
        </View>
      )}
    </Card>
  );
}

export const SEV: Record<Tier, { icon: string; color: string; bg: string; border: string; label: string }> = {
  absolute: { icon: 'shield', color: '#B91C1C', bg: '#FEECEC', border: '#FBC4C4', label: 'Absolute code' },
  guideline: { icon: 'information-circle', color: '#B45309', bg: C.warnTint, border: '#FCD9A0', label: 'Guideline' },
  tip: { icon: 'bulb', color: C.successDark, bg: C.successTint, border: '#BBF0CF', label: 'Tip' },
};

const FIX_LABEL: Record<Fix, { title: string; icon: string }> = {
  remove: { title: 'Remove it', icon: 'trash-outline' },
  easy: { title: 'Make it easy', icon: 'leaf' },
  shorten: { title: 'Shorten it', icon: 'contract' },
};

const STATUS = {
  ready: { icon: 'shield-checkmark', color: C.successDark, bg: C.successTint, border: '#BBF0CF', text: 'Every absolute code holds. This week can be saved.' },
  needs: { icon: 'construct', color: '#B45309', bg: C.warnTint, border: '#FCD9A0', text: 'Almost there: an absolute code still needs something in this week.' },
  broken: { icon: 'ban', color: '#B91C1C', bg: '#FEECEC', border: '#FBC4C4', text: 'An absolute code is broken. Use a fix below.' },
};

/** What the codebook says about this week, each with its code and reason. */
export function Guardrails({ findings, empty, onFix }: { findings: Finding[]; empty: boolean; onFix?: (f: Finding, fix: Fix) => void }) {
  const [open, setOpen] = useState<number | null>(null);
  if (empty) {
    return (
      <Card color={C.xpTint} border="#D6D0FF" style={{ marginTop: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <Icon name="construct" size={24} color={C.xp} />
        <Txt v="small" color={C.xp} style={{ flex: 1, fontFamily: F.bold }}>Tap a day to add a run. RunnX checks your week against the 40-rule codebook as you go.</Txt>
      </Card>
    );
  }
  const st = STATUS[weekStatus(findings)];
  return (
    <View style={{ marginTop: S.lg, gap: S.sm }}>
      <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center', backgroundColor: st.bg, borderColor: st.border, borderWidth: 2, borderRadius: R.md, padding: S.md }}>
        <Icon name={st.icon} size={24} color={st.color} />
        <Txt v="small" color={st.color} style={{ flex: 1, fontFamily: F.bold }}>{findings.length === 0 ? 'This week passes the whole codebook. Nicely built.' : st.text}</Txt>
      </View>
      {findings.map((f, i) => {
        const s = SEV[f.tier];
        const rule = ruleById(f.ruleId);
        return (
          <Pressable key={i} onPress={() => { tap(); setOpen(open === i ? null : i); }}>
            <View style={{ backgroundColor: s.bg, borderColor: s.border, borderWidth: 2, borderRadius: R.md, padding: S.md, gap: 4 }}>
              <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'flex-start' }}>
                <View style={{ minWidth: 30, paddingHorizontal: 4, height: 22, borderRadius: 6, backgroundColor: s.color, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt v="tiny" color="#fff" style={{ fontFamily: F.black }}>{f.ruleId}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt v="tiny" color={s.color}>{s.label.toUpperCase()}{f.kind === 'missing' ? ' · STILL NEEDED' : ''}</Txt>
                  <Txt v="small" color={s.color} style={{ fontFamily: F.bold }}>{f.message}</Txt>
                </View>
                <Icon name={open === i ? 'chevron-up' : 'help-circle-outline'} size={18} color={s.color} />
              </View>
              {open === i && rule && (
                <Txt v="small" color={C.inkSoft} style={{ marginLeft: 38 }}>
                  {rule.title}. Why: {rule.why}{rule.source ? ` (${rule.source})` : ''}
                </Txt>
              )}
              {onFix && f.tier === 'absolute' && f.kind === 'limit' && f.fixes && f.workoutId && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginLeft: 38, marginTop: 4 }}>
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
      <Txt v="tiny" color={C.muted} center>Absolute codes can’t be broken. Guidelines can be overridden. Tap any to see why.</Txt>
    </View>
  );
}

function AddSheet(p: WeekBuilderProps & { date: string | null; onClose: () => void }) {
  if (!p.date) return <Sheet visible={false} onClose={p.onClose}>{null}</Sheet>;
  const date = p.date;
  const goal = p.input.goal;
  const options = typesFor(p.stage)
    .map((t) => {
      const range = safeRange(p.input, p.weekIndex, date, defaultRange(t, p.experience, goal));
      const after = addWorkout(p.input.plan, p.weekIndex, date, t, range, goal);
      return { t, range, ...judgeChange(p.input, after, p.weekIndex) };
    })
    .sort((a, b) => VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict]);
  const dayIdx = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
  return (
    <Sheet visible onClose={p.onClose} title={`Add a run on ${DAY_LONG[dayIdx]}`}>
      <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: S.sm }}>
        {options.map((o) => (
          <ChoiceRow
            key={o.t}
            label={`${CATALOG[o.t].label} · ${formatRange(o.range)}`}
            reason={o.reason}
            verdict={o.verdict}
            leading={<TypeBadge type={o.t} size={36} />}
            onPress={() => { tap('success'); p.onAdd(date, o.t, o.range); p.onClose(); }}
          />
        ))}
      </ScrollView>
    </Sheet>
  );
}
