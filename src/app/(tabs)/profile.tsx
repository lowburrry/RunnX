/**
 * Profile: mode, goals, watches, reminders, injury pause, settings.
 */
import { router } from 'expo-router';
import { Pressable, Switch, View } from 'react-native';

import type { SyncStatus } from '@/data/cloudSync';
import { DAY_SHORT } from '@/domain/dates';
import { SYNC_WINDOW_DAYS, WATCHES } from '@/domain/syncEngine';
import type { RunnerMode } from '@/domain/types';
import { useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { Button, Card, Icon, OptionCard, Pill, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const MODES: { id: RunnerMode; title: string; sub: string; icon: string; color: string }[] = [
  { id: 'beginner', title: 'Beginner', sub: 'RunnX plans, workouts unlock as you level up', icon: 'footsteps', color: C.success },
  { id: 'improver', title: 'Improver', sub: 'A ready-made plan you can rearrange', icon: 'walk', color: '#3B82F6' },
  { id: 'self-planner', title: 'Self-planner', sub: 'Full calendar, phases and catalog', icon: 'rocket', color: C.xp },
];

const SYNC_LINE: Record<SyncStatus, string> = {
  off: 'Saved on this device only',
  connecting: 'Connecting…',
  syncing: 'Saving your plan and runs…',
  synced: 'Your plan and runs are backed up',
  error: "Couldn’t reach the cloud. Saved on this device, will retry",
};
const SYNC_PILL: Record<SyncStatus, { text: string; color: string; tint: string }> = {
  off: { text: 'Local', color: C.muted, tint: C.bg },
  connecting: { text: '…', color: C.muted, tint: C.bg },
  syncing: { text: 'Saving', color: C.xp, tint: C.xpTint },
  synced: { text: 'Synced', color: C.successDark, tint: C.successTint },
  error: { text: 'Offline', color: '#B45309', tint: C.warnTint },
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
  const { state, dispatch, sync } = useStore();
  const r = state.runner;
  const g = state.goal;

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

      <SectionTitle>How much control</SectionTitle>
      <View style={{ gap: S.sm }}>
        {MODES.map((m) => (
          <OptionCard key={m.id} selected={r.mode === m.id} onPress={() => dispatch({ type: 'setMode', mode: m.id })} title={m.title} subtitle={m.sub} icon={m.icon} color={m.color} compact />
        ))}
      </View>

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
        <Row icon="cloud-done" title="Cloud backup" sub={SYNC_LINE[sync]} right={<Pill text={SYNC_PILL[sync].text} color={SYNC_PILL[sync].color} tint={SYNC_PILL[sync].tint} />} />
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
