/**
 * Suggested sessions for a week of a block, and adding one to a day. The
 * runner picks; every day is checked by the guardrails before it can be saved.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CATALOG, buildSteps, formatRange } from '@/domain/catalog';
import { DAY_LONG, DAY_SHORT, addDays, prettyDate, weekday } from '@/domain/dates';
import { PHASES, blockOf, ideasFor, isAdded, placeIdea, runsAWeek, typicalWeeks, weekAims, type Block, type DayOption, type Idea } from '@/domain/blockEngine';
import { longestBefore } from '@/domain/guardrails';
import { LOAD_LABELS } from '@/domain/workoutLibrary';
import { useDerived, useStore } from '@/state/store';

import { Sheet } from './chrome';
import { TypeBadge } from './graphics';
import { Button, Card, Icon, Txt, tap } from './kit';
import { VERDICT } from './reschedule';
import { C, F, R, S } from './theme';
import { WeekAfter } from './weekDistance';

/** Workout stage from which faster sessions are suggested. */
export const FASTER_STAGE = CATALOG.tempo.unlockStage;

/** The block behind the runner's challenge, if there is one. */
export function useBlock() {
  const { state } = useStore();
  const { today, stage } = useDerived();
  const block = useMemo(() => blockOf(state.plan, state.goal.race, state.runs, today), [state.plan, state.goal.race, state.runs, today]);
  return { block, easyOnly: stage < FASTER_STAGE };
}

/** Suggestions and a typical load for every week of the block. */
export function useBlockWeeks(block: Block | null) {
  const { state } = useStore();
  const { today, stage, sizing, checkInput } = useDerived();
  const canJog = state.runner.canJog10;
  return useMemo(() => {
    if (!block) return { ideas: new Map<number, Idea[]>(), typical: new Map() as ReturnType<typeof typicalWeeks> };
    const longest = longestBefore(checkInput.plan, checkInput.runs, today, block.current, checkInput.runner);
    return {
      ideas: ideasFor(block, checkInput, sizing, stage, today, canJog),
      typical: typicalWeeks(block.weeks, block.current, block.race.distance, sizing, runsAWeek(checkInput.goal), longest, weekAims(checkInput)),
    };
  }, [block, checkInput, sizing, stage, today, canJog]);
}

/** The phases as one slim bar, with a dot where the runner is. */
export function PhaseTrack({ block, dark = true }: { block: Block; dark?: boolean }) {
  const n = block.weeks.length;
  const at = Math.min(1, Math.max(0, (block.current - block.start + 0.5) / n));
  return (
    <View style={{ height: 18, justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {block.phases.map((p) => (
          <View key={p.name} style={{ flex: p.endWeek - p.startWeek + 1, height: 8, borderRadius: 4, backgroundColor: PHASES[p.name].color, opacity: p.endWeek < block.current ? 0.45 : 1 }} />
        ))}
      </View>
      {block.status === 'running' && (
        <View style={{ position: 'absolute', left: `${at * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', borderWidth: 5, borderColor: dark ? C.brand : C.ink }} />
      )}
    </View>
  );
}

const CARD_WIDTH = 236;

/** This week's suggestions. In a row on the week view, stacked inside the block. */
export function BlockIdeas({ block, weekIndex, ideas, row }: { block: Block; weekIndex: number; ideas: Idea[]; row?: boolean }) {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const [adding, setAdding] = useState<Idea | null>(null);
  const plan = state.plan!;
  const week = plan.weeks[weekIndex];
  if (block.status === 'after' || addDays(week.startDate, 6) < d.today) return null;
  const phase = PHASES[week.phase];
  const dismissed = state.dismissedIdeas[week.startDate] ?? [];
  const left = ideas.filter((i) => !isAdded(plan, weekIndex, i));
  const open = left.filter((i) => !dismissed.includes(i.id));
  const canRestore = open.length < left.length;
  if (ideas.length > 0 && left.length === 0) return null;
  const cards = open.map((idea) => <IdeaCard key={idea.id} idea={idea} onAdd={() => setAdding(idea)} onDismiss={() => dispatch({ type: 'dismissIdea', week: week.startDate, id: idea.id })} width={row ? CARD_WIDTH : undefined} />);
  const nextEasy = adding && open.find((i) => i.role === 'easy' && i.id !== adding.id);

  return (
    <View style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name="sparkles" size={17} color={phase.color} />
        <Txt v="h3" style={{ flex: 1 }}>Ideas for this week</Txt>
        {canRestore && (
          <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="Bring back dismissed ideas" onPress={() => { tap(); dispatch({ type: 'restoreIdeas', week: week.startDate }); }}>
            <Icon name="refresh" size={20} color={C.muted} />
          </Pressable>
        )}
      </View>
      {open.length === 0 ? (
        <Txt v="small" color={C.inkSoft}>{ideas.length === 0 ? 'Your challenge is close. Rest up, and jog a little if you feel like it.' : 'No ideas left for this week.'}</Txt>
      ) : row ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.lg }} contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.sm }}>
          {cards}
        </ScrollView>
      ) : (
        cards
      )}
      {d.stage < FASTER_STAGE && open.length > 0 && (
        <Pressable accessibilityRole="link" onPress={() => { tap(); router.push('/level'); }}>
          <Txt v="small" color={C.xp} style={{ fontFamily: F.bold }}>All easy for now. Faster runs join in as you keep your weeks. See how</Txt>
        </Pressable>
      )}
      <AddIdeaSheet key={adding?.id ?? 'closed'} idea={adding} weekIndex={weekIndex} onClose={() => setAdding(null)} onEasyFirst={nextEasy ? () => setAdding(nextEasy) : undefined} />
    </View>
  );
}

function IdeaCard({ idea, onAdd, onDismiss, width }: { idea: Idea; onAdd: () => void; onDismiss: () => void; width?: number }) {
  const m = CATALOG[idea.type];
  return (
    <Card style={{ width, flexGrow: 1, padding: S.md, gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <TypeBadge type={idea.type} size={36} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" style={{ fontSize: 15, lineHeight: 19 }}>{idea.title}</Txt>
          <Txt v="tiny" color={C.muted}>{idea.minutes}{idea.variant ? ` · ${LOAD_LABELS[idea.variant.load]}` : ''}</Txt>
        </View>
        <Pressable hitSlop={12} style={{ alignSelf: 'flex-start' }} accessibilityRole="button" accessibilityLabel={`Dismiss ${idea.title}`} onPress={() => { tap(); onDismiss(); }}>
          <Icon name="close" size={20} color={C.muted} />
        </Pressable>
      </View>
      <View style={{ flexGrow: 1, gap: 4 }}>
        <Txt v="small" color={C.inkSoft}>{idea.reason}</Txt>
        {idea.after && <Txt v="tiny" color={m.color}>Next step after {idea.after}</Txt>}
      </View>
      <Button title="Add to a day" icon="add" size="md" variant="outline" color={m.color} onPress={onAdd} />
    </Card>
  );
}

function AddIdeaSheet({ idea, weekIndex, onClose, onEasyFirst }: { idea: Idea | null; weekIndex: number; onClose: () => void; onEasyFirst?: () => void }) {
  const { dispatch } = useStore();
  const { today, checkInput } = useDerived();
  const [picked, setPicked] = useState<string | null>(null);
  const placed = useMemo(() => (idea ? placeIdea(checkInput, weekIndex, idea, today) : null), [checkInput, weekIndex, idea, today]);
  if (!idea || !placed) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;

  const open = placed.days.filter((x) => x.state === 'open');
  const day = placed.days.find((x) => x.date === picked) ?? placed.best ?? open[0];
  const blocked = !day || day.verdict === 'blocked';
  const v = day && VERDICT[day.verdict];
  const note = !day
    ? 'No free days left this week. Move or remove a run first, or try next week.'
    : day.reason || (day.date === placed.best?.date ? 'Fits well with the rest of your week.' : 'This day works too.');

  return (
    <Sheet visible onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <TypeBadge type={idea.type} size={42} />
        <View style={{ flex: 1 }}>
          <Txt v="h2" style={{ fontSize: 19, lineHeight: 24 }}>{placed.trimmed ? CATALOG[idea.type].label : idea.title}</Txt>
          <Txt v="small" color={C.muted}>{day && !day.variant ? formatRange(day.range) : idea.minutes}</Txt>
        </View>
      </View>
      {idea.variant && !placed.trimmed && <Txt v="small" color={C.inkSoft} style={{ marginTop: S.md }}>{idea.variant.howTo}</Txt>}
      {placed.trimmed && (
        <Txt v="small" color={C.inkSoft} style={{ marginTop: S.md }}>
          {idea.title} is more than {placed.trimmed === 'week' ? 'this week has room for' : '10% longer than your longest run lately'}, so this is a size that suits you now.
        </Txt>
      )}

      <Txt v="label" color={C.muted} style={{ marginTop: S.lg, marginBottom: S.sm }}>Which day?</Txt>
      <View style={{ flexDirection: 'row', gap: 5 }}>
        {placed.days.map((x) => (
          <DayCell key={x.date} day={x} best={x.date === placed.best?.date} selected={x.date === day?.date} onPress={() => { tap(x.verdict === 'blocked' ? 'error' : 'light'); setPicked(x.date); }} />
        ))}
      </View>

      <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.md, backgroundColor: v?.bg ?? C.bg, borderRadius: R.md, padding: S.md }}>
        <Icon name={v?.icon ?? 'calendar'} size={18} color={v?.color ?? C.muted} />
        <Txt v="small" color={C.ink} style={{ flex: 1, fontFamily: F.bold }}>{note}</Txt>
      </View>
      {day && <WeekAfter input={checkInput} weekIndex={weekIndex} run={{ range: day.range, steps: day.variant?.steps ?? buildSteps(idea.type, day.range) }} />}
      <View style={{ marginTop: S.lg, gap: S.sm }}>
        {blocked && day?.ruleId === 'A1' && onEasyFirst && <Button title="Add an easy run first" icon="leaf" color={C.success} onPress={onEasyFirst} />}
        {!(blocked && day?.ruleId === 'A1' && onEasyFirst) && (
          <Button
            title={!day ? 'No free days' : blocked ? 'Not on this day' : `Add to ${DAY_LONG[weekday(day.date)]}`}
            icon={blocked ? 'lock-closed' : 'add'}
            disabled={blocked}
            color={C.success}
            onPress={() => {
              tap('success');
              dispatch({ type: 'addRun', weekIndex, date: day.date, workoutType: idea.type, range: day.range, variant: day.variant });
              onClose();
            }}
          />
        )}
      </View>
    </Sheet>
  );
}

const OFF_LABEL = { past: 'past', taken: 'already has a run', race: 'kept clear for your challenge' };

function DayCell({ day, best, selected, onPress }: { day: DayOption; best: boolean; selected: boolean; onPress: () => void }) {
  const off = day.state !== 'open';
  const v = VERDICT[day.verdict];
  const wd = weekday(day.date);
  const status = off ? OFF_LABEL[day.state as keyof typeof OFF_LABEL] : best ? 'best fit' : day.verdict === 'blocked' ? 'not possible' : 'possible';
  return (
    <Pressable style={{ flex: 1 }} disabled={off} onPress={onPress} accessibilityRole="radio" accessibilityLabel={`${DAY_LONG[wd]} ${prettyDate(day.date)}, ${status}`} accessibilityState={{ checked: selected, disabled: off }}>
      <View style={{ alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: R.tile, borderWidth: 2, borderBottomWidth: 4, borderColor: selected && !off ? v.color : C.line, backgroundColor: selected && !off ? v.bg : off ? C.bg : '#fff', opacity: off ? 0.45 : 1 }}>
        <Txt v="tiny" color={C.muted}>{DAY_SHORT[wd]}</Txt>
        <Txt v="h3" color={off || day.verdict === 'blocked' ? C.muted : C.ink}>{Number(day.date.slice(8))}</Txt>
        <Icon name={day.state === 'race' ? 'trophy' : day.state === 'taken' ? 'footsteps' : off ? 'remove' : best ? 'star' : v.icon} size={13} color={off ? C.muted : best ? C.flame : v.color} />
      </View>
    </Pressable>
  );
}
