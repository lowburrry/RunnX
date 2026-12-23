/**
 * Progress: streak and protectors (the calendar sits behind them), weekly distance, what the
 * runner can do now, the other trends, personal bests and race reviews.
 */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { isSimulated, isTimedEffort, timedPart, toSample } from '@/domain/abilityEngine';
import type { FastTrack } from '@/domain/compass';
import { TREND_RUNS, amount, clock, runnerPicture, type Picture } from '@/domain/trends';
import type { FinishedRun, Plan } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { Screen, StatusBar, StreakCard } from '@/ui/chrome';
import { COMPASS, CompassInfo, LeftOut } from '@/ui/compass';
import { Stat } from '@/ui/graphics';
import { Button, Card, Icon, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';
import { TrendGrid, WeeklyDistance } from '@/ui/trends';

export default function Progress() {
  const { state, dispatch } = useStore();
  const d = useDerived();
  const picture = useMemo(() => runnerPicture({ runs: state.runs, results: d.results, input: { ...d.checkInput, plan: state.plan }, today: d.today }), [state.runs, state.plan, d.results, d.checkInput, d.today]);
  const longest = Math.round(picture.runs.reduce((m, r) => Math.max(m, r.distanceKm), 0) * 10) / 10;

  return (
    <Screen>
      <StatusBar />
      <Txt v="h1">Progress</Txt>

      <Rise delay={60} style={{ marginTop: S.lg }}>
        <StreakCard onPress={() => router.push('/streak')} />
      </Rise>

      <Rise delay={80} style={{ marginTop: S.lg }}>
        <WeeklyDistance mileage={picture.mileage} onOpen={() => dispatch({ type: 'completeQuest', id: 'ability' })} />
      </Rise>

      <Ability picture={picture} track={d.compass.track} />

      <SectionTitle>Personal bests</SectionTitle>
      <Card style={{ flexDirection: 'row' }}>
        <Stat value={`${longest || '–'}`} label="LONGEST KM" color="#3B82F6" />
        <Stat value={`${picture.count}`} label="RUNS" color={C.flame} />
      </Card>
      <PersonalBests runs={picture.runs} plan={state.plan} />

      <SectionTitle>Race reviews</SectionTitle>
      <Card color={C.night} border={C.nightSoft} onPress={() => router.push('/race-review')} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Icon name="document-text" size={30} color={C.flame} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" color="#fff">Write up your race</Txt>
          <Txt v="small" color="#C9C7E6">Goals, splits and the story, with your whole training block attached. Ready to share.</Txt>
        </View>
        <Icon name="chevron-forward" size={20} color="#A5A3C8" />
      </Card>
    </Screen>
  );
}

/** What the runner can do now, in plain words, then how it is changing. */
function Ability({ picture, track }: { picture: Picture; track?: FastTrack }) {
  const { state, dispatch } = useStore();
  const explored = () => dispatch({ type: 'completeQuest', id: 'ability' });
  return (
    <>
      <SectionTitle right={<CompassInfo />}>What you can do now</SectionTitle>
      <Now picture={picture} simulated={state.runs.length > 0 && state.runs.every(isSimulated)} next={nextStep(picture, track)} />
      <SectionTitle>More trends</SectionTitle>
      <TrendGrid picture={picture} onOpen={explored} />
    </>
  );
}

function sentence(p: Picture): string {
  const l = p.longest;
  if (!l) return 'Your first run starts the picture';
  const far = amount(l.value, p.unit);
  if (p.away) return `Welcome back. You were running ${far} before your break`;
  if (p.count < TREND_RUNS) return `Your longest run so far is ${far}`;
  if (l.walked) return `You can keep moving for ${far}`;
  return `You can run ${far}${l.nonstop ? ' without stopping' : ' in one go'}`;
}

interface Next {
  text: string;
  link?: { label: string; href: '/level' | '/today' };
}

/** One helpful thing to do next, offered rather than ordered. */
function nextStep(p: Picture, track?: FastTrack): Next {
  if (p.count === 0) return { text: 'Go for any easy run. Ten minutes is plenty.', link: { label: 'Go to today', href: '/today' } };
  if (p.away) return { text: p.back ? 'Keep it short and easy for a week or two. Fitness comes back faster than it took to build.' : 'Start with about half of what you used to run, nice and easy.' };
  if (p.runs.slice(-3).some((r) => !r.effort) && !p.easyPace) return { text: 'Rate how your next runs feel. Two easy ones show your easy pace.' };
  if (p.count < TREND_RUNS) return { text: `${TREND_RUNS - p.count} more run${TREND_RUNS - p.count === 1 ? '' : 's'} and your trends start to show.` };
  if (track && !track.best && track.steps[1].done) return { text: 'Your easy runs look solid. If you’re curious, a timed 3 km shows how quick you are.', link: { label: 'See the fast track', href: '/level' } };
  if (p.fiveK?.sharpen) return { text: 'A timed 3 km would sharpen your 5K estimate, whenever you fancy one.' };
  return { text: 'Keep most runs easy enough to chat. That’s where the next step comes from.' };
}

function Now({ picture: p, simulated, next }: { picture: Picture; simulated: boolean; next: Next }) {
  const [open, setOpen] = useState(false);
  const pace = p.easyPace && `${clock(p.easyPace.min)} to ${clock(p.easyPace.max)} per km`;
  return (
    <Rise delay={100}>
      <Card color={COMPASS.tint} border={COMPASS.border} style={{ gap: S.lg }}>
        <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
          <View style={{ width: 52, height: 52, borderRadius: R.block, backgroundColor: COMPASS.color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: shade(COMPASS.color, 0.25) }}>
            <Icon name={p.away ? 'hand-right' : p.count ? 'compass' : 'footsteps'} size={28} color="#fff" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="h2" style={{ fontSize: 20, lineHeight: 26 }}>{sentence(p)}.</Txt>
            {p.before && <Txt v="small" color={C.inkSoft}>{p.before.when} it was {amount(p.before.value, p.unit)}.</Txt>}
          </View>
        </View>

        {p.count === 0 && (
          <Txt v="small" color={C.inkSoft}>
            {simulated ? 'The runs you have so far were simulated, so they don’t count here. ' : ''}RunnX learns only from real runs, so there’s nothing to show yet. Soon you’ll see your longest run, your easy pace and how your weeks add up.
          </Txt>
        )}

        {p.count > 0 && p.count < TREND_RUNS && (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {Array.from({ length: TREND_RUNS }, (_, i) => <View key={i} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: i < p.count ? COMPASS.color : '#fff' }} />)}
            </View>
            <Txt v="tiny" color={C.inkSoft} style={{ fontSize: 12 }}>{p.count} of {TREND_RUNS} runs until your trends</Txt>
          </View>
        )}

        {p.count > 0 && (
          <Fact icon="leaf" color={C.successDark} label={p.away ? 'Easy pace before your break' : 'Your easy pace'} value={pace ?? (p.unit === 'min' ? 'Add a distance to two easy runs to see it' : 'Rate two runs as easy to see it')} dim={!pace} />
        )}

        {p.fiveK && (
          <Pressable accessibilityRole="button" accessibilityLabel="5K estimate" accessibilityState={{ expanded: open }} onPress={() => { tap(); setOpen(!open); }}>
            <Fact icon="stopwatch" color="#3B82F6" label="5K estimate" value={open ? `${clock(p.fiveK.low)} to ${clock(p.fiveK.high)}` : 'Tap to see a range'} dim={!open} right={open ? 'chevron-up' : 'chevron-down'} />
            {open && <Txt v="small" color={C.inkSoft} style={{ marginTop: S.sm }}>{[p.fiveK.basis, p.fiveK.sharpen, p.fiveK.caution].filter(Boolean).join(' ')}</Txt>}
          </Pressable>
        )}

        <View style={{ backgroundColor: '#fff', borderRadius: R.md, padding: S.md, gap: 4 }}>
          <Txt v="label" color={COMPASS.color}>Next, if you like</Txt>
          <Txt v="small" color={C.inkSoft}>{next.text}</Txt>
          {next.link && (
            <Pressable hitSlop={8} accessibilityRole="link" onPress={() => { tap(); router.push(next.link!.href); }}>
              <Txt v="small" color={COMPASS.color} style={{ fontFamily: F.heavy, marginTop: 2 }}>{next.link.label} ›</Txt>
            </Pressable>
          )}
        </View>
        {p.leftOut > 0 && <LeftOut n={p.leftOut} />}
      </Card>
    </Rise>
  );
}

function Fact({ icon, color, label, value, dim, right }: { icon: string; color: string; label: string; value: string; dim?: boolean; right?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <Icon name={icon} size={22} color={color} />
      <View style={{ flex: 1 }}>
        <Txt v="tiny" color={C.inkSoft} style={{ fontSize: 12 }}>{label}</Txt>
        <Txt v="h3" color={dim ? C.inkSoft : C.ink} style={dim && { fontSize: 14, fontFamily: F.bold }}>{value}</Txt>
      </View>
      {right && <Icon name={right} size={18} color={C.inkSoft} />}
    </View>
  );
}

const STANDARD_PRS = [
  { km: 1.609, label: 'Mile' },
  { km: 5, label: '5K' },
  { km: 10, label: '10K' },
  { km: 21.0975, label: 'Half' },
  { km: 42.195, label: 'Marathon' },
];

/** Best time for each distance: runs, or the hard part of a timed effort, within a few percent of it and scaled to the exact distance. */
function PersonalBests({ runs, plan }: { runs: FinishedRun[]; plan: Plan | null }) {
  const { state, dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const efforts = useMemo(() => runs.flatMap((r) => {
    const sample = toSample(r, plan?.workouts.find((w) => w.id === r.plannedWorkoutId)?.type);
    return isTimedEffort(sample) ? [r, timedPart(sample)] : [r];
  }), [runs, plan]);
  const best = (km: number) => {
    const fits = efforts.filter((r) => r.distanceKm >= km * 0.99 && r.distanceKm <= km * 1.08 && r.durationMin > 0);
    if (!fits.length) return null;
    return Math.min(...fits.map((r) => r.durationMin * 60 * (km / r.distanceKm)));
  };
  const rows = [...STANDARD_PRS, ...state.prDistances.map((km) => ({ km, label: `${km} km`, custom: true }))];
  const add = () => {
    const km = Math.round(parseFloat(text.replace(',', '.')) * 100) / 100;
    if (km > 0 && km <= 200) dispatch({ type: 'addPrDistance', km });
    setText('');
    setAdding(false);
  };
  return (
    <Card style={{ marginTop: S.sm, paddingVertical: S.sm }}>
      {rows.map((row, i) => {
        const t = best(row.km);
        return (
          <View key={row.label} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
            <Txt v="h3" style={{ flex: 1, fontSize: 16 }}>{row.label}</Txt>
            <Txt v="h3" color={t ? C.ink : C.muted}>{t ? clock(t) : 'No time yet'}</Txt>
            {'custom' in row && (
              <Pressable hitSlop={8} style={{ marginLeft: S.md }} onPress={() => { tap(); dispatch({ type: 'removePrDistance', km: row.km }); }}>
                <Icon name="close-circle" size={18} color={C.lineDark} />
              </Pressable>
            )}
          </View>
        );
      })}
      {adding ? (
        <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', paddingVertical: S.sm }}>
          <TextInput autoFocus value={text} onChangeText={setText} onSubmitEditing={add} keyboardType="decimal-pad" placeholder="Distance in km" placeholderTextColor={C.muted} style={{ flex: 1, fontFamily: F.bold, fontSize: 16, color: C.ink, borderWidth: 2, borderColor: C.line, borderRadius: R.md, padding: S.sm }} />
          <Button title="Add" size="md" color={C.success} onPress={add} />
        </View>
      ) : (
        <Button title="Track another distance" icon="add" variant="ghost" color={C.xp} onPress={() => setAdding(true)} />
      )}
    </Card>
  );
}
