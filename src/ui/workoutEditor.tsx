/**
 * The one workout editor: used from the catalog, the week builder and a
 * planned run. Easy and long runs are a range; everything else is a warm-up,
 * blocks and a cool-down. Time, effort, XP and the week's rules follow live.
 */
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';

import { CATALOG, formatRange } from '@/domain/catalog';
import { baseXpFor } from '@/domain/habitEngine';
import { minPerKm } from '@/domain/mileage';
import { variantMinutes, estimateLoad, LOAD_LABELS } from '@/domain/workoutLibrary';
import {
  EFFORT_LABEL, MAX_REPS, amount, applyDraft, autoName, draftOf, fitTo, isQuality, maxEffort, newBlock, newRecovery, nudge, ownWorkout, resizeStep, switchRangeUnit, switchUnit, tooLongForType, withEffort,
  type Block, type Draft, type Effort, type Judged, type Session,
} from '@/domain/workoutTweaks';
import type { PlannedWorkout, WorkoutStep } from '@/domain/types';
import { useStore } from '@/state/store';

import { TypeBadge, WorkoutChart } from './graphics';
import { Button, Icon, Pill, Txt, tap } from './kit';
import { VERDICT } from './reschedule';
import { RuleInfo } from './ruleInfo';
import { C, F, R, S } from './theme';

export const LOAD_COLOR = ['', '#16A34A', '#3B82F6', '#D97706', '#EA580C', '#E11D48'];

const EFFORT_FEEL: Record<Effort, string> = {
  1: 'Barely moving. Pure recovery.',
  2: 'You can chat in full sentences.',
  3: 'Working, but in control. Short sentences.',
  4: 'A few words at a time, no more.',
  5: 'No talking. Fast, but still smooth.',
};

export const chartOf = (s: Pick<Session, 'type' | 'steps'>): PlannedWorkout => ({ id: 'preview', weekIndex: 0, date: '', type: s.type, title: '', purpose: '', range: { min: 0, max: 0, unit: 'min' }, steps: s.steps, syncStatus: 'local' });

export const timeText = (s: Session) => (s.range.min === s.range.max && s.range.unit === 'min' ? `${s.range.min} min` : draftOf(s).range ? formatRange(s.range) : `~${variantMinutes(s.steps)} min`);

export interface WorkoutEditorProps {
  /** Where editing starts. */
  session: Session;
  /** What "Reset" goes back to; the session itself when omitted. */
  original?: Session;
  /** Making a new workout from scratch: it is named and scored on its own. */
  creating?: boolean;
  /** How the current version would land in the week. */
  judge?: (s: Session) => Judged;
  /** The longest this run may be on its day, to offer a one-tap fit. */
  maxMinutes?: number;
  /** The runner's easy minutes per km, to trim runs planned by distance. */
  perKm?: number;
  /** Start with the session already trimmed to maxMinutes. */
  startFitted?: boolean;
  /** Offer to keep a copy in "My workouts". */
  canKeep?: boolean;
  saveLabel: string;
  onSave: (s: Session) => void;
  onBack?: () => void;
}

export function WorkoutEditor({ session, original = session, creating, judge, maxMinutes, perKm = minPerKm(), startFitted, canKeep, saveLabel, onSave, onBack }: WorkoutEditorProps) {
  const { dispatch } = useStore();
  const { height } = useWindowDimensions();
  const [draft, setDraft] = useState<Draft>(() => {
    const d = draftOf(session);
    return startFitted && maxMinutes ? fitTo(session, d, maxMinutes, perKm) : d;
  });
  const [name, setName] = useState<string | null>(() => (session.name === autoName(original, draftOf(session)) ? null : session.name));
  const [open, setOpen] = useState(() => Math.max(0, draft.blocks.findIndex((b) => b.work.intensity >= 3)));
  const [keep, setKeep] = useState(false);
  const [aboutXp, setAboutXp] = useState(false);

  const type = session.type;
  const quality = isQuality(type);
  const result = applyDraft(original, draft, name);
  const own = creating ? ownWorkout(result, true) : null;
  const xp = baseXpFor({ type, xpMultiplier: own ? own.xpMultiplier : result.xpMultiplier });
  const load = estimateLoad(result.steps).load;
  const judged = judge?.(result);
  const blocked = judged?.verdict === 'blocked';
  const mins = draft.range ? (draft.range.unit === 'min' ? draft.range.max : draft.range.max * perKm) : variantMinutes(result.steps);
  const canFit = blocked && !!maxMinutes && mins > maxMinutes;
  const changed = result !== original;

  const setBlock = (i: number, b: Block) => setDraft({ ...draft, blocks: draft.blocks.map((x, k) => (k === i ? b : x)) });
  const reset = () => { tap(); setDraft(draftOf(original)); setName(null); };
  const save = () => {
    tap('success');
    if (keep) {
      dispatch({ type: 'saveCustomWorkout', workout: ownWorkout(result) });
      dispatch({ type: 'completeQuest', id: 'custom' });
    }
    if (changed && !creating) dispatch({ type: 'completeQuest', id: 'customize' });
    onSave(result);
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.md }}>
        {onBack && (
          <Pressable hitSlop={10} onPress={() => { tap(); onBack(); }} accessibilityRole="button" accessibilityLabel="Back">
            <Icon name="arrow-back" size={24} color={C.muted} />
          </Pressable>
        )}
        <TypeBadge type={type} size={34} />
        <Txt v="h2" style={{ flex: 1 }}>{creating ? 'Build it your way' : 'Make it yours'}</Txt>
        {changed && !creating && (
          <Pressable hitSlop={10} onPress={reset} accessibilityRole="button" accessibilityLabel="Reset to the original">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="refresh" size={16} color={C.xp} />
              <Txt v="small" color={C.xp} style={{ fontFamily: F.heavy }}>Reset</Txt>
            </View>
          </Pressable>
        )}
      </View>

      <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: S.md, gap: S.sm }}>
        <View style={{ overflow: 'hidden' }}>
          <WorkoutChart workout={chartOf(result)} height={40} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <Pill icon="time" text={timeText(result)} color={C.inkSoft} tint={C.line} />
          <Pill text={LOAD_LABELS[load]} color={LOAD_COLOR[load]} tint={LOAD_COLOR[load] + '1F'} />
          <Pressable hitSlop={8} onPress={() => { tap(); setAboutXp(!aboutXp); }} accessibilityRole="button" accessibilityLabel="How XP is worked out">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Pill icon="star" text={`${xp} XP`} color={C.xp} tint={C.xpTint} />
              <Icon name="information-circle-outline" size={18} color={C.muted} />
            </View>
          </Pressable>
        </View>
        {aboutXp && (
          <Txt v="small" color={C.inkSoft}>
            XP follows how hard the session is: minutes at each effort. A harder version can earn more, an easier one never does.{draft.range ? ' For a range, the short end counts, because that’s when the run is done.' : ''}
          </Txt>
        )}
      </View>

      <ScrollView style={{ maxHeight: Math.max(180, height * 0.4), marginTop: S.md }} contentContainerStyle={{ gap: S.sm, paddingBottom: S.sm }} keyboardShouldPersistTaps="handled">
        <TextInput
          value={name ?? (creating ? '' : autoName(original, draft))}
          onChangeText={setName}
          placeholder={creating ? autoName(original, draft) : 'Give it a name'}
          placeholderTextColor={C.muted}
          accessibilityLabel="Workout name"
          maxLength={60}
          style={{ fontFamily: F.bold, fontSize: 16, color: C.ink, backgroundColor: '#fff', borderWidth: 2, borderColor: C.line, borderRadius: R.md, padding: S.md }}
        />

        {draft.range ? (
          <Panel>
            <Row
              label="From" value={draft.range.min} unit={draft.range.unit}
              onUnit={() => setDraft({ ...draft, range: switchRangeUnit(draft.range!) })}
              onStep={(up) => {
                const r = draft.range!;
                const min = rangeNudge(r.min, r.unit, up);
                setDraft({ ...draft, range: { ...r, min, max: Math.max(min, r.max) } });
              }}
            />
            <Row
              label="To" value={draft.range.max} unit={draft.range.unit}
              onStep={(up) => {
                const r = draft.range!;
                const max = rangeNudge(r.max, r.unit, up);
                setDraft({ ...draft, range: { ...r, max, min: Math.min(max, r.min) } });
              }}
            />
            <Txt v="small" color={C.muted}>A range to land in, not a target to hit. Anywhere inside it is a full run.</Txt>
          </Panel>
        ) : (
          <>
            <EdgeRow kind="warm" step={draft.warm} quality={quality} onChange={(warm) => setDraft({ ...draft, warm })} />
            {draft.blocks.map((b, i) => (
              <BlockCard
                key={i}
                type={type}
                block={b}
                open={open === i}
                onToggle={() => { tap(); setOpen(open === i ? -1 : i); }}
                onChange={(next) => setBlock(i, next)}
                onRemove={draft.blocks.length > 1 ? () => { tap(); setDraft({ ...draft, blocks: draft.blocks.filter((_, k) => k !== i) }); setOpen(-1); } : undefined}
              />
            ))}
            {(quality || type === 'longpace') && type !== 'timetrial' && draft.blocks.length < 8 && (
              <Button title="Add a block" icon="add" variant="ghost" color={C.xp} onPress={() => { setDraft({ ...draft, blocks: [...draft.blocks, newBlock()] }); setOpen(draft.blocks.length); }} />
            )}
            <EdgeRow kind="cool" step={draft.cool} quality={quality} onChange={(cool) => setDraft({ ...draft, cool })} />
            {quality && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Txt v="small" color={C.muted} style={{ flex: 1 }}>Hard sessions keep a warm-up and cool-down. Your legs will thank you.</Txt>
                <RuleInfo id="A6" />
              </View>
            )}
          </>
        )}

        {canKeep && (
          <Pressable onPress={() => { tap(); setKeep(!keep); }} accessibilityRole="checkbox" accessibilityLabel="Save as my workout" accessibilityState={{ checked: keep }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: S.sm }}>
              <Icon name={keep ? 'checkbox' : 'square-outline'} size={24} color={keep ? C.xp : C.lineDark} />
              <View style={{ flex: 1 }}>
                <Txt v="h3" style={{ fontSize: 15 }}>Save as my workout</Txt>
                <Txt v="small" color={C.muted}>Keeps this version in the catalog, to use again.</Txt>
              </View>
            </View>
          </Pressable>
        )}
      </ScrollView>

      {judged && <VerdictNote judged={judged} />}
      {canFit && (
        <Button title={`Trim it to ${maxMinutes} min`} icon="contract" size="md" variant="outline" color={C.xp} style={{ marginTop: S.sm }} onPress={() => setDraft(fitTo(original, draft, maxMinutes!, perKm))} />
      )}
      <Button title={blocked ? 'Not on this day' : saveLabel} icon={blocked ? 'lock-closed' : 'checkmark'} color={C.success} disabled={blocked} style={{ marginTop: S.md }} onPress={save} />
    </View>
  );
}

const rangeNudge = (v: number, unit: 'km' | 'min', up: boolean) => {
  const step = unit === 'km' ? 0.5 : 5;
  const n = up ? Math.floor(v / step + 1.0001) * step : Math.ceil(v / step - 1.0001) * step;
  return Math.min(unit === 'km' ? 42 : 240, Math.max(unit === 'km' ? 1 : 5, Math.round(n * 10) / 10));
};

/** What the week's rules say about a choice, with a way to read why. */
export function VerdictNote({ judged, good = 'Fits well with the rest of your week.' }: { judged: Judged; good?: string }) {
  const v = VERDICT[judged.verdict];
  const dark = { good: C.successDark, ok: '#1D4ED8', warn: '#B45309', blocked: '#B91C1C' }[judged.verdict];
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, marginTop: S.sm, backgroundColor: v.bg, borderRadius: R.md, padding: S.md }}>
      <Icon name={judged.verdict === 'blocked' ? 'lock-closed' : v.icon} size={18} color={v.color} />
      <Txt v="small" color={dark} style={{ flex: 1, fontFamily: F.bold }}>{judged.reason || good}</Txt>
      {judged.ruleId && <RuleInfo id={judged.ruleId} color={dark} />}
    </View>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <View style={{ borderWidth: 2, borderColor: C.line, borderRadius: R.md, padding: S.md, gap: S.sm }}>{children}</View>;
}

/** Hard sessions need at least 10 minutes of warm-up; other runs can do without. */
function EdgeRow({ kind, step, quality, onChange }: { kind: 'warm' | 'cool'; step?: WorkoutStep; quality: boolean; onChange: (s: WorkoutStep | undefined) => void }) {
  if (!step) return null;
  const min = quality ? (kind === 'warm' ? 10 : 5) : 0;
  return (
    <Panel>
      <Row label={kind === 'warm' ? 'Warm-up' : 'Cool-down'} value={step.value} unit={step.unit} atMin={step.value <= min} onStep={(up) => onChange({ ...step, value: Math.min(30, nudge(step.value, step.unit, up, min)) })} />
    </Panel>
  );
}

/** The step's label without its amount, which is already shown next to it. */
const plainLabel = (s: WorkoutStep) => {
  const text = s.label.replace(amount(s), '').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : EFFORT_LABEL[s.intensity];
};

function BlockCard({ type, block: b, open, onToggle, onChange, onRemove }: { type: Session['type']; block: Block; open: boolean; onToggle: () => void; onChange: (b: Block) => void; onRemove?: () => void }) {
  const hard = b.work.intensity >= 3;
  const repeats = type !== 'timetrial' && (!!b.recover || b.reps > 1 || (hard && type !== 'long'));
  const color = hard ? CATALOG[type].color : C.lineDark;
  const setWork = (work: WorkoutStep) => { if (!tooLongForType(type, work)) onChange({ ...b, work }); };
  const efforts = ([3, 4, 5] as Effort[]).filter((n) => n <= maxEffort(type));
  return (
    <View style={{ borderWidth: 2, borderColor: open ? color : C.line, borderRadius: R.md, overflow: 'hidden' }}>
      <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={`Edit ${b.work.label}`} accessibilityState={{ expanded: open }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, padding: S.md }}>
          <View style={{ width: 8, height: 26, borderRadius: 4, backgroundColor: color }} />
          <View style={{ flex: 1 }}>
            <Txt v="h3" style={{ fontSize: 15 }}>{b.reps > 1 ? `${b.reps} × ` : ''}{amount(b.work)}</Txt>
            <Txt v="small" color={C.muted} numberOfLines={1}>{plainLabel(b.work)}{b.recover?.value ? ` · ${amount(b.recover)} between` : ''}</Txt>
          </View>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
        </View>
      </Pressable>
      {open && (
        <View style={{ paddingHorizontal: S.md, paddingBottom: S.md, gap: S.sm }}>
          {repeats && (
            <Row
              label="Repeats" value={b.reps} atMin={b.reps <= 1}
              onStep={(up) => {
                const reps = Math.max(1, Math.min(Math.max(MAX_REPS, b.was.repeat ?? 0), b.reps + (up ? 1 : -1)));
                onChange({ ...b, reps, recover: b.recover ?? (reps > 1 ? newRecovery() : undefined) });
              }}
            />
          )}
          <Row label={hard ? 'Work' : 'Length'} value={b.work.value} unit={b.work.unit} onUnit={() => setWork(switchUnit(b.work))} onStep={(up) => setWork(resizeStep(b.work, nudge(b.work.value, b.work.unit, up, SMALLEST[b.work.unit]), b.work.unit))} />
          {b.recover && (
            <Row label={b.recover.kind === 'walk' ? 'Walk break' : 'Recovery'} value={b.recover.value} unit={b.recover.unit} atMin={b.recover.value <= SMALLEST[b.recover.unit]} onUnit={() => onChange({ ...b, recover: switchUnit(b.recover!) })} onStep={(up) => onChange({ ...b, recover: resizeStep(b.recover!, nudge(b.recover!.value, b.recover!.unit, up, SMALLEST[b.recover!.unit]), b.recover!.unit) })} />
          )}
          {hard && efforts.length > 1 && type !== 'timetrial' && (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {efforts.map((n) => {
                  const on = b.work.intensity === n;
                  return (
                    <Pressable key={n} style={{ flex: 1 }} onPress={() => { tap(); onChange(withEffort(b, n)); }} accessibilityRole="radio" accessibilityLabel={`Effort: ${EFFORT_LABEL[n]}`} accessibilityState={{ checked: on }}>
                      <View style={{ minHeight: 40, borderRadius: R.chip, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? LOAD_COLOR[n] : C.bg }}>
                        <Txt v="small" color={on ? '#fff' : C.inkSoft} style={{ fontFamily: F.heavy }}>{EFFORT_LABEL[n]}</Txt>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <Txt v="small" color={C.inkSoft}>{EFFORT_FEEL[b.work.intensity]}</Txt>
            </View>
          )}
          {type === 'strides' && hard && <Txt v="small" color={C.muted}>Strides stay under a minute, so the day stays easy.</Txt>}
          {onRemove && (
            <Pressable onPress={onRemove} hitSlop={6} accessibilityRole="button" accessibilityLabel="Remove this block">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
                <Icon name="trash-outline" size={16} color={C.muted} />
                <Txt v="small" color={C.muted}>Remove this block</Txt>
              </View>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const SMALLEST: Record<WorkoutStep['unit'], number> = { min: 1, km: 0.5, s: 5, m: 50 };

function Row({ label, value, unit, atMin, onStep, onUnit }: { label: string; value: number; unit?: WorkoutStep['unit']; atMin?: boolean; onStep: (up: boolean) => void; onUnit?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
      <Txt v="small" color={C.inkSoft} style={{ flex: 1, fontFamily: F.bold }}>{label}</Txt>
      {unit && onUnit && (
        <Pressable hitSlop={6} onPress={() => { tap(); onUnit(); }} accessibilityRole="button" accessibilityLabel={`${label}: change unit`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 5, borderRadius: R.pill, backgroundColor: C.bg }}>
            <Icon name="swap-horizontal" size={12} color={C.muted} />
            <Txt v="tiny" color={C.inkSoft}>{unit}</Txt>
          </View>
        </Pressable>
      )}
      <StepButton icon="remove-circle" label={`Less ${label.toLowerCase()}`} color={atMin ? C.line : C.lineDark} disabled={atMin} onPress={() => onStep(false)} />
      <Txt v="h3" center style={{ minWidth: 66 }}>{value}{unit ? ` ${unit}` : ''}</Txt>
      <StepButton icon="add-circle" label={`More ${label.toLowerCase()}`} color={C.xp} onPress={() => onStep(true)} />
    </View>
  );
}

function StepButton({ icon, label, color, disabled, onPress }: { icon: string; label: string; color: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable hitSlop={8} disabled={disabled} onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}>
      {({ pressed }) => <Icon name={icon} size={32} color={color} style={{ opacity: pressed ? 0.6 : 1 }} />}
    </Pressable>
  );
}
