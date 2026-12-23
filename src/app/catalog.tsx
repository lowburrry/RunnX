/**
 * Workout catalog: concrete sessions in every category, from gentle to very
 * hard, with how to run them and why. Search or filter, add one to a day, or
 * make your own.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CATALOG } from '@/domain/catalog';
import { TOP_STAGE } from '@/domain/compass';
import { typesFor } from '@/domain/guardrails';
import { defaultRange } from '@/domain/planEngine';
import type { WorkoutType } from '@/domain/types';
import { FAMILY_LABELS, LOAD_LABELS, WORKOUT_LIBRARY, estimateLoad, variantById, type RaceFocus, type WorkoutFamily, type WorkoutLoad, type WorkoutVariant } from '@/domain/workoutLibrary';
import { ofOwn, ofVariant, ownWorkout, sessionMinutes, standardSession, type Session } from '@/domain/workoutTweaks';
import { useDerived, useStore } from '@/state/store';
import { AddToWeek } from '@/ui/addToWeek';
import { CloseButton, Sheet } from '@/ui/chrome';
import { StageGate } from '@/ui/compass';
import { TypeBadge, WorkoutChart } from '@/ui/graphics';
import { Button, Card, Chip, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';
import { LOAD_COLOR, WorkoutEditor, chartOf, timeText } from '@/ui/workoutEditor';

const FAMILY_ORDER: WorkoutFamily[] = ['easy', 'long', 'runwalk', 'tempo', 'progression', 'threshold', 'fartlek', 'vo2max', 'speed', 'racepace', 'longpace', 'strides', 'hills', 'timetrial'];

const LENGTHS = [
  { label: 'Up to 40 min', fits: (m: number) => m <= 40 },
  { label: '40–60 min', fits: (m: number) => m > 40 && m <= 60 },
  { label: 'Over 60 min', fits: (m: number) => m > 60 },
];
const RACES: { id: RaceFocus; label: string }[] = [
  { id: 'mile', label: 'Mile' },
  { id: '5k', label: '5 km' },
  { id: '10k', label: '10 km' },
  { id: 'half', label: 'Half' },
  { id: 'marathon', label: 'Marathon' },
];

interface Filters {
  length?: number;
  load?: WorkoutLoad;
  race?: RaceFocus;
}

/** One workout as a card shows it, from the library or the runner's own. */
interface Item {
  session: Session;
  load: WorkoutLoad;
  minutes: number;
  variant?: WorkoutVariant;
}

const stageOf = (items: Item[]) => Math.min(CATALOG[items[0].session.type].unlockStage, TOP_STAGE);

const fromLibrary = (v: WorkoutVariant): Item => ({ session: ofVariant(v), load: v.load, minutes: v.approxMinutes, variant: v });
const LIBRARY = WORKOUT_LIBRARY.map(fromLibrary);

function matches({ session, load, minutes, variant }: Item, f: Filters, query: string): boolean {
  if (f.length !== undefined && !LENGTHS[f.length].fits(minutes)) return false;
  if (f.load && load !== f.load) return false;
  if (f.race && !variant?.raceFocus?.includes(f.race)) return false;
  const text = `${session.name} ${session.summary} ${CATALOG[session.type].label} ${variant ? FAMILY_LABELS[variant.family] : 'my own'}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}

export default function Catalog() {
  const { create } = useLocalSearchParams<{ create?: string }>();
  const { state, dispatch } = useStore();
  const d = useDerived();
  const [family, setFamily] = useState<WorkoutFamily | 'all'>('all');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [filtering, setFiltering] = useState(false);
  const [building, setBuilding] = useState(!!create);
  const [adding, setAdding] = useState<Session | null>(null);

  const own = useMemo(() => state.customWorkouts.map((c): Item => ({ session: ofOwn(c), load: estimateLoad(c.steps).load, minutes: sessionMinutes(ofOwn(c)) })), [state.customWorkouts]);
  const active = Object.values(filters).filter((x) => x !== undefined).length;
  const searching = active > 0 || !!query.trim();
  const families = FAMILY_ORDER.filter((f) => f !== 'runwalk' || state.runner.experience === 'none');
  const groups = (family === 'all' ? families : [family])
    .map((f) => ({ f, items: LIBRARY.filter((x) => x.variant?.family === f && matches(x, filters, query.trim())).sort((a, b) => a.load - b.load || a.minutes - b.minutes) }))
    .filter((g) => g.items.length > 0);
  const mine = family === 'all' ? own.filter((x) => matches(x, filters, query.trim())) : [];
  const clear = () => { setFilters({}); setQuery(''); setFamily('all'); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <CloseButton icon="arrow-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan'))} />
          <Txt v="h1" style={{ flex: 1 }}>Workout catalog</Txt>
        </View>
        <Txt v="body" color={C.inkSoft} style={{ marginTop: S.sm }}>
          Find one you like, put it on a day, and change anything you want. Harder sessions earn more XP.
        </Txt>

        <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.lg }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.sm, backgroundColor: '#fff', borderWidth: 2, borderColor: C.line, borderRadius: R.md, paddingHorizontal: S.md }}>
            <Icon name="search" size={18} color={C.muted} />
            <TextInput value={query} onChangeText={setQuery} placeholder="Search workouts" placeholderTextColor={C.muted} accessibilityLabel="Search workouts" style={{ flex: 1, minWidth: 0, fontFamily: F.bold, fontSize: 16, color: C.ink, paddingVertical: 12 }} />
          </View>
          <Pressable onPress={() => { tap(); setFiltering(!filtering); }} accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{ expanded: filtering }}>
            <View style={{ height: 50, paddingHorizontal: S.md, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: R.md, borderWidth: 2, borderColor: filtering || active ? C.brand : C.line, backgroundColor: filtering || active ? C.brandTint : '#fff' }}>
              <Icon name="options" size={20} color={filtering || active ? C.brand : C.inkSoft} />
              {active > 0 && <Txt v="h3" color={C.brand} style={{ fontSize: 15 }}>{active}</Txt>}
            </View>
          </Pressable>
        </View>
        {filtering && (
          <Rise style={{ marginTop: S.sm }}>
            <Card style={{ gap: S.md, padding: S.md }}>
              <FilterRow title="How long" options={LENGTHS.map((l, i) => ({ id: i, label: l.label }))} value={filters.length} onChange={(length) => setFilters({ ...filters, length })} />
              <FilterRow title="How hard" options={([1, 2, 3, 4, 5] as const).map((id) => ({ id, label: LOAD_LABELS[id] }))} value={filters.load} onChange={(load) => setFilters({ ...filters, load })} />
              <FilterRow title="Good for a" options={RACES} value={filters.race} onChange={(race) => setFilters({ ...filters, race })} />
            </Card>
          </Rise>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: S.md, marginHorizontal: -S.lg }} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.lg }}>
          <Chip label="All" selected={family === 'all'} onPress={() => setFamily('all')} />
          {families.map((f) => (
            <Chip key={f} label={FAMILY_LABELS[f]} selected={family === f} onPress={() => setFamily(f)} />
          ))}
        </ScrollView>

        {!searching && family === 'all' && (
          <View style={{ marginTop: S.lg }}>
            <Button title="Make your own workout" icon="construct" variant="outline" color={C.xp} onPress={() => setBuilding(true)} />
          </View>
        )}

        {mine.length > 0 && (
          <>
            <SectionTitle>My workouts</SectionTitle>
            <View style={{ gap: S.sm }}>
              {mine.map((x) => (
                <WorkoutCard key={x.session.variantId} item={x} onAdd={() => setAdding(x.session)} onDelete={() => dispatch({ type: 'removeCustomWorkout', id: x.session.variantId! })} />
              ))}
            </View>
          </>
        )}

        {groups.length === 0 && mine.length === 0 && (
          <Card style={{ marginTop: S.xl, alignItems: 'center', gap: S.md }}>
            <Icon name="search" size={30} color={C.muted} />
            <Txt v="h3" center>Nothing matches that yet</Txt>
            <Txt v="small" color={C.inkSoft} center>Try fewer filters, or build exactly what you’re after.</Txt>
            <Button title="Clear everything" size="md" variant="outline" color={C.brand} onPress={clear} />
          </Card>
        )}

        {groups.filter((g) => stageOf(g.items) <= d.stage).map(({ f, items }) => {
          const type = items[0].session.type;
          return (
            <View key={f} style={{ marginTop: S.xl }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.sm }}>
                <TypeBadge type={type} size={32} />
                <Txt v="h2" style={{ flex: 1 }}>{FAMILY_LABELS[f]}</Txt>
              </View>
              <View style={{ gap: S.sm }}>
                {items.map((x, i) => (
                  <Rise key={x.session.variantId} delay={Math.min(i, 6) * 30}>
                    <WorkoutCard item={x} onAdd={() => setAdding(x.session)} />
                  </Rise>
                ))}
              </View>
            </View>
          );
        })}

        {[...new Set(groups.map((g) => stageOf(g.items)))].filter((s) => s > d.stage).sort().map((s) => {
          const later = groups.filter((g) => stageOf(g.items) === s);
          const count = later.reduce((n, g) => n + g.items.length, 0);
          return (
            <View key={s} style={{ marginTop: S.xl, gap: S.sm }}>
              <Txt v="small" color={C.inkSoft} style={{ fontFamily: F.bold }}>
                {later.map((g) => FAMILY_LABELS[g.f]).join(', ')}: {count} workout{count === 1 ? '' : 's'}
              </Txt>
              <StageGate stage={s} title={later.length === 1 ? FAMILY_LABELS[later[0].f] : undefined} />
            </View>
          );
        })}
      </ScrollView>
      <AddToWeek session={adding} onClose={() => setAdding(null)} />
      <Sheet visible={building} onClose={() => setBuilding(false)}>
        {building && <Builder onDone={(made) => { setBuilding(false); if (made) setAdding(made); }} />}
      </Sheet>
    </SafeAreaView>
  );
}

function FilterRow<T extends string | number>({ title, options, value, onChange }: { title: string; options: { id: T; label: string }[]; value?: T; onChange: (v: T | undefined) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt v="label" color={C.muted}>{title}</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Pressable key={o.id} onPress={() => { tap(); onChange(on ? undefined : o.id); }} accessibilityRole="checkbox" accessibilityLabel={`${title}: ${o.label}`} accessibilityState={{ checked: on }}>
              <View style={{ paddingHorizontal: S.md, paddingVertical: 9, borderRadius: R.pill, borderWidth: 2, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brandTint : '#fff' }}>
                <Txt v="small" color={on ? C.brandDark : C.inkSoft} style={{ fontFamily: F.heavy }}>{o.label}</Txt>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function WorkoutCard({ item, onAdd, onDelete }: { item: Item; onAdd: () => void; onDelete?: () => void }) {
  const [open, setOpen] = useState(false);
  const { session, load, variant: v } = item;
  const alt = v?.alternativeId ? variantById(v.alternativeId) : undefined;
  const xp = session.xpMultiplier ?? 1;
  return (
    <Card onPress={() => setOpen(!open)} style={{ paddingVertical: S.md, gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 8, alignSelf: 'stretch', borderRadius: 4, backgroundColor: LOAD_COLOR[load] }} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" style={{ fontSize: 16 }}>{session.name}</Txt>
          <Txt v="small" color={C.inkSoft} numberOfLines={open ? undefined : 2}>{session.summary}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            <Pill text={LOAD_LABELS[load]} color={LOAD_COLOR[load]} tint={LOAD_COLOR[load] + '1F'} />
            <Pill text={timeText(session)} color={C.inkSoft} tint={C.line} />
            {xp > 1 && <Pill text={`×${xp.toFixed(2).replace(/0$/, '')} XP`} color={C.xp} tint={C.xpTint} />}
            {v?.advanced && <Pill text="Advanced" color="#B45309" tint={C.warnTint} />}
            {v?.raceFocus?.length ? <Pill text={v.raceFocus.map((r) => RACES.find((x) => x.id === r)?.label).join(' · ')} color="#0369A1" tint="#E5F6FE" /> : null}
          </View>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={C.muted} />
      </View>
      {open && (
        <View style={{ gap: S.sm }}>
          <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: S.sm, overflow: 'hidden' }}>
            <WorkoutChart workout={chartOf(session)} height={36} />
          </View>
          {v && <Txt v="small" color={C.ink}><Txt v="small" style={{ fontFamily: F.black }}>How to run it: </Txt>{v.howTo}</Txt>}
          {v && <Txt v="small" color={C.inkSoft}><Txt v="small" style={{ fontFamily: F.black }}>Why: </Txt>{v.why}</Txt>}
          {alt && <Txt v="small" color="#B45309"><Txt v="small" style={{ fontFamily: F.black }}>Simpler option: </Txt>{alt.name}. {alt.summary}</Txt>}
          {v && <Txt v="tiny" color={C.muted}>Source: {v.source} · Evidence: {v.evidence}</Txt>}
          {onDelete && <Button title="Delete this workout" icon="trash-outline" variant="ghost" color={C.muted} onPress={onDelete} />}
        </View>
      )}
      <Pressable onPress={() => { tap(); onAdd(); }} accessibilityRole="button" accessibilityLabel={`Add ${session.name} to my week`}>
        {({ pressed }) => (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: R.md, backgroundColor: pressed ? '#FFD9C6' : C.brandTint }}>
            <Icon name="calendar" size={17} color={C.brandDark} />
            <Txt v="small" color={C.brandDark} style={{ fontFamily: F.black }}>Add to my week</Txt>
          </View>
        )}
      </Pressable>
    </Card>
  );
}

/** Build a workout from scratch: pick a kind, start from a sensible example, change anything. */
function Builder({ onDone }: { onDone: (made?: Session) => void }) {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const types = typesFor(d.stage, state.runner.experience);
  const [type, setType] = useState<WorkoutType>(types.includes('threshold') ? 'threshold' : 'easy');
  const start = useMemo((): Session => {
    const s = standardSession(type, defaultRange(type, d.sizing, state.goal));
    return { ...s, name: `My ${s.name.toLowerCase()}` };
  }, [type, d.sizing, state.goal]);
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: S.md, flexGrow: 0 }} contentContainerStyle={{ gap: S.sm }}>
        {types.map((t) => (
          <Chip key={t} label={CATALOG[t].short} selected={type === t} onPress={() => setType(t)} color={C.xp} />
        ))}
      </ScrollView>
      <WorkoutEditor
        key={type}
        session={start}
        creating
        saveLabel="Save workout"
        onSave={(s) => {
          const made = ownWorkout(s, true);
          dispatch({ type: 'saveCustomWorkout', workout: made });
          dispatch({ type: 'completeQuest', id: 'custom' });
          onDone(ofOwn(made));
        }}
      />
    </View>
  );
}
