/**
 * The running algorithm in the interface: what it is, why a kind of run can wait, and how
 * close the fast track is. It advises; the runner can always open things anyway.
 */
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { UNLOCK_PATH } from '@/domain/catalog';
import type { FastTrack } from '@/domain/compass';
import { prettyDate } from '@/domain/dates';
import { clock } from '@/domain/trends';
import { useDerived, useStore } from '@/state/store';

import { Sheet } from './chrome';
import { Button, Card, Icon, ProgressBar, Txt, tap } from './kit';
import { C, F, R, S } from './theme';

export const COMPASS = { color: '#1F6F66', tint: '#F0F5F3', border: '#D3E1DD' };

const ABOUT = [
  { icon: 'eye', title: 'What it reads', text: 'Your real runs: how far, how long, how easy they felt, timed efforts, and heart rate if you have it. Recordings that don’t look like you running, such as a bike ride, are left out.' },
  { icon: 'compass', title: 'What it does', text: 'It works out what you can do now, suggests run sizes that fit, and says which kinds of runs suit you yet.' },
  { icon: 'hand-left', title: 'What it never does', text: 'It doesn’t lock you out, and XP doesn’t decide which workouts it suggests. It gives you the reason, and you choose the route.' },
  { icon: 'help-circle', title: 'How sure is it?', text: 'It’s an estimate from a handful of runs, so it speaks in ranges. Rating your runs and the odd timed effort make it sharper.' },
];

/** Small info icon that explains how RunnX suggests runs. */
export function CompassInfo({ color = COMPASS.color, size = 20, onOpen }: { color?: string; size?: number; onOpen?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="How RunnX suggests runs" onPress={() => { tap(); setOpen(true); onOpen?.(); }}>
        <Icon name="information-circle-outline" size={size} color={color} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="How RunnX suggests runs">
        <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: S.lg }}>
          {ABOUT.map((a) => <InfoRow key={a.title} {...a} />)}
        </ScrollView>
      </Sheet>
    </>
  );
}

export function InfoRow({ icon, title, text, color = COMPASS.color }: { icon: string; title: string; text: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: S.md }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: color + '1A', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{title}</Txt>
        <Txt v="small" color={C.inkSoft}>{text}</Txt>
      </View>
    </View>
  );
}

/** Why each step of the path can wait a little. */
const WHY_WAIT: Record<number, string> = {
  1: 'A week or so of just running shows you which days really work. Planning is easier after that.',
  2: 'Tempo runs load your legs more than easy ones. One kept week of easy running gives them a head start.',
  3: 'Faster running pulls harder on calves and tendons, and those adapt more slowly than your lungs. Two kept weeks help them catch up.',
  4: 'These are the fastest runs in the app. Three kept weeks first makes aches less likely, and you’ll get more out of them.',
};

const weeks = (n: number) => `${n} kept week${n === 1 ? '' : 's'}`;

/** When RunnX recommends a step on the normal path. */
export function waitText(stage: number): string {
  const s = UNLOCK_PATH[stage];
  if (!s) return '';
  if (s.keptWeeks) return `Suggested after ${weeks(s.keptWeeks)}`;
  return s.level > 1 ? `Suggested from level ${s.level}, or after ${weeks(1)}` : 'Open from the start';
}

/**
 * Shows its children once a stage is open to the runner. Until then it says why
 * the stage can wait and lets them open it anyway.
 */
export function StageGate({ stage, title, children }: { stage: number; title?: string; children?: ReactNode }) {
  const { dispatch } = useStore();
  const d = useDerived();
  const step = UNLOCK_PATH[Math.min(stage, UNLOCK_PATH.length - 1)];
  if (d.stage >= step.stage) return <>{children}</>;
  const need = step.keptWeeks || 1;
  const track = d.compass.track;
  const paused = track?.steps.some((s) => s.id === 'pain' && !s.done);
  return (
    <Card color={COMPASS.tint} border={COMPASS.border} style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 44, height: 44, borderRadius: R.md, backgroundColor: COMPASS.color, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={step.icon} size={22} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">{title ?? step.title}</Txt>
          <Txt v="small" color={COMPASS.color} style={{ fontFamily: F.bold }}>Not suggested just yet</Txt>
        </View>
        <CompassInfo />
      </View>
      <Txt v="small" color={C.inkSoft}>
        {paused ? 'Your injury pause is on. Let things settle first, and come back to this when running feels normal. ' : ''}{WHY_WAIT[step.stage]}
      </Txt>
      <View style={{ gap: 6 }}>
        <ProgressBar value={d.keptTotal / need} color={COMPASS.color} height={10} track="#fff" />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.sm }}>
          <Txt v="tiny" color={C.inkSoft} style={{ fontSize: 12 }}>{Math.min(d.keptTotal, need)} of {weeks(need)}</Txt>
          {track && (
            <Pressable hitSlop={10} accessibilityRole="link" onPress={() => { tap(); router.push('/level'); }}>
              <Txt v="tiny" color={COMPASS.color} style={{ fontSize: 12, textDecorationLine: 'underline' }}>Fast track: {track.steps.filter((s) => s.done).length} of {track.steps.length}</Txt>
            </Pressable>
          )}
        </View>
      </View>
      <Button title="Open it anyway" icon="lock-open" size="md" color={COMPASS.color} onPress={() => dispatch({ type: 'openStage', stage: step.stage })} />
      <Txt v="tiny" color={C.inkSoft} center style={{ fontSize: 12 }}>
        Your call.{step.stage > d.stage + 1 ? ' This opens the steps before it too.' : ''}{step.stage > 1 ? ' Start small. We suggest one hard run a week at first.' : ''}
      </Txt>
    </Card>
  );
}

/** What the fast track asks for, and how much of it is done. */
export function FastTrackCard({ track }: { track: FastTrack }) {
  const best = track.best;
  const bestText = best && `${Math.round(best.distanceKm * 10) / 10} km in ${clock(best.durationMin * 60)} on ${prettyDate(best.date)}`;
  const ran = track.steps[0].done;
  const text = {
    timed: {
      title: 'One timed effort',
      body: ran ? `${bestText}. That’s all the proof it needs.` : `About 16:20 for 3 km, 28:00 for 5 km, or the same over a longer run. Warm up, hold a strong pace and rate it “All out”.${best ? ` Your best so far: ${bestText}.` : ''}`,
    },
    easy: { title: 'Two easy runs that match', body: '15 minutes or more, rated “Easy” or “Very easy”, at a pace that fits your timed effort. They show the speed isn’t a one-off.' },
    pain: { title: 'Nothing hurts', body: track.steps[2].done ? 'Your injury pause is off. Turn it on in Profile if something hurts.' : 'Your injury pause is on. The rest of your progress stays while you heal.' },
  };
  return (
    <Card style={{ gap: S.lg }} color={track.done ? C.successTint : C.card} border={track.done ? C.successLine : C.line}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 44, height: 44, borderRadius: R.md, backgroundColor: track.done ? C.success : C.flame, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="flash" size={24} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3">{track.done ? 'You’re on the fast track' : 'Fast track'}</Txt>
          <Txt v="small" color={C.inkSoft}>{track.done ? 'Your runs show you’re ready. Every workout is suggested.' : 'Already quick? No weeks to wait. These three open everything.'}</Txt>
        </View>
      </View>
      {track.steps.map((s) => (
        <View key={s.id} style={{ flexDirection: 'row', gap: S.md }}>
          <Icon name={s.done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={s.done ? C.success : C.lineDark} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.sm }}>
              <Txt v="h3" style={{ fontSize: 15, flex: 1 }}>{text[s.id].title}</Txt>
              {s.need > 1 && <Txt v="h3" color={s.done ? C.successDark : C.muted} style={{ fontSize: 15 }}>{s.have} of {s.need}</Txt>}
            </View>
            <Txt v="small" color={C.inkSoft}>{text[s.id].body}</Txt>
          </View>
        </View>
      ))}
      {track.leftOut > 0 && <LeftOut n={track.leftOut} />}
      {!track.done && <Txt v="tiny" color={C.muted} style={{ fontSize: 12 }}>It’s optional. Your weeks open the same workouts anyway.</Txt>}
    </Card>
  );
}

export function LeftOut({ n }: { n: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <Icon name="funnel-outline" size={14} color={C.muted} />
      <Txt v="tiny" color={C.muted} style={{ fontSize: 12, flex: 1 }}>{n === 1 ? '1 recording was' : `${n} recordings were`} left out because {n === 1 ? 'it doesn’t' : 'they don’t'} look like you running (a bike ride or a GPS jump, maybe).</Txt>
    </View>
  );
}
