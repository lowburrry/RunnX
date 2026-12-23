import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DEMO } from '@/demo/flag';
import { DAY_SHORT } from '@/domain/dates';
import { timeFor } from '@/domain/habitEngine';
import { pickPhoto } from '@/lib/photo';
import type { SyncStatus } from '@/state/cloud';
import { removePhoto, savePhoto, useOwnFace, useSocial } from '@/state/social';
import { useStore } from '@/state/store';
import { CloseButton, Screen, Sheet } from '@/ui/chrome';
import { Button, Card, Icon, Pill, SectionTitle, Txt, tap } from '@/ui/kit';
import { RemindersCard } from '@/ui/reminders';
import { Avatar, ErrorText, IconTile, SwitchRow, useAction } from '@/ui/social';
import { C, S } from '@/ui/theme';
import { slotOf } from '@/ui/weekBuilder';

const DEVICES = ['Garmin', 'Apple Watch', 'COROS', 'Suunto', 'Strava'];
const SYNC_TEXT: Record<SyncStatus, string> = {
  off: 'Saved on this device only',
  connecting: 'Connecting…',
  saving: 'Saving…',
  saved: 'Your runs and plan are backed up',
  limited: 'Runs and plan are backed up. New training details stay on this device for now.',
  error: 'Couldn’t reach the cloud. Saved on this device for now.',
};
const MODE = { beginner: 'Beginner', improver: 'Improver', 'self-planner': 'Self-planner' };

function Row({ icon, title, sub, onPress, right }: { icon: string; title: string; sub?: string; onPress?: () => void; right?: React.ReactNode }) {
  return (
    <Pressable accessibilityRole={onPress ? 'link' : undefined} disabled={!onPress} onPress={() => { tap(); onPress?.(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.sm }}>
      <IconTile icon={icon} />
      <View style={{ flex: 1 }}>
        <Txt v="h3" style={{ fontSize: 16 }}>{title}</Txt>
        {sub && <Txt v="small" color={C.muted}>{sub}</Txt>}
      </View>
      {right ?? (onPress && <Icon name="chevron-forward" size={18} color={C.muted} />)}
    </Pressable>
  );
}

export default function Settings() {
  const { state, dispatch, sync, account } = useStore();
  const { ready } = useSocial();
  const face = useOwnFace(state.runner.name);
  const { habit, race } = state.goal;
  const days = [...habit.days].sort((a, b) => a - b);
  const schedule = days.map((d) => `${DAY_SHORT[d]} ${slotOf(timeFor(habit, d)).label.toLowerCase()}`).join(', ');
  const [reset, setReset] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.md }}>
        <CloseButton icon="arrow-back" onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')} />
        <Txt v="h1">Settings</Txt>
      </View>
      <SectionTitle>Profile</SectionTitle>
      <Card style={{ gap: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Avatar {...face} size={56} />
          <View style={{ flex: 1 }}>
            <Txt v="h3">Profile photo</Txt>
            <Txt v="small" color={C.muted}>Choose your own picture, or keep your initial.</Txt>
          </View>
        </View>
        <Button title={face.photo ? 'Change photo' : 'Choose a photo'} icon="camera" color={C.xp} disabled={!ready || busy} onPress={() => run(async () => {
          const photo = await pickPhoto();
          if (!photo) return;
          await savePhoto(photo);
          dispatch({ type: 'completeQuest', id: 'photo' });
        })} />
        {face.photo && <Button title="Remove photo" color={C.inkSoft} variant="ghost" disabled={busy} onPress={() => run(removePhoto)} />}
        <ErrorText>{error}</ErrorText>
        <Row icon="eye" title="What others see" sub="Choose what’s shared and preview your profile" onPress={() => router.push('/profile-sharing')} />
      </Card>
      <SectionTitle>Goal and schedule</SectionTitle>
      <Card>
        <Row icon="calendar" title={`${habit.runsPerWeek} run${habit.runsPerWeek === 1 ? '' : 's'} a week`} sub={schedule || 'Pick your days and times'} onPress={() => router.push('/schedule')} />
        {race && <Row icon="trophy" title={`${race.distance.toUpperCase()} ${race.kind === 'race' ? 'race' : 'time trial'}`} sub={race.date} />}
        <Row icon="footsteps" title={MODE[state.runner.mode]} sub={state.runner.levelReason} />
      </Card>
      <SectionTitle>Run-day reminders</SectionTitle>
      <RemindersCard />
      <SectionTitle>Take a break</SectionTitle>
      <Card>
        <SwitchRow title="Injury pause" sub="Your streak and league rank wait. Nobody is told why." icon="bandage" value={state.runner.injuryPaused} onChange={() => dispatch({ type: 'toggleInjuryPause' })} />
      </Card>
      <SectionTitle>Watches and apps</SectionTitle>
      <Card>
        <Txt v="small" color={C.muted}>RunnX doesn’t sync workouts or runs with these services yet.</Txt>
        {DEVICES.map((name) => <Row key={name} icon={name === 'Strava' ? 'share-social' : 'watch'} title={name} right={<Pill text="Not available" color={C.muted} tint={C.bg} />} />)}
      </Card>
      <SectionTitle>Your data</SectionTitle>
      <Card>
        <Row icon="person-circle" title={account ? 'Your account' : 'Account'} sub={account ?? 'Back up your runs and plan'} onPress={() => router.push('/account')} />
        <Row icon="cloud-done" title="Cloud backup" sub={DEMO ? 'Demo: this shows where your backup would be. Everything stays in this browser.' : SYNC_TEXT[sync]} />
        {!account && <Button title="Start over" icon="refresh" color={C.danger} variant="outline" onPress={() => setReset(true)} />}
      </Card>
      <Sheet visible={reset} title="Start over?" onClose={() => setReset(false)}>
        <Txt v="body" color={C.inkSoft}>This clears your runs and plan on this device. You can’t undo it.</Txt>
        <Button title="Clear my runs and plan" color={C.danger} onPress={() => {
          setReset(false);
          dispatch({ type: 'reset' });
          router.replace('/onboarding');
        }} style={{ marginTop: S.md }} />
      </Sheet>
    </Screen>
  );
}
