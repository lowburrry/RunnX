/**
 * Profile: mode, goals, watches, reminders, injury pause, settings.
 */
import { router } from 'expo-router';
import { Pressable, Switch, View } from 'react-native';

import { DAY_SHORT } from '@/domain/dates';
import { SYNC_WINDOW_DAYS, WATCHES } from '@/domain/syncEngine';
import type { RunnerMode } from '@/domain/types';
import { supabase } from '@/lib/supabase';
import type { SyncStatus } from '@/state/cloud';
import { useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { Button, Card, Icon, Pill, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const MODES: { id: RunnerMode; title: string; sub: string; icon: string; color: string }[] = [
  { id: 'beginner', title: 'Beginner', sub: 'A weekly run count, run/walk welcome. New kinds of runs unlock as you level up.', icon: 'footsteps', color: C.success },
  { id: 'improver', title: 'Improver', sub: 'You build your weeks with RunnX checking them. Harder sessions unlock step by step.', icon: 'walk', color: '#3B82F6' },
  { id: 'self-planner', title: 'Self-planner', sub: 'Everything unlocked: full blocks, phases and the whole catalog.', icon: 'rocket', color: C.xp },
];

const SYNC_TEXT: Record<SyncStatus, string> = {
  off: 'Saved on this device only',
  connecting: 'Connecting…',
  saving: 'Saving…',
  saved: 'Your runs and plan are backed up',
  limited: 'Runs and plan are backed up. New training details stay on this device for now.',
  error: "Couldn't reach the cloud. Saved on this device for now",
};

function Row({ icon, title, sub, right, onPress }: { icon: string; title: string; sub?: string; right?: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon} size={20} color={C.inkSoft} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt v="h3" style={{ fontSize: 16 }}>{title}</Txt>
          {sub && <Txt v="small" color={C.muted}>{sub}</Txt>}
        </View>
        {right}
      </View>
    </Pressable>
  );
}

export default function Profile() {
  const { state, dispatch, sync, account } = useStore();
  const r = state.runner;
  const g = state.goal;
  const mode = MODES.find((m) => m.id === r.mode) ?? MODES[1];

  return (
    <Screen>
      <StatusBar />
      <View style={{ alignItems: 'center', marginTop: S.md }}>
        <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 6, borderBottomColor: C.brandDark }}>
          <Txt v="display" color="#fff">{r.name[0]}</Txt>
        </View>
        <Txt v="h1" style={{ marginTop: S.sm }}>{r.name}</Txt>
        <Pill text={MODES.find((m) => m.id === r.mode)!.title} color={MODES.find((m) => m.id === r.mode)!.color} tint={C.line} />
      </View>

      <SectionTitle>Your level</SectionTitle>
      <Card style={{ gap: S.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: mode.color, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={mode.icon} size={22} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="h3">{mode.title}</Txt>
            <Txt v="small" color={C.inkSoft}>{mode.sub}</Txt>
          </View>
        </View>
        {r.levelReason && <Txt v="small" color={C.inkSoft}>{r.levelReason}</Txt>}
        <View style={{ flexDirection: 'row', gap: S.sm, backgroundColor: C.bg, borderRadius: 12, padding: S.md }}>
          <Icon name="lock-closed" size={16} color={C.muted} />
          <Txt v="tiny" color={C.muted} style={{ flex: 1 }}>Set from your answers when you joined, so RunnX coaches you the right way. It isn’t a setting: RunnX recalibrates your distances and paces from the runs you log.</Txt>
        </View>
      </Card>

      <SectionTitle>Goal</SectionTitle>
      <Card>
        <Row icon="calendar" title={`${g.habit.days.length} runs a week`} sub={g.habit.days.map((d) => DAY_SHORT[d]).join(', ') + ` · ${g.habit.time}`} />
        {g.race && <Row icon="trophy" title={`${g.race.distance.toUpperCase()} ${g.race.kind === 'race' ? 'race' : 'time trial'}`} sub={g.race.date} />}
      </Card>

      <SectionTitle>Watches</SectionTitle>
      <Card>
        <Txt v="small" color={C.muted} style={{ marginBottom: S.sm }}>
          RunnX sends your next {SYNC_WINDOW_DAYS / 7} weeks to your watch and refreshes it whenever the plan changes. Finished runs come back automatically.
        </Txt>
        {WATCHES.map((w) => {
          const on = r.watches.includes(w.brand);
          const ready = w.status === 'ready';
          return (
            <Row
              key={w.brand}
              icon="watch"
              title={w.name}
              sub={on ? 'Connected' : w.note}
              right={ready ? <Switch value={on} onValueChange={() => { tap(); dispatch({ type: 'toggleWatch', brand: w.brand }); }} trackColor={{ true: C.success, false: C.line }} thumbColor="#fff" /> : <Pill text="Soon" color={C.muted} tint={C.bg} />}
            />
          );
        })}
        <Row icon="share-social" title="Strava" sub="Share finished runs (coming soon)" right={<Pill text="Soon" color={C.muted} tint={C.bg} />} />
      </Card>

      <SectionTitle>Habits</SectionTitle>
      <Card>
        <Row icon="notifications" title="Run-day reminders" sub="One nudge on run days, never on rest days" right={<Switch value={r.reminders} onValueChange={(on) => dispatch({ type: 'setReminders', on })} trackColor={{ true: C.success, false: C.line }} thumbColor="#fff" />} />
        <Row icon="bandage" title="Injury pause" sub="Freezes your streak without using protectors" right={<Switch value={r.injuryPaused} onValueChange={() => dispatch({ type: 'toggleInjuryPause' })} trackColor={{ true: C.shield, false: C.line }} thumbColor="#fff" />} />
        <Row icon="phone-portrait" title="Home-screen widget" sub="Offered after your first run" right={<Pill text="Soon" color={C.muted} tint={C.bg} />} />
      </Card>

      <SectionTitle>Your data</SectionTitle>
      <Card>
        {supabase && <Row icon="person-circle" title={account ? 'Signed in' : 'Create an account'} sub={account ?? 'Sign in so your runs and plan stay safe on any device'} right={<Icon name="chevron-forward" size={18} color={C.muted} />} onPress={() => router.push('/account')} />}
        <Row icon="cloud-done" title="Cloud backup" sub={SYNC_TEXT[sync]} right={<Pill text={sync === 'saved' ? 'On' : sync === 'limited' ? 'Limited' : sync === 'error' ? 'Offline' : sync === 'off' ? 'Off' : '…'} color={sync === 'error' ? C.danger : sync === 'saved' ? C.success : C.muted} tint={C.bg} />} />
      </Card>

      <View style={{ marginTop: S.xl }}>
        <Button
          title="Start over (demo)"
          icon="refresh"
          variant="outline"
          color={C.danger}
          onPress={() => {
            dispatch({ type: 'reset' });
            router.replace('/onboarding');
          }}
        />
        <Txt v="tiny" color={C.muted} center style={{ marginTop: S.sm }}>Preview build: the first three weeks are demo runs so the screens have history.</Txt>
      </View>
    </Screen>
  );
}
