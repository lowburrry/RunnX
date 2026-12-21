import { Pressable, View } from 'react-native';

import { CATALOG } from '@/domain/catalog';
import { DAY_LONG, addDays, mondayOf, weekday } from '@/domain/dates';
import { judgeChange, type Verdict } from '@/domain/guardrails';
import { moveWorkout } from '@/domain/planEngine';
import type { PlannedWorkout, WorkoutType } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';

import { Sheet } from './chrome';
import { Icon, Txt, tap } from './kit';
import { C, R, S } from './theme';

export const VERDICT: Record<Verdict, { icon: string; color: string; bg: string }> = {
  good: { icon: 'checkmark-circle', color: C.success, bg: C.successTint },
  ok: { icon: 'bulb', color: '#3B82F6', bg: '#EAF2FF' },
  warn: { icon: 'information-circle', color: C.warn, bg: C.warnTint },
  blocked: { icon: 'ban', color: C.danger, bg: '#FEECEC' },
};
export const VERDICT_RANK: Record<Verdict, number> = { good: 0, ok: 1, warn: 2, blocked: 3 };

interface Option {
  label: string;
  verdict: Verdict;
  reason: string;
  date?: string;
  swapTo?: WorkoutType;
}

/**
 * "Can't make Thursday's threshold run?" Each day is rated by running the
 * codebook on the week as it would be. A day that would break an absolute
 * code can't be picked; a guideline only warns.
 */
export function RescheduleSheet({ workout, onClose }: { workout: PlannedWorkout | null; onClose: () => void }) {
  const { state, dispatch } = useStore();
  const { today, checkInput } = useDerived();
  const plan = state.plan;
  if (!workout || !plan) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;

  const monday = mondayOf(workout.date);
  const options: Option[] = [];
  for (let d = 0; d < 7; d++) {
    const date = addDays(monday, d);
    if (date === workout.date || date < today) continue;
    options.push({ label: DAY_LONG[d], date, ...judgeChange(checkInput, moveWorkout(plan, workout.id, date), workout.weekIndex) });
  }
  options.sort((a, b) => VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict]);
  if (CATALOG[workout.type].hard) options.push({ label: 'Swap it', swapTo: 'easy', verdict: 'ok', reason: 'for an easy run on the same day' });
  if (workout.type !== 'showup') options.push({ label: 'Just show up', swapTo: 'showup', verdict: 'ok', reason: '10 easy minutes still count for your streak' });

  const pick = (o: Option) => {
    tap('success');
    if (o.date) dispatch({ type: 'move', id: workout.id, date: o.date });
    if (o.swapTo) dispatch({ type: 'swap', id: workout.id, to: o.swapTo });
    onClose();
  };

  return (
    <Sheet visible onClose={onClose} title={`Can't make ${DAY_LONG[weekday(workout.date)]}'s ${CATALOG[workout.type].short.toLowerCase()} run?`}>
      <Txt v="small" color={C.inkSoft} style={{ marginTop: -S.sm, marginBottom: S.lg }}>
        Moving a run in advance never breaks your streak. Only silent skipping does.
      </Txt>
      <View style={{ gap: S.sm }}>
        {options.map((o, i) => (
          <ChoiceRow key={i} label={o.label} reason={o.reason} verdict={o.verdict} icon={o.swapTo ? 'swap-horizontal' : undefined} onPress={() => pick(o)} />
        ))}
      </View>
    </Sheet>
  );
}

/**
 * One choice with its codebook verdict. A choice that breaks an absolute
 * code is shown, with the code and reason, but can't be picked.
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
              <View style={{ flexDirection: 'row', gap: 4, alignItems: 'flex-start' }}>
                {leading && <Icon name={v.icon} size={14} color={v.color} style={{ marginTop: 2 }} />}
                <Txt v="small" color={blocked ? '#B91C1C' : verdict === 'warn' ? '#B45309' : C.inkSoft} style={{ flex: 1 }}>{reason}</Txt>
              </View>
            </View>
            <Icon name={blocked ? 'lock-closed' : 'chevron-forward'} size={18} color={C.muted} />
          </View>
        </View>
      )}
    </Pressable>
  );
}
