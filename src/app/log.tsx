/**
 * Log a run by hand: for treadmills, a forgotten phone, or a watch that isn't
 * connected. Only the time is required.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatRange } from '@/domain/catalog';
import { DAY_LONG, DAY_SHORT, addDays, daysBetween, prettyDate, weekday } from '@/domain/dates';
import { completionOf, matchRun } from '@/domain/habitEngine';
import { formatDuration } from '@/domain/raceReview';
import { useDerived, useStore } from '@/state/store';
import { PageHeader } from '@/ui/chrome';
import { TypeBadge } from '@/ui/graphics';
import { Button, Card, Chip, Icon, Txt, tap } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

const DAYS_BACK = 14;
const EFFORT = ['Very easy', 'Easy', 'Steady', 'Hard', 'All out'];
/** Matches no planned workout, so the store doesn't pick one itself. */
const UNPLANNED = 'unplanned';

const num = (text: string) => {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export default function LogRun() {
  const { workoutId, date: day } = useLocalSearchParams<{ workoutId?: string; date?: string }>();
  const { state, dispatch } = useStore();
  const { today } = useDerived();
  const workouts = state.plan?.workouts ?? [];
  const asked = workouts.find((w) => w.id === workoutId && !w.finishedRunId);
  const earliest = addDays(today, -DAYS_BACK);
  const requested = asked?.date ?? day;
  const [date, setDate] = useState(
    requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && addDays(requested, 0) === requested && requested >= earliest && requested <= today ? requested : today,
  );
  const [picked, setPicked] = useState<string | undefined>(asked?.id);
  const [km, setKm] = useState('');
  const [time, setTime] = useState({ h: '', m: '', s: '' });
  const [race, setRace] = useState(false);
  const [more, setMore] = useState(false);
  const [climb, setClimb] = useState('');
  const [hr, setHr] = useState('');
  const [effort, setEffort] = useState<number>();
  const [notes, setNotes] = useState('');
  const submitted = useRef(false);

  const near = workouts.filter((w) => !w.finishedRunId && (w.id === picked || Math.abs(daysBetween(w.date, date)) <= 3));
  const taken = new Set(state.runs.flatMap((r) => r.plannedWorkoutId ?? []));
  const guess = state.plan ? matchRun(state.plan, { date }, taken)?.id : undefined;
  const choice = picked ?? guess ?? UNPLANNED;
  const chosen = near.find((w) => w.id === choice);

  const distanceKm = Math.round(num(km) * 100) / 100;
  const sec = num(time.h) * 3600 + num(time.m) * 60 + num(time.s);
  const durationMin = Math.round((sec / 60) * 100) / 100;
  const pace = distanceKm > 0 && sec > 0 ? sec / distanceKm : null;
  const odd = pace !== null && (pace < 150 || pace > 1200);
  const bpm = Math.round(num(hr));
  const share = chosen && sec > 0 ? completionOf(chosen, { distanceKm, durationMin }) : 1;
  const problem =
    sec <= 0 ? 'Add your time' : sec > 24 * 3600 || distanceKm > 200 ? 'Check the numbers' : pace !== null && pace < 120 ? 'That pace is too fast' : hr && (bpm < 40 || bpm > 230) ? 'Check the heart rate' : null;

  const save = () => {
    if (problem || submitted.current) return;
    submitted.current = true;
    tap('success');
    dispatch({
      type: 'finishRun',
      workoutId: choice,
      distanceKm,
      durationMin,
      source: 'manual',
      date,
      details: {
        elevationGainM: climb ? Math.round(num(climb)) : undefined,
        avgHr: bpm || undefined,
        effort,
        notes: notes.trim() || undefined,
        isRace: (chosen ? chosen.type === 'timetrial' && chosen.date === state.goal.race?.date : race) || undefined,
      },
    });
    dispatch({ type: 'completeQuest', id: 'manual' });
    if (effort) dispatch({ type: 'completeQuest', id: 'effort' });
    router.replace('/complete');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.xl }}>
        <View>
          <PageHeader title="Log a run" />
          <Txt v="body" color={C.inkSoft}>Treadmill, forgotten phone, another app? It counts just the same.</Txt>
        </View>

        <View style={{ gap: S.sm }}>
          <Txt v="h3">When was it?</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -S.lg }} contentContainerStyle={{ gap: S.sm, paddingHorizontal: S.lg }}>
            {Array.from({ length: DAYS_BACK + 1 }, (_, i) => {
              const day = addDays(today, -i);
              const label = i === 0 ? 'Today' : i === 1 ? 'Yesterday' : `${DAY_SHORT[weekday(day)]} ${prettyDate(day)}`;
              return <Chip key={day} label={label} selected={date === day} onPress={() => { setDate(day); if (picked !== asked?.id) setPicked(undefined); }} />;
            })}
          </ScrollView>
        </View>

        <View style={{ gap: S.sm }}>
          <Txt v="h3">How long did you run?</Txt>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Field label="hours" value={time.h} onChange={(h) => setTime({ ...time, h })} />
            <Field label="minutes" value={time.m} onChange={(m) => setTime({ ...time, m })} />
            <Field label="seconds" value={time.s} onChange={(s) => setTime({ ...time, s })} />
          </View>
        </View>

        <View style={{ gap: S.sm }}>
          <Txt v="h3">How far?</Txt>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            <Field label="km, if you know" value={km} onChange={setKm} decimal />
            <View style={{ flex: 1, borderRadius: R.md, backgroundColor: pace && !odd ? C.successTint : C.bg, borderWidth: 2, borderColor: pace && !odd ? '#BBF0CF' : C.line, alignItems: 'center', justifyContent: 'center' }}>
              <Txt v="h1" color={pace ? C.ink : C.muted}>{pace ? formatDuration(pace) : '–:––'}</Txt>
              <Txt v="tiny" color={C.muted}>pace per km</Txt>
            </View>
          </View>
          {odd && <Txt v="small" color="#B45309">That’s an unusual pace. Is the time in the right boxes?</Txt>}
        </View>

        {near.length > 0 && (
          <View style={{ gap: S.sm }}>
            <Txt v="h3">Was it one of these?</Txt>
            {near.map((w) => (
              <Choice key={w.id} on={w.id === choice} onPress={() => setPicked(w.id)} badge={<TypeBadge type={w.type} size={38} />} title={w.title} text={`${DAY_LONG[weekday(w.date)]} · ${formatRange(w.range)}`} />
            ))}
            <Choice on={choice === UNPLANNED} onPress={() => setPicked(UNPLANNED)} title="No, something else" />
            {chosen && share < 1 && (
              <Txt v="small" color={C.inkSoft}>That’s about {Math.round(share * 100)}% of what you planned, so it earns that share of the XP. It still counts as a full run for your week.</Txt>
            )}
          </View>
        )}

        {!chosen && (
          <View style={{ gap: S.sm }}>
            <Txt v="h3">What was it?</Txt>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Chip label="A run" selected={!race} onPress={() => setRace(false)} />
              <Chip label="A race" selected={race} onPress={() => setRace(true)} />
            </View>
            {race && <Txt v="small" color={C.inkSoft}>Races tell RunnX the most about your fitness, so enter your real time and distance.</Txt>}
          </View>
        )}

        <View style={{ gap: S.sm }}>
          <Txt v="h3">How did it feel?</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {EFFORT.map((label, i) => <Chip key={label} label={label} color={C.xp} selected={effort === i + 1} onPress={() => setEffort(effort === i + 1 ? undefined : i + 1)} />)}
          </View>
        </View>

        {more ? (
          <View style={{ gap: S.sm }}>
            <Txt v="h3">A bit more, if you like</Txt>
            <View style={{ flexDirection: 'row', gap: S.sm }}>
              <Field label="metres climbed" value={climb} onChange={setClimb} />
              <Field label="average heart rate" value={hr} onChange={setHr} />
            </View>
            <TextInput accessibilityLabel="Notes" multiline value={notes} onChangeText={setNotes} maxLength={500} placeholder="Anything to remember about it?" placeholderTextColor={C.muted} style={{ fontFamily: F.regular, fontSize: 16, color: C.ink, borderWidth: 2, borderColor: C.line, borderRadius: R.md, padding: S.md, minHeight: 90, backgroundColor: '#fff', textAlignVertical: 'top' }} />
          </View>
        ) : (
          <Button title="Add climb, heart rate or notes" icon="add" variant="ghost" color={C.xp} onPress={() => setMore(true)} />
        )}
      </ScrollView>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, borderTopWidth: 2, borderTopColor: C.line }}>
        <Button title={problem ?? 'Save run'} disabled={!!problem} color={C.success} onPress={save} />
      </View>
    </SafeAreaView>
  );
}

function Choice({ on, onPress, badge, title, text }: { on: boolean; onPress: () => void; badge?: React.ReactNode; title: string; text?: string }) {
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

function Field({ label, value, onChange, decimal }: { label: string; value: string; onChange: (text: string) => void; decimal?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0, borderRadius: R.md, borderWidth: 2, borderColor: C.line, backgroundColor: '#fff', paddingVertical: S.sm, alignItems: 'center' }}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(t) => onChange(t.replace(decimal ? /[^\d.,]/g : /\D/g, '').slice(0, 6))}
        inputMode={decimal ? 'decimal' : 'numeric'}
        placeholder="0"
        placeholderTextColor={C.lineDark}
        style={{ width: '100%', textAlign: 'center', fontFamily: F.black, fontSize: 26, color: C.ink, paddingVertical: 2 }}
      />
      <Txt v="tiny" color={C.muted}>{label}</Txt>
    </View>
  );
}
