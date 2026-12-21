/**
 * Workout catalog: concrete sessions in every category, ordered from gentle
 * to very hard, with how to run them and why. Runners can also make their
 * own within a category; harder sessions earn more XP.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CATALOG, UNLOCK_PATH } from '@/domain/catalog';
import type { PlannedWorkout, WorkoutStep, WorkoutType } from '@/domain/types';
import { FAMILY_LABELS, LOAD_LABELS, WORKOUT_LIBRARY, buildCustomVariant, variantById, type CustomBlock, type CustomUnit, type WorkoutFamily, type WorkoutVariant } from '@/domain/workoutLibrary';
import { useDerived, useStore } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { TypeBadge, WorkoutChart } from '@/ui/graphics';
import { Button, Card, Chip, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

const FAMILY_ORDER: WorkoutFamily[] = ['easy', 'long', 'runwalk', 'tempo', 'progression', 'threshold', 'fartlek', 'vo2max', 'speed', 'racepace', 'longpace', 'strides', 'hills', 'timetrial'];
const LOAD_COLOR = ['', '#22C55E', '#3B82F6', '#F59E0B', '#F97316', '#E11D48'];
const CUSTOM_TYPES: WorkoutType[] = ['easy', 'long', 'tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'hills'];

const asWorkout = (type: WorkoutType, steps: WorkoutStep[], id: string): PlannedWorkout => ({ id, weekIndex: 0, date: '', type, title: '', purpose: '', range: { min: 0, max: 0, unit: 'min' }, steps, syncStatus: 'local' });

export default function Catalog() {
  const { create } = useLocalSearchParams<{ create?: string }>();
  const { state } = useStore();
  const d = useDerived();
  const beginner = state.runner.mode === 'beginner';
  const [family, setFamily] = useState<WorkoutFamily | 'all'>('all');
  const [building, setBuilding] = useState(!!create);

  const families = FAMILY_ORDER.filter((f) => f !== 'runwalk' || state.runner.experience === 'none');
  const shown = family === 'all' ? families : [family];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, paddingBottom: 80 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <CloseButton icon="arrow-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan'))} />
          <Txt v="h1" style={{ flex: 1 }}>Workout catalog</Txt>
        </View>
        <Txt v="body" color={C.inkSoft} style={{ marginTop: S.sm }}>
          Pick any of these when you add a run. Each category runs from gentle to very hard, and harder sessions earn more XP.
        </Txt>

        <View style={{ marginTop: S.lg }}>
          {building ? (
            <Builder onDone={() => setBuilding(false)} />
          ) : (
            <Button title="Make your own workout" icon="construct" variant="outline" color={C.xp} onPress={() => setBuilding(true)} />
          )}
        </View>

        {state.customWorkouts.length > 0 && (
          <>
            <SectionTitle>My workouts</SectionTitle>
            <View style={{ gap: S.sm }}>
              {state.customWorkouts.map((c) => (
                <MyWorkout key={c.id} id={c.id} />
              ))}
            </View>
          </>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.xl }} contentContainerStyle={{ gap: S.sm }}>
          <Chip label="All" selected={family === 'all'} onPress={() => setFamily('all')} />
          {families.map((f) => (
            <Chip key={f} label={FAMILY_LABELS[f]} selected={family === f} onPress={() => setFamily(f)} />
          ))}
        </ScrollView>

        {shown.map((f) => {
          const items = WORKOUT_LIBRARY.filter((v) => v.family === f).sort((a, b) => a.load - b.load || a.approxMinutes - b.approxMinutes);
          if (items.length === 0) return null;
          const type = items[0].type;
          const locked = beginner && CATALOG[type].unlockStage > d.stage;
          return (
            <View key={f} style={{ marginTop: S.xl }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.sm }}>
                <TypeBadge type={type} size={32} />
                <View style={{ flex: 1 }}>
                  <Txt v="h2">{FAMILY_LABELS[f]}</Txt>
                  {CATALOG[type].optional && <Txt v="tiny" color="#B45309">{CATALOG[type].optional}</Txt>}
                </View>
              </View>
              {locked ? (
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, opacity: 0.7 }}>
                  <Icon name="lock-closed" size={22} color={C.muted} />
                  <Txt v="small" color={C.muted} style={{ flex: 1 }}>
                    {items.length} sessions unlock at level {UNLOCK_PATH[CATALOG[type].unlockStage].level} with {UNLOCK_PATH[CATALOG[type].unlockStage].keptWeeks} kept weeks.
                  </Txt>
                </Card>
              ) : (
                <View style={{ gap: S.sm }}>
                  {items.map((v, i) => (
                    <Rise key={v.id} delay={i * 30}>
                      <VariantCard v={v} />
                    </Rise>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function VariantCard({ v }: { v: WorkoutVariant }) {
  const [open, setOpen] = useState(false);
  const alt = v.alternativeId ? variantById(v.alternativeId) : undefined;
  return (
    <Card onPress={() => setOpen(!open)} style={{ paddingVertical: S.md, gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 8, alignSelf: 'stretch', borderRadius: 4, backgroundColor: LOAD_COLOR[v.load] }} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" style={{ fontSize: 16 }}>{v.name}</Txt>
          <Txt v="small" color={C.inkSoft} numberOfLines={open ? undefined : 2}>{v.summary}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            <Pill text={LOAD_LABELS[v.load]} color={LOAD_COLOR[v.load]} tint={LOAD_COLOR[v.load] + '1F'} />
            <Pill text={`~${v.approxMinutes} min`} color={C.inkSoft} tint={C.line} />
            {v.xpMultiplier > 1 && <Pill text={`×${v.xpMultiplier.toFixed(2).replace(/0$/, '')} XP`} color={C.xp} tint={C.xpTint} />}
            {v.advanced && <Pill text="Advanced" color="#B45309" tint={C.warnTint} />}
            {v.raceFocus?.length ? <Pill text={v.raceFocus.map((r) => r.toUpperCase()).join(' · ')} color="#0EA5E9" tint="#E5F6FE" /> : null}
          </View>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
      </View>
      {open && (
        <View style={{ gap: S.sm }}>
          <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: S.sm }}>
            <WorkoutChart workout={asWorkout(v.type, v.steps, v.id)} height={36} />
          </View>
          <Txt v="small" color={C.ink}><Txt v="small" style={{ fontFamily: F.black }}>How to run it: </Txt>{v.howTo}</Txt>
          <Txt v="small" color={C.inkSoft}><Txt v="small" style={{ fontFamily: F.black }}>Why: </Txt>{v.why}</Txt>
          {alt && <Txt v="small" color="#B45309"><Txt v="small" style={{ fontFamily: F.black }}>Simpler option: </Txt>{alt.name}. {alt.summary}</Txt>}
          <Txt v="tiny" color={C.muted}>Source: {v.source} · Evidence: {v.evidence}</Txt>
        </View>
      )}
    </Card>
  );
}

function MyWorkout({ id }: { id: string }) {
  const { state, dispatch } = useStore();
  const c = state.customWorkouts.find((x) => x.id === id);
  if (!c) return null;
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
      <TypeBadge type={c.type} size={34} />
      <View style={{ flex: 1 }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{c.name}</Txt>
        <Txt v="tiny" color={C.muted}>{CATALOG[c.type].label}{c.xpMultiplier > 1 ? ` · ×${c.xpMultiplier} XP` : ''}</Txt>
      </View>
      <Pressable hitSlop={8} onPress={() => { tap(); dispatch({ type: 'removeCustomWorkout', id }); }}>
        <Icon name="trash-outline" size={20} color={C.muted} />
      </Pressable>
    </Card>
  );
}

const UNITS: CustomUnit[] = ['min', 's', 'km', 'm'];

/** Build a workout from repeat blocks inside one category. */
function Builder({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useStore();
  const [type, setType] = useState<WorkoutType>('threshold');
  const [name, setName] = useState('');
  const [blocks, setBlocks] = useState<CustomBlock[]>([{ reps: 4, work: { value: 5, unit: 'min' }, recover: { value: 90, unit: 's' }, intensity: 4 }]);
  const variant = useMemo(() => buildCustomVariant({ type, name: name || `My ${CATALOG[type].label.toLowerCase()}`, blocks }), [type, name, blocks]);
  const types = CUSTOM_TYPES.filter((t) => state.runner.mode !== 'beginner' || CATALOG[t].unlockStage === 0);
  const update = (i: number, patch: Partial<CustomBlock>) => setBlocks(blocks.map((b, k) => (k === i ? { ...b, ...patch } : b)));

  return (
    <Card color={C.xpTint} border="#D6D0FF" style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt v="h2" style={{ flex: 1 }}>Make your own</Txt>
        <Pressable hitSlop={10} onPress={onDone}><Icon name="close" size={24} color={C.muted} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {types.map((t) => (
          <Chip key={t} label={CATALOG[t].short} selected={type === t} onPress={() => setType(t)} color={C.xp} />
        ))}
      </View>
      <TextInput value={name} onChangeText={setName} placeholder="Name it (e.g. Tuesday cruise intervals)" placeholderTextColor={C.muted} style={{ fontFamily: F.bold, fontSize: 16, color: C.ink, backgroundColor: '#fff', borderWidth: 2, borderColor: C.line, borderRadius: R.md, padding: S.md }} />
      {blocks.map((b, i) => (
        <View key={i} style={{ backgroundColor: '#fff', borderRadius: R.md, padding: S.md, gap: S.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <Txt v="label" color={C.muted} style={{ flex: 1 }}>Block {i + 1}</Txt>
            {blocks.length > 1 && (
              <Pressable hitSlop={8} onPress={() => setBlocks(blocks.filter((_, k) => k !== i))}><Icon name="trash-outline" size={18} color={C.muted} /></Pressable>
            )}
          </View>
          <NumRow label="Repeats" value={b.reps} step={1} min={1} onChange={(reps) => update(i, { reps })} />
          <NumRow label="Work" value={b.work.value} step={b.work.unit === 's' || b.work.unit === 'm' ? (b.work.unit === 'm' ? 100 : 15) : b.work.unit === 'km' ? 0.5 : 1} min={0} unit={b.work.unit} onUnit={(unit) => update(i, { work: { ...b.work, unit } })} onChange={(value) => update(i, { work: { ...b.work, value } })} />
          <NumRow label="Recovery jog" value={b.recover?.value ?? 0} step={b.recover?.unit === 's' ? 15 : 1} min={0} unit={b.recover?.unit ?? 's'} onUnit={(unit) => update(i, { recover: { value: b.recover?.value ?? 0, unit } })} onChange={(value) => update(i, { recover: { value, unit: b.recover?.unit ?? 's' } })} />
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Txt v="small" color={C.inkSoft} style={{ width: 92 }}>Effort</Txt>
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <Pressable key={n} onPress={() => update(i, { intensity: n })} style={{ flex: 1 }}>
                <View style={{ height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: b.intensity === n ? LOAD_COLOR[n] : C.bg }}>
                  <Txt v="tiny" color={b.intensity === n ? '#fff' : C.muted}>{n}</Txt>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
      <Button title="Add a block" icon="add" size="md" variant="outline" color={C.xp} onPress={() => setBlocks([...blocks, { reps: 1, work: { value: 10, unit: 'min' }, intensity: 3 }])} />
      <View style={{ backgroundColor: '#fff', borderRadius: R.md, padding: S.md, gap: S.sm }}>
        <WorkoutChart workout={asWorkout(type, variant.steps, 'preview')} height={36} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Pill text={LOAD_LABELS[variant.load]} color={LOAD_COLOR[variant.load]} tint={LOAD_COLOR[variant.load] + '1F'} />
          <Pill text={`~${variant.approxMinutes} min`} color={C.inkSoft} tint={C.line} />
          <Pill text={`×${variant.xpMultiplier} XP`} color={C.xp} tint={C.xpTint} />
        </View>
        {['tempo', 'threshold', 'intervals', 'vo2max', 'racepace', 'hills'].includes(type) && <Txt v="tiny" color={C.muted}>A 10 to 15 min warm-up and cool-down are added for you.</Txt>}
      </View>
      <Button
        title="Save workout"
        icon="checkmark"
        color={C.success}
        disabled={blocks.every((b) => b.work.value <= 0)}
        onPress={() => {
          dispatch({ type: 'saveCustomWorkout', workout: { id: variant.id, type, name: variant.name, summary: variant.summary, steps: variant.steps, xpMultiplier: variant.xpMultiplier } });
          onDone();
        }}
      />
      <Txt v="tiny" color={C.muted} center>Saved workouts show up when you add a run of this kind.</Txt>
    </Card>
  );
}

function NumRow({ label, value, step, min, unit, onChange, onUnit }: { label: string; value: number; step: number; min: number; unit?: CustomUnit; onChange: (n: number) => void; onUnit?: (u: CustomUnit) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
      <Txt v="small" color={C.inkSoft} style={{ width: 92 }}>{label}</Txt>
      <Pressable hitSlop={6} onPress={() => onChange(Math.max(min, Math.round((value - step) * 10) / 10))}><Icon name="remove-circle" size={26} color={C.lineDark} /></Pressable>
      <Txt v="h3" style={{ minWidth: 44, textAlign: 'center' }}>{value}</Txt>
      <Pressable hitSlop={6} onPress={() => onChange(Math.round((value + step) * 10) / 10)}><Icon name="add-circle" size={26} color={C.xp} /></Pressable>
      {unit && onUnit && (
        <Pressable onPress={() => onUnit(UNITS[(UNITS.indexOf(unit) + 1) % UNITS.length])} style={{ marginLeft: 'auto' }}>
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: C.bg }}>
            <Txt v="tiny" color={C.inkSoft}>{unit} ⇄</Txt>
          </View>
        </Pressable>
      )}
    </View>
  );
}
