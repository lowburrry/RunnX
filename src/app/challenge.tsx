/**
 * Challenge: set a race or a time goal and see the block that leads to it.
 * Also edits or ends one, and looks back once the day has been.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, TextInput, View, type TextInputProps } from 'react-native';

import { predictRaceTime } from '@/domain/abilityEngine';
import { DISTANCES, blockOf, challengeName, checkTime, dayAndDate, distanceName, lostRuns, parseTarget, runsAWeek, saferDate, weekAims, weeksNeeded, type Block, type Race, type TimeCheck } from '@/domain/blockEngine';
import { addDays, mondayOf } from '@/domain/dates';
import { RECOVERY_DAYS, longestBefore } from '@/domain/guardrails';
import { reframe } from '@/domain/planEngine';
import { RACE_KM, emptyReview, formatDuration, paceFor, summariseBlock } from '@/domain/raceReview';
import type { PhaseName, PlannedWorkout, RaceDistance } from '@/domain/types';
import { newReviewId, useRaceReviews } from '@/state/raceReviews';
import { useDerived, useStore } from '@/state/store';
import { BlockDate } from '@/ui/blockDate';
import { PhaseTrack, useBlock } from '@/ui/blockIdeas';
import { PhaseList, PhaseSheet } from '@/ui/blockView';
import { PageHeader, Screen } from '@/ui/chrome';
import { Confetti, PopBadge, Stat } from '@/ui/graphics';
import { Button, Card, Chip, Icon, OptionCard, Rise, Txt, tap } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

const TARGET_HINT: Record<RaceDistance, string> = { '5k': '27:30', '10k': '55:00', half: '1:59:00', marathon: '4:15:00' };

export default function ChallengeScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { state } = useStore();
  const { block } = useBlock();
  if (!state.plan) return null;
  if (block?.status === 'after' && !next) return <Done block={block} />;
  return <Setup key={next ?? 'edit'} saved={block && block.status !== 'after' ? block.race : undefined} />;
}

function Label({ children }: { children: string }) {
  return <Txt v="label" color={C.muted} style={{ marginTop: S.xl, marginBottom: S.sm }}>{children}</Txt>;
}

function Input(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={C.muted}
      {...props}
      style={{ fontFamily: F.heavy, fontSize: 18, color: C.ink, backgroundColor: '#fff', borderWidth: 2, borderBottomWidth: 4, borderColor: C.line, borderRadius: R.lg, paddingVertical: S.md, paddingHorizontal: S.lg }}
    />
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function Setup({ saved }: { saved?: Race }) {
  const { state, dispatch } = useStore();
  const { today, sizing, checkInput } = useDerived();
  const plan = state.plan!;
  const [kind, setKind] = useState<Race['kind'] | null>(saved?.kind ?? null);
  const [distance, setDistance] = useState<RaceDistance | null>(saved?.distance ?? null);
  const [date, setDate] = useState<string | null>(saved?.date ?? null);
  const [name, setName] = useState(saved?.name ?? '');
  const [target, setTarget] = useState(saved?.targetTime ?? '');
  const [phase, setPhase] = useState<PhaseName | null>(null);

  const targetSec = distance && target.trim() ? parseTarget(target, distance) : null;
  const badTarget = !!target.trim() && !targetSec;
  const race = useMemo<Race | null>(() => {
    if (!kind || !distance || !date) return null;
    return { kind, distance, date, ...(targetSec ? { targetTime: formatDuration(targetSec) } : {}), ...(name.trim() ? { name: name.trim() } : {}) };
  }, [kind, distance, date, targetSec, name]);

  const preview = useMemo(() => {
    if (!race) return null;
    const next = reframe(plan, state.runner, { ...state.goal, race }, today);
    const block = blockOf(next, race, state.runs, today);
    if (!block) return null;
    const longest = longestBefore(plan, state.runs, today, block.current, checkInput.runner);
    return { block, lost: lostRuns(plan, next), check: checkTime(race, block.weeks, block.current, sizing, runsAWeek(checkInput.goal), longest, weekAims({ ...checkInput, plan: next, goal: { ...state.goal, race } }), today) };
  }, [race, plan, state.runner, state.goal, state.runs, today, sizing, checkInput]);

  const save = () => {
    if (!race) return;
    tap('success');
    dispatch({ type: 'startChallenge', race });
    router.dismissTo({ pathname: '/plan', params: { view: 'block' } });
  };
  const changed = !saved || JSON.stringify(race) !== JSON.stringify({ kind: saved.kind, distance: saved.distance, date: saved.date, ...(saved.targetTime ? { targetTime: saved.targetTime } : {}), ...(saved.name ? { name: saved.name } : {}) });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <PageHeader title={saved ? 'Your challenge' : 'Set a challenge'} />
        <Txt v="body" color={C.inkSoft}>
          {saved ? 'Change anything you like. Your past weeks stay as they are.' : 'Pick something to look forward to. RunnX shows you the road there, and you choose the runs.'}
        </Txt>

        <Label>What is it?</Label>
        <View style={{ gap: S.sm }}>
          <OptionCard compact selected={kind === 'race'} onPress={() => setKind('race')} title="A race" subtitle="An event with a start line and a date" icon="trophy" color={C.flameDeep} />
          <OptionCard compact selected={kind === 'timetrial'} onPress={() => setKind('timetrial')} title="A personal goal" subtitle="Run a distance, or beat a time, on your own" icon="stopwatch" color={C.xp} />
        </View>

        {kind && (
          <Rise>
            <Label>How far?</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
              {DISTANCES.map((d) => <Chip key={d.id} label={d.label} selected={distance === d.id} onPress={() => setDistance(d.id)} color={C.flame} />)}
            </View>
          </Rise>
        )}

        {kind && distance && (
          <Rise>
            <Label>{kind === 'race' ? 'When is it?' : 'When will you try it?'}</Label>
            <QuickDates distance={distance} experience={sizing.experience} today={today} value={date} onPick={setDate} />
            <Card style={{ padding: S.md, marginTop: S.sm }}>
              <BlockDate value={date} onChange={setDate} today={today} safeFrom={mondayOf(saferDate(today, distance, sizing.experience))} />
            </Card>
          </Rise>
        )}

        {race && preview && distance && (
          <>
            <Rise key={`${distance}-${date}`} style={{ marginTop: S.lg }}>
              <CheckCard check={preview.check} onPick={(o) => { if (o.distance) setDistance(o.distance); if (o.date) setDate(o.date); }} />
            </Rise>

            <Label>{kind === 'race' ? 'Race name, if you like' : 'Give it a name, if you like'}</Label>
            <Input value={name} onChangeText={setName} maxLength={40} placeholder={kind === 'race' ? 'City 10K' : 'My sub-30 day'} accessibilityLabel="Challenge name" />

            <Label>Time to aim for, if you want one</Label>
            <Input value={target} onChangeText={setTarget} maxLength={8} placeholder={TARGET_HINT[distance]} keyboardType={Platform.OS === 'web' ? 'default' : 'numbers-and-punctuation'} accessibilityLabel="Target time" />
            <TargetNote distance={distance} sec={targetSec} bad={badTarget} />

            <Label>{`Your road to ${dayAndDate(race.date, today)}`}</Label>
            <Card style={{ marginBottom: S.sm, gap: S.xs }}>
              <PhaseTrack block={preview.block} dark={false} />
              <Txt v="small" color={C.inkSoft}>
                {plural(preview.block.weeks.length, 'week')}, starting this week. {preview.block.phases.length > 1 ? 'Tap a phase to see what it’s for.' : 'With this little time, it’s all about arriving rested.'}
              </Txt>
            </Card>
            <PhaseList block={preview.block} onPress={setPhase} />
            <PhaseSheet phase={phase} block={preview.block} onClose={() => setPhase(null)} />

            {preview.lost.length > 0 && <LostNote runs={preview.lost} today={today} />}
            <View style={{ marginTop: S.xl }}>
              <Button title={!saved ? 'Start my block' : changed ? 'Save changes' : 'All up to date'} icon={saved ? 'checkmark' : 'flag'} color={C.success} disabled={badTarget || !changed} onPress={save} />
              {!saved && <Txt v="small" color={C.muted} center style={{ marginTop: S.sm }}>You can change or end it any time.</Txt>}
            </View>
          </>
        )}
        {saved && <EndChallenge />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function QuickDates({ distance, experience, today, value, onPick }: { distance: RaceDistance; experience: 'none' | 'some' | 'lots'; today: string; value: string | null; onPick: (date: string) => void }) {
  const need = weeksNeeded(distance, experience);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
      {[need, need + 4, need + 8].map((weeks) => {
        const date = addDays(mondayOf(today), weeks * 7 - 1);
        return <Chip key={weeks} label={`${weeks} weeks`} selected={value === date} onPress={() => onPick(date)} color={C.flame} />;
      })}
    </View>
  );
}

const CHECK_STYLE = {
  good: { icon: 'checkmark-circle', color: C.successDark, bg: C.successTint, border: '#BBF0CF' },
  tight: { icon: 'hourglass', color: '#B45309', bg: C.warnTint, border: '#FCD9A0' },
  short: { icon: 'time', color: '#B45309', bg: C.warnTint, border: '#FCD9A0' },
};

function CheckCard({ check, onPick }: { check: TimeCheck; onPick: (option: TimeCheck['options'][number]) => void }) {
  const s = CHECK_STYLE[check.level];
  return (
    <Card color={s.bg} border={s.border} style={{ gap: S.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Icon name={s.icon} size={24} color={s.color} />
        <Txt v="h3" color={s.color} style={{ flex: 1 }}>{check.title}</Txt>
      </View>
      <Txt v="small" color={C.ink}>{check.text}</Txt>
      {check.options.map((o) => <Button key={o.label} title={o.label} size="md" variant="outline" color="#B45309" onPress={() => onPick(o)} />)}
      {check.options.length > 0 && <Txt v="tiny" color={C.inkSoft} center>Or keep your plan. It’s your call.</Txt>}
    </Card>
  );
}

/** How far past today's estimate a target can be before it's worth a word. */
const BIG_ASK = 0.94;

function TargetNote({ distance, sec, bad }: { distance: RaceDistance; sec: number | null; bad: boolean }) {
  const { state } = useStore();
  const { profile } = state;
  const now = profile?.vdot && profile.vdotConfidence !== 'low' ? predictRaceTime(profile.vdot, RACE_KM[distance]) : null;
  const text = bad
    ? `That doesn’t look like a ${distanceName(distance)} time. Try something like ${TARGET_HINT[distance]}.`
    : !sec
      ? 'No time? No problem. Finishing is a goal too.'
      : `That’s ${paceFor(sec, RACE_KM[distance])}. ${!now ? 'RunnX needs a few more runs before it can say how close you are.' : sec < now * BIG_ASK ? `A big ask: your runs point to about ${formatDuration(Math.round(now / 30) * 30)} today. Great as a dream, so keep a second goal too.` : sec < now ? 'A good stretch from where you are today.' : 'Your runs say that’s within reach already.'}`;
  return <Txt v="small" color={bad ? '#B45309' : C.inkSoft} style={{ marginTop: S.sm }}>{text}</Txt>;
}

function LostNote({ runs, today }: { runs: PlannedWorkout[]; today: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: S.sm, marginTop: S.md, backgroundColor: C.warnTint, borderRadius: R.md, padding: S.md }}>
      <Icon name="information-circle" size={18} color="#B45309" />
      <Txt v="small" color="#92400E" style={{ flex: 1, fontFamily: F.bold }}>
        {plural(runs.length, 'planned run')} from {dayAndDate(runs[0].date, today)} on won’t fit and will be removed.
      </Txt>
    </View>
  );
}

/** Going back to habit weeks. Asks once, and says what happens. */
function EndChallenge() {
  const { state, dispatch } = useStore();
  const { today } = useDerived();
  const [asking, setAsking] = useState(false);
  const lost = useMemo(() => (asking && state.plan ? lostRuns(state.plan, reframe(state.plan, state.runner, { ...state.goal, race: undefined }, today)) : []), [asking, state.plan, state.runner, state.goal, today]);
  if (!asking) return <Button title="End this challenge" variant="ghost" color={C.muted} style={{ marginTop: S.lg }} onPress={() => setAsking(true)} />;
  return (
    <Rise style={{ marginTop: S.xl }}>
      <Card style={{ gap: S.sm }}>
        <Txt v="h3">End this challenge?</Txt>
        <Txt v="small" color={C.inkSoft}>Plans change, and that’s fine. You go back to simple weeks. Your runs, streak and XP all stay.</Txt>
        {lost.length > 0 && <LostNote runs={lost} today={today} />}
        <Button title="Yes, end it" size="md" color={C.xp} onPress={() => { dispatch({ type: 'endChallenge' }); router.dismissTo({ pathname: '/plan', params: { view: 'week' } }); }} />
        <Button title="Keep going" variant="ghost" color={C.muted} onPress={() => setAsking(false)} />
      </Card>
    </Rise>
  );
}

/** After the big day: celebrate, look back, choose what's next. */
function Done({ block }: { block: Block }) {
  const { state, dispatch } = useStore();
  const { today } = useDerived();
  const { reviews, upsert } = useRaceReviews();
  const { race, raceRun } = block;
  const plan = state.plan!;
  const summary = summariseBlock({ ...plan, startDate: block.weeks[0].startDate, weeks: block.weeks }, state.runs, race.date);
  const sec = raceRun ? Math.round(raceRun.durationMin * 60) : undefined;
  const targetSec = race.targetTime ? parseTarget(race.targetTime, race.distance) : null;
  const hit = !!sec && !!targetSec && sec <= targetSec;
  const review = reviews.find((r) => r.race.date === race.date && r.race.distanceKm === RACE_KM[race.distance]);
  const easyUntil = addDays(race.date, RECOVERY_DAYS[race.distance]);

  const openReview = () => {
    if (review) {
      router.push(`/race-review/${review.id}`);
      return;
    }
    const id = newReviewId();
    const fresh = emptyReview({ id, date: race.date, distanceKm: RACE_KM[race.distance], name: challengeName(race), blockSummary: summary });
    const goals = race.targetTime ? fresh.goals.map((g, i) => (i === 0 ? { ...g, description: `Run ${race.targetTime}`, achieved: sec ? hit : null } : g)) : fresh.goals;
    upsert({ ...fresh, goals, race: { ...fresh.race, resultSec: sec } });
    router.push(`/race-review/${id}?edit=1`);
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <PageHeader title={raceRun ? 'You did it!' : 'How did it go?'} />
        <View style={{ alignItems: 'center', gap: S.sm, paddingVertical: S.lg }}>
          <PopBadge icon={raceRun ? 'trophy' : 'ribbon'} color={raceRun ? C.flame : C.xp} size={112} />
          <Txt v="h1" center style={{ marginTop: S.md }}>{block.name}</Txt>
          <Txt v="body" color={C.inkSoft} center>
            {dayAndDate(race.date, today)}{sec ? ` · ${formatDuration(sec)}` : ''}
          </Txt>
          {sec && race.targetTime ? <Txt v="h3" color={hit ? C.successDark : C.xp} center>{hit ? `Under your ${race.targetTime} goal. Wow!` : `You went for ${race.targetTime}. Now you know where you stand.`}</Txt> : null}
        </View>

        {summary.runs > 0 && (
          <Rise>
            <Card>
              <Txt v="label" color={C.muted} center style={{ marginBottom: S.md }}>What got you there</Txt>
              <View style={{ flexDirection: 'row' }}>
                <Stat value={`${summary.weeks}`} label="weeks" />
                <Stat value={`${summary.runs}`} label="runs" color={C.flame} />
                <Stat value={`${summary.totalKm}`} label="km" color="#3B82F6" />
                <Stat value={`${summary.longestRunKm}`} label="longest, km" color={C.xp} />
              </View>
            </Card>
          </Rise>
        )}

        <View style={{ gap: S.sm, marginTop: S.lg }}>
          {!raceRun && race.date >= addDays(today, -14) && <Button title="Add your result" icon="create" color={C.success} onPress={() => router.push({ pathname: '/log', params: { date: race.date, ...(block.raceWorkout ? { workoutId: block.raceWorkout.id } : {}) } })} />}
          <Button title={review ? 'Open your race review' : 'Write a race review'} icon="document-text" color={C.xp} variant={raceRun ? 'solid' : 'outline'} onPress={openReview} />
        </View>

        {today <= easyUntil && (
          <Card color={C.shieldTint} border="#B8E6FC" style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.lg }}>
            <Icon name="bed" size={24} color={C.shield} />
            <Txt v="small" color="#0369A1" style={{ flex: 1, fontFamily: F.bold }}>Keep it easy, or rest, until {dayAndDate(easyUntil, today)}. Your legs worked hard, even if they feel fine.</Txt>
          </Card>
        )}

        <Label>What’s next?</Label>
        <View style={{ gap: S.sm }}>
          <OptionCard compact selected={false} onPress={() => router.replace('/challenge?next=1')} title="Set the next challenge" subtitle="A new day to look forward to" icon="flag" />
          <OptionCard
            compact
            selected={false}
            onPress={() => { dispatch({ type: 'endChallenge' }); router.dismissTo({ pathname: '/plan', params: { view: 'week' } }); }}
            title="Back to simple weeks"
            subtitle="Just you, your runs and your streak"
            icon="leaf"
          />
        </View>
      </Screen>
      {raceRun && <Confetti />}
    </View>
  );
}
