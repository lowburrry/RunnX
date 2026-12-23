import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CATALOG } from '@/domain/catalog';
import { DAY_SHORT, addDays, mondayOf } from '@/domain/dates';
import { judgeChange, type Verdict } from '@/domain/guardrails';
import { hardRunInTheWay } from '@/domain/hardDays';
import { moveWorkout, weekIndexOf } from '@/domain/planEngine';
import type { PlannedWorkout } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';

import { Sheet } from './chrome';
import { Button, Icon, Txt, tap } from './kit';
import { C, F, R, S } from './theme';

export const VERDICT: Record<Verdict, { icon: string; color: string; bg: string }> = {
  good: { icon: 'checkmark-circle', color: C.success, bg: C.successTint },
  ok: { icon: 'bulb', color: '#3B82F6', bg: '#EAF2FF' },
  warn: { icon: 'information-circle', color: C.warn, bg: C.warnTint },
  blocked: { icon: 'ban', color: C.danger, bg: '#FEECEC' },
};
export const VERDICT_RANK: Record<Verdict, number> = { good: 0, ok: 1, warn: 2, blocked: 3 };

/**
 * Move a run: tap another day this week and it moves. When this week has no
 * day left for it, next week's days are offered. Days that would break
 * an absolute code are locked and say why when tapped.
 */
export function RescheduleSheet({ workout, onClose }: { workout: PlannedWorkout | null; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const { today, checkInput } = useDerived();
  const [note, setNote] = useState<string | null>(null);
  const plan = state.plan;
  if (!workout || !plan) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  if (workout.type === 'timetrial' && workout.date === state.goal.race?.date) {
    return (
      <Sheet visible onClose={onClose} title="Move your goal date">
        <Txt v="body" color={C.inkSoft}>Change the date in your challenge to keep your countdown and training block in sync.</Txt>
        <Button title="Edit challenge" onPress={() => { onClose(); router.push('/challenge'); }} style={{ marginTop: S.lg }} />
      </Sheet>
    );
  }

  const monday = mondayOf(workout.date);
  const daysFrom = (start: string) => DAY_SHORT.map((label, d) => {
    const date = addDays(start, d);
    const current = date === workout.date;
    const past = date < today;
    if (current || past) return { label, date, current, past, reason: '' };
    const tooSoon = hardRunInTheWay(workout, date, state.runs, plan);
    const { verdict, reason }: { verdict: Verdict; reason: string } = tooSoon ? { verdict: 'blocked', reason: tooSoon } : judgeChange(checkInput, moveWorkout(plan, workout.id, date), weekIndexOf(plan, date));
    return { label, date, current, past, verdict, reason };
  });
  const thisWeek = daysFrom(monday);
  const full = thisWeek.every((d) => d.current || d.past || d.verdict === 'blocked');
  const weeks = full && plan.weeks[weekIndexOf(plan, monday) + 1] ? [thisWeek, daysFrom(addDays(monday, 7))] : [thisWeek];

  const close = () => { setNote(null); onClose(); };
  const pick = (d: (typeof thisWeek)[number]) => {
    if (d.current || d.past) return;
    if (d.verdict === 'blocked') {
      tap('error');
      setNote(d.reason);
      return;
    }
    tap('success');
    dispatch({ type: 'move', id: workout.id, date: d.date });
    close();
  };

  return (
    <Sheet visible onClose={close} title={`Move ${workout.title.toLowerCase()}`}>
      <Txt v="small" color={C.inkSoft} style={{ marginTop: -S.sm, marginBottom: S.lg }}>
        Pick a new day. Moving a run ahead of time never breaks your streak.
      </Txt>
      {weeks.length > 1 && <Txt v="small" color={C.inkSoft} style={{ marginBottom: S.sm }}>There’s no free day left this week, so here is next week too.</Txt>}
      <View style={{ gap: 6 }}>
        {weeks.map((days) => (
          <View key={days[0].date} style={{ flexDirection: 'row', gap: 6 }}>
            {days.map((d) => {
              const blocked = d.verdict === 'blocked';
              const off = d.past || d.current;
              return (
                <Pressable
                  key={d.date}
                  style={{ flex: 1 }}
                  disabled={off}
                  onPress={() => pick(d)}
                  accessibilityRole="button"
                  accessibilityLabel={`${d.label} ${Number(d.date.slice(8))}: ${d.current ? 'current day' : d.past ? 'past' : blocked ? 'not possible' : 'move here'}`}
                  accessibilityState={{ disabled: off, selected: d.current }}
                >
                  {({ pressed }) => (
                    <View
                      style={{
                        alignItems: 'center',
                        paddingVertical: 10,
                        borderRadius: R.md,
                        borderWidth: 2,
                        borderColor: d.current ? CATALOG[workout.type].color : pressed ? C.brand : C.line,
                        backgroundColor: d.current ? CATALOG[workout.type].tint : blocked ? '#FFF8F8' : pressed ? C.brandTint : '#fff',
                        opacity: d.past ? 0.35 : blocked ? 0.6 : 1,
                        gap: 2,
                      }}>
                      <Txt v="tiny" color={C.muted}>{d.label}</Txt>
                      <Txt v="h3" color={d.current ? CATALOG[workout.type].color : C.ink}>{Number(d.date.slice(8))}</Txt>
                      <Icon name={d.current ? 'radio-button-on' : blocked ? 'lock-closed' : d.verdict === 'warn' ? 'information-circle' : 'ellipse-outline'} size={12} color={d.current ? CATALOG[workout.type].color : blocked ? C.danger : d.verdict === 'warn' ? C.warn : C.lineDark} />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {note && (
        <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.md, backgroundColor: '#FEECEC', borderRadius: R.md, padding: S.md }}>
          <Icon name="lock-closed" size={16} color={C.danger} />
          <Txt v="small" color="#B91C1C" style={{ flex: 1, fontFamily: F.bold }}>{note}</Txt>
        </View>
      )}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: S.lg, marginTop: S.md }}>
        {CATALOG[workout.type].hard && (
          <Button variant="ghost" title="Make it easy" icon="leaf" color={C.success} onPress={() => { dispatch({ type: 'swap', id: workout.id, to: 'easy' }); close(); }} />
        )}
        {workout.type !== 'showup' && (
          <Button variant="ghost" title="Just show up" icon="walk" color="#14B8A6" onPress={() => { dispatch({ type: 'swap', id: workout.id, to: 'showup' }); close(); }} />
        )}
      </View>
    </Sheet>
  );
}

/**
 * One choice with its codebook verdict. A choice that breaks an absolute
 * code is shown with the reason, but can't be picked.
 */
export function ChoiceRow({ label, reason, verdict, icon, onPress, leading }: { label: string; reason: string; verdict: Verdict; icon?: string; onPress: () => void; leading?: React.ReactNode }) {
  const v = VERDICT[verdict];
  const blocked = verdict === 'blocked';
  return (
    <Pressable onPress={blocked ? () => tap('error') : onPress} accessibilityState={{ disabled: blocked }}>
      {({ pressed }) => (
        <View style={{ padding: S.md, borderRadius: R.md, borderWidth: 2, borderBottomWidth: blocked ? 2 : 4, borderColor: pressed && !blocked ? v.color : blocked ? '#F6D2D2' : C.line, backgroundColor: blocked ? '#FFF8F8' : pressed ? v.bg : '#fff' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, opacity: blocked ? 0.75 : 1 }}>
            {leading ?? <Icon name={icon ?? v.icon} size={22} color={v.color} />}
            <View style={{ flex: 1 }}>
              <Txt v="h3" color={blocked ? C.muted : C.ink}>{label}</Txt>
              {!!reason && (
                <View style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-start' }}>
                  {leading && verdict !== 'good' && <Icon name={v.icon} size={14} color={v.color} style={{ marginTop: 2 }} />}
                  <Txt v="small" color={blocked ? '#B91C1C' : verdict === 'warn' ? '#B45309' : C.inkSoft} style={{ flex: 1 }}>{reason}</Txt>
                </View>
              )}
            </View>
            <Icon name={blocked ? 'lock-closed' : 'chevron-forward'} size={18} color={C.muted} />
          </View>
        </View>
      )}
    </Pressable>
  );
}
