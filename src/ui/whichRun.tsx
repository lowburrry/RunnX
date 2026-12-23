/**
 * "Which run was it?": one of the workouts planned for that day, or a run of
 * its own. A run of its own needs a kind, so RunnX knows if it was a hard day.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { CATALOG, formatRange } from '@/domain/catalog';
import type { PlannedWorkout, WorkoutType } from '@/domain/types';

import { TypeBadge } from './graphics';
import { Card, Chip, Icon, Txt } from './kit';
import { C, S } from './theme';

export interface RunAnswer {
  workoutId?: string;
  kind?: WorkoutType | 'race' | 'unsure';
}

const EASY: WorkoutType[] = ['easy', 'long', 'strides'];
const HARD: WorkoutType[] = ['tempo', 'threshold', 'intervals', 'hills', 'vo2max', 'racepace'];
const EFFORT = ['Very easy', 'Easy', 'Steady', 'Hard', 'All out'];

/** What is still missing from the answer, as a button label. */
export function missingAnswer(answer: RunAnswer | undefined, askKind: boolean, effort?: number): string | null {
  if (!answer) return 'Choose which run it was';
  if (answer.workoutId || !askKind) return null;
  if (!answer.kind) return 'Choose the kind of run';
  return answer.kind === 'unsure' && !effort ? 'Tell us how it felt' : null;
}

/** The answer as the store saves it. */
export const savedAnswer = ({ workoutId, kind }: RunAnswer) => ({ workoutId, kind: kind === 'race' || kind === 'unsure' ? undefined : kind, isRace: kind === 'race' || undefined });

export function WhichRun({ open, answer, onChange, askKind }: { open: PlannedWorkout[]; answer?: RunAnswer; onChange: (answer: RunAnswer) => void; askKind: boolean }) {
  const own = !!answer && !answer.workoutId;
  const chip = (kind: NonNullable<RunAnswer['kind']>, label: string, color?: string) => (
    <Chip key={kind} label={label} color={color} selected={answer?.kind === kind} onPress={() => onChange({ kind })} />
  );
  return (
    <View style={{ gap: S.lg }}>
      {open.length > 0 && (
        <View style={{ gap: S.sm }}>
          <Txt v="h3">{open.length > 1 ? 'Which run was it?' : 'Was it your planned run?'}</Txt>
          {open.map((w) => (
            <Choice key={w.id} on={answer?.workoutId === w.id} onPress={() => onChange({ workoutId: w.id })} badge={<TypeBadge type={w.type} size={38} />} title={w.title} text={formatRange(w.range)} />
          ))}
          <Choice on={own} onPress={() => onChange({})} title="No, a different run" text="Saved on its own. Your planned run stays open." />
        </View>
      )}
      {own && (
        <View style={{ gap: S.sm }}>
          <Txt v="h3">What kind of run was it?</Txt>
          {askKind ? (
            <>
              <Txt v="small" color={C.inkSoft}>Mostly easy</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{EASY.map((t) => chip(t, CATALOG[t].short, C.successDark))}</View>
              <Txt v="small" color={C.inkSoft}>Hard</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
                {HARD.map((t) => chip(t, CATALOG[t].short))}
                {chip('race', 'A race')}
              </View>
              <View style={{ flexDirection: 'row' }}>{chip('unsure', 'Not sure', C.inkSoft)}</View>
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Chip label="A run" selected={answer.kind !== 'race'} onPress={() => onChange({})} />
              {chip('race', 'A race')}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export function EffortChips({ value, onChange }: { value?: number; onChange: (effort?: number) => void }) {
  return (
    <View style={{ gap: S.sm }}>
      <Txt v="h3">How did it feel?</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {EFFORT.map((label, i) => <Chip key={label} label={label} color={C.xp} selected={value === i + 1} onPress={() => onChange(value === i + 1 ? undefined : i + 1)} />)}
      </View>
    </View>
  );
}

function Choice({ on, onPress, badge, title, text }: { on: boolean; onPress: () => void; badge?: ReactNode; title: string; text?: string }) {
  return (
    <Card onPress={onPress} color={on ? C.successTint : '#fff'} border={on ? '#86EFAC' : C.line} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
      {badge}
      <View style={{ flex: 1 }}>
        <Txt v="h3">{title}</Txt>
        {text && <Txt v="small" color={C.muted}>{text}</Txt>}
      </View>
      <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? C.success : C.lineDark} />
    </Card>
  );
}
