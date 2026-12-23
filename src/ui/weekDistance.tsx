/** The planned distance of a week next to the range that suits the runner. Runners who train by time have no range and see nothing here. */
import { View } from 'react-native';

import type { CheckInput } from '@/domain/guardrails';
import { kmOf, mileageOf, minPerKm, type WeekKind, type WeekMileage } from '@/domain/mileage';
import type { PlannedWorkout } from '@/domain/types';

import { Card, Icon, Txt } from './kit';
import { RuleInfo } from './ruleInfo';
import { C, F, S } from './theme';

type Ranged = WeekMileage & Required<Pick<WeekMileage, 'range' | 'limit' | 'usual'>>;

function rangedWeek(input: CheckInput, weekIndex: number): Ranged | null {
  const m = input.simple ? undefined : mileageOf(input, weekIndex);
  return m?.range && m.limit && m.usual ? (m as Ranged) : null;
}

const km = (v: number) => (v < 10 ? Math.round(v * 10) / 10 : Math.round(v));
const rangeText = (m: Ranged) => `${m.range.min} to ${m.range.max} km`;

type Fit = 'empty' | 'below' | 'inside' | 'above' | 'over';
/** Half a kilometre is within what an estimate can be off by. */
function fitOf(m: Ranged, total: number): Fit {
  if (total <= 0) return 'empty';
  if (total > m.limit + 0.5) return 'over';
  if (total > m.range.max + 0.5) return 'above';
  return total < m.range.min - 0.5 ? 'below' : 'inside';
}

const FIT: Record<Fit, { color: string; icon: string }> = {
  empty: { color: C.muted, icon: 'footsteps' },
  below: { color: C.shield, icon: 'footsteps' },
  inside: { color: C.success, icon: 'checkmark-circle' },
  above: { color: C.warn, icon: 'trending-up' },
  over: { color: C.danger, icon: 'alert-circle' },
};

const KIND: Record<WeekKind, { rule: string; why?: string }> = {
  steady: { rule: 'B7' },
  build: { rule: 'B7' },
  lighter: { rule: 'B3', why: 'It’s your lighter week, so the range is lower.' },
  taper: { rule: 'E1', why: 'You’re easing down before your race, so the range is lower. The race comes on top.' },
  recovery: { rule: 'E4', why: 'Your race is just behind you, so the range is lower.' },
  comeback: { rule: 'B5', why: 'You’ve had some time off, so the range starts lower.' },
};

function message(m: Ranged, fit: Fit, over: boolean): string {
  const usual = `the ${km(m.usual)} km you usually run`;
  if (over) return { empty: 'No runs this week.', below: 'Under the range that suited you.', inside: 'Right in the range that suited you.', above: 'A little over the range that suited you.', over: `A big jump from ${usual}.` }[fit];
  return {
    empty: `You usually run about ${km(m.usual)} km a week.`,
    below: `About ${km(m.range.min - m.total)} km more gets you there.`,
    inside: 'Right in the range that suits you.',
    above: `A step up from ${usual}.`,
    over: `Too big a jump from ${usual}.`,
  }[fit];
}

export function WeekDistance({ input, weekIndex, over }: { input: CheckInput; weekIndex: number; over: boolean }) {
  const m = rangedWeek(input, weekIndex);
  if (!m) return null;
  const fit = fitOf(m, m.total);
  const { color, icon } = FIT[fit];
  const kind = KIND[m.kind];
  const end = Math.max(m.limit, m.range.max, m.total) * 1.08;
  const at = (v: number) => `${(v / end) * 100}%` as const;
  return (
    <Card style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Txt v="label" color={C.muted} style={{ flex: 1 }}>Distance this week</Txt>
        <RuleInfo id={kind.rule} color={C.muted} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: S.sm }}>
        <Txt v="h1" style={{ fontSize: 28, lineHeight: 34 }}>{km(m.total)} km</Txt>
        <Txt v="small" color={C.inkSoft} style={{ fontFamily: F.bold, paddingBottom: 4 }}>{over ? 'Suited you' : 'Suits you'}: {rangeText(m)}</Txt>
      </View>
      <View accessible accessibilityLabel={`${km(m.total)} km, the range is ${rangeText(m)}`} style={{ height: 22, justifyContent: 'center' }}>
        <View style={{ height: 12, borderRadius: 6, backgroundColor: C.line, overflow: 'hidden', flexDirection: 'row' }}>
          <View style={{ width: at(m.done), backgroundColor: color }} />
          <View style={{ width: at(m.planned), backgroundColor: color, opacity: 0.5 }} />
        </View>
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: at(m.range.min), width: at(m.range.max - m.range.min), borderRadius: 6, borderWidth: 2, borderColor: C.inkSoft }} />
      </View>
      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <Icon name={icon} size={18} color={color} />
        <Txt v="small" color={C.inkSoft} style={{ flex: 1 }}>
          <Txt v="small" color={C.ink} style={{ fontFamily: F.bold }}>{message(m, fit, over)}</Txt>
          {kind.why && !over ? ` ${kind.why}` : ''}
          {m.done > 0 && m.planned > 0 ? ` ${km(m.done)} km done, ${km(m.planned)} km planned.` : ''}
        </Txt>
      </View>
    </Card>
  );
}

/** What the week comes to with one more run in it. */
export function WeekAfter({ input, weekIndex, run }: { input: CheckInput; weekIndex: number; run: Pick<PlannedWorkout, 'range' | 'steps'> }) {
  const m = rangedWeek(input, weekIndex);
  if (!m) return null;
  const total = m.total + kmOf(run, minPerKm(input.runner));
  const { color, icon } = FIT[fitOf(m, total)];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: S.md }}>
      <Icon name={icon} size={18} color={color} />
      <Txt v="small" color={C.inkSoft} style={{ flex: 1 }}>
        Brings your week to about <Txt v="small" color={C.ink} style={{ fontFamily: F.bold }}>{km(total)} km</Txt>. {rangeText(m)} suits it.
      </Txt>
    </View>
  );
}
