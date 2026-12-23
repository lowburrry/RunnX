/**
 * Log a run by hand: for treadmills, a forgotten phone, or a watch that isn't
 * connected. Only the time is required.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DAY_LONG, DAY_SHORT, addDays, prettyDate, weekday } from '@/domain/dates';
import { canStillMove, completionOf, openWorkoutsOn } from '@/domain/habitEngine';
import { formatDuration } from '@/domain/raceReview';
import { useDerived, useStore } from '@/state/store';
import { PageHeader } from '@/ui/chrome';
import { Button, Card, Chip, Txt, tap } from '@/ui/kit';
import { RescheduleSheet } from '@/ui/reschedule';
import { C, F, R, S } from '@/ui/theme';
import { EffortChips, WhichRun, missingAnswer, savedAnswer, type RunAnswer } from '@/ui/whichRun';

const DAYS_BACK = 14;

const num = (text: string) => {
  const n = parseFloat(text.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

export default function LogRun() {
  const { workoutId, date: day } = useLocalSearchParams<{ workoutId?: string; date?: string }>();
  const { state, dispatch } = useStore();
  const { today, canBuild } = useDerived();
  const workouts = state.plan?.workouts ?? [];
  const asked = workouts.find((w) => w.id === workoutId && !w.finishedRunId);
  const earliest = addDays(today, -DAYS_BACK);
  const requested = asked?.date ?? day;
  const [date, setDate] = useState(
    requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) && addDays(requested, 0) === requested && requested >= earliest && requested <= today ? requested : today,
  );
  const [picked, setPicked] = useState<RunAnswer>();
  const [moving, setMoving] = useState(false);
  const [km, setKm] = useState('');
  const [time, setTime] = useState({ h: '', m: '', s: '' });
  const [more, setMore] = useState(false);
  const [climb, setClimb] = useState('');
  const [hr, setHr] = useState('');
  const [effort, setEffort] = useState<number>();
  const [notes, setNotes] = useState('');
  const submitted = useRef(false);

  // Only that day's own workouts can be completed. With two on a day, the runner chooses.
  const open = openWorkoutsOn(state.plan, date);
  const expected = open.find((w) => w.id === asked?.id) ?? (open.length === 1 ? open[0] : undefined);
  const answer: RunAnswer | undefined = picked ?? (expected ? { workoutId: expected.id } : open.length ? undefined : {});
  const chosen = open.find((w) => w.id === answer?.workoutId);
  const otherDay = asked && asked.date !== date ? asked : undefined;

  const distanceKm = Math.round(num(km) * 100) / 100;
  const sec = num(time.h) * 3600 + num(time.m) * 60 + num(time.s);
  const durationMin = Math.round((sec / 60) * 100) / 100;
  const pace = distanceKm > 0 && sec > 0 ? sec / distanceKm : null;
  const odd = pace !== null && (pace < 150 || pace > 1200);
  const bpm = Math.round(num(hr));
  const share = chosen && sec > 0 ? completionOf(chosen, { distanceKm, durationMin }) : 1;
  const problem =
    sec <= 0 ? 'Add your time' : sec > 24 * 3600 || distanceKm > 200 ? 'Check the numbers' : pace !== null && pace < 120 ? 'That pace is too fast' : hr && (bpm < 40 || bpm > 230) ? 'Check the heart rate' : missingAnswer(answer, canBuild, effort);

  const save = () => {
    if (problem || !answer || submitted.current) return;
    submitted.current = true;
    const { workoutId, kind, isRace } = savedAnswer(answer);
    tap('success');
    dispatch({
      type: 'finishRun',
      workoutId,
      kind,
      distanceKm,
      durationMin,
      source: 'manual',
      date,
      details: {
        elevationGainM: climb ? Math.round(num(climb)) : undefined,
        avgHr: bpm || undefined,
        effort,
        notes: notes.trim() || undefined,
        isRace: (chosen ? chosen.type === 'timetrial' && chosen.date === state.goal.race?.date : isRace) || undefined,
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
              return <Chip key={day} label={label} selected={date === day} onPress={() => { setDate(day); setPicked(undefined); }} />;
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

        {otherDay && (
          <Card color={C.shieldTint} border="#B8E6FC" style={{ gap: S.sm }}>
            <Txt v="small" color="#0369A1" style={{ fontFamily: F.bold }}>
              “{otherDay.title}” is planned for {DAY_LONG[weekday(otherDay.date)]} {prettyDate(otherDay.date)}. A run only completes it on that day, so this one is saved on its own.
            </Txt>
            {date === today && canStillMove(otherDay, today) && (
              <Button title="Move it to today" icon="swap-horizontal" size="md" variant="outline" onPress={() => setMoving(true)} style={{ alignSelf: 'flex-start' }} />
            )}
          </Card>
        )}

        <View style={{ gap: S.sm }}>
          <WhichRun open={open} answer={answer} onChange={setPicked} askKind={canBuild} />
          {chosen && share < 1 && (
            <Txt v="small" color={C.inkSoft}>That’s about {Math.round(share * 100)}% of what you planned, so it earns that share of the XP. It still counts as a full run for your week.</Txt>
          )}
          {answer?.kind === 'race' && <Txt v="small" color={C.inkSoft}>Races tell RunnX the most about your fitness, so enter your real time and distance.</Txt>}
        </View>

        <EffortChips value={effort} onChange={setEffort} />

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
      <RescheduleSheet workout={moving && otherDay ? otherDay : null} onClose={() => setMoving(false)} />
    </SafeAreaView>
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
