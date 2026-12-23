/**
 * Nudges in the interface: the settings card, the flame that fronts them, and
 * the explanation behind the info icon. The rules live in @/domain/reminders.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Platform, Pressable, Switch, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { DEMO } from '@/demo/flag';
import { DAY_SHORT } from '@/domain/dates';
import { timeFor } from '@/domain/habitEngine';
import { clock, LINES, nudgeTime, QUIET_UNTIL } from '@/domain/reminders';
import type { Goal } from '@/domain/types';
import { sendTestPush } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { refreshReminders, turnOffReminders, turnOnReminders, updateReminders, useReminders, type ReminderStatus } from '@/state/reminders';
import { useStore } from '@/state/store';

import { Sheet } from './chrome';
import { Flame } from './graphics';
import { InstallGuide } from './installGuide';
import { Button, Card, Icon, Pill, Txt, tap } from './kit';
import { C, F, R, S } from './theme';

const SHOE = 'M0 0H8C9 3 13 4 17 5C20 6 20 9 20 10H0Z';
const SOLE = 'M-1 10H21V11.5C21 13 20 14 18.5 14H1.5C0 14 -1 13 -1 11.5Z';

function Shoe({ size, left, step, late }: { size: number; left: number; step: SharedValue<number>; late?: boolean }) {
  const anim = useAnimatedStyle(() => {
    const lift = Math.max(0, Math.sin((step.value + (late ? 0.5 : 0)) * Math.PI * 2));
    return { transform: [{ translateY: -lift * size * 0.07 }, { rotate: `${-lift * 16}deg` }] };
  });
  const width = size * 0.27;
  return (
    <Animated.View style={[{ position: 'absolute', left: size * left, bottom: 0 }, anim]}>
      <Svg width={width} height={width * 0.7} viewBox="-1.5 -0.5 23 16">
        <Path d={SHOE} fill={C.xp} />
        <Path d={SOLE} fill="#fff" stroke="#D6D0FF" strokeWidth={0.7} />
      </Svg>
    </Animated.View>
  );
}

/** The flame with its running shoes on, jogging on the spot. */
export function RunningFlame({ size = 120 }: { size?: number }) {
  const still = useReducedMotion();
  const step = useSharedValue(0);
  useEffect(() => {
    if (!still) step.set(withRepeat(withTiming(1, { duration: 760, easing: Easing.linear }), -1));
  }, [step, still]);
  const bounce = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.abs(Math.sin(step.value * Math.PI * 2)) * size * 0.04 }] }));
  return (
    <View aria-hidden style={{ width: size, height: size * 1.08, alignItems: 'center' }}>
      <Animated.View style={bounce}>
        <Flame size={size * 0.92} />
      </Animated.View>
      <Shoe size={size} left={0.2} step={step} />
      <Shoe size={size} left={0.52} step={step} late />
    </View>
  );
}

const WHY: [icon: string, title: string, body: string][] = [
  ['notifications', 'What you get', 'A nudge half an hour before a run you planned. If you don’t plan runs, one after three quiet days. Once a week at most, a heads-up when one or two runs would still keep your streak.'],
  ['heart', 'Why it’s gentle', 'One a day, four a week, and nothing from 9pm to 6:30am. No nudge if you already ran, moved the run or paused for an injury. If a week can’t be kept safely, it stays quiet.'],
  ['hand-left', 'You’re in charge', 'Change your run days to change the times, or turn any of it off here. After two weeks away, nudges stop until you’re back.'],
];

export function NudgeInfo({ color = C.muted }: { color?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="How nudges work" onPress={() => { tap(); setOpen(true); }}>
        <Icon name="information-circle-outline" size={20} color={color} />
      </Pressable>
      {open && (
        <Sheet visible onClose={() => setOpen(false)} title="How nudges work">
          <View style={{ gap: S.lg }}>
            {WHY.map(([icon, title, body]) => (
              <View key={title} style={{ flexDirection: 'row', gap: S.md }}>
                <View style={{ width: 36, height: 36, borderRadius: R.sm, backgroundColor: C.xpTint, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={icon} size={19} color={C.xp} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt v="h3">{title}</Txt>
                  <Txt v="small" color={C.inkSoft}>{body}</Txt>
                </View>
              </View>
            ))}
            <Button title="Got it" color={C.xp} onPress={() => setOpen(false)} />
          </View>
        </Sheet>
      )}
    </>
  );
}

/** "Tue 6:30am, Thu 11:30am", or how it works without set days. */
export function nudgeTimes(habit: Goal['habit']): string {
  const days = [...habit.days].sort((x, y) => x - y);
  if (days.length === 0) return `After three quiet days, at ${clock(nudgeTime(habit.time))}`;
  const times = days.map((d) => clock(nudgeTime(timeFor(habit, d))));
  if (new Set(times).size === 1) return `${days.map((d) => DAY_SHORT[d]).join(', ')} at ${times[0]}`;
  return days.map((d, i) => `${DAY_SHORT[d]} ${times[i]}`).join(', ');
}

/** Keeps the server up to date on this device each time the app is opened. Renders nothing. */
export function ReminderSync() {
  const { sync, account } = useStore();
  const online = sync === 'saved' || sync === 'saving' || sync === 'limited';
  useEffect(() => {
    if (!online) return;
    refreshReminders();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refreshReminders();
    });
    return () => sub.remove();
  }, [online, account]);
  return null;
}

const NOTES: Partial<Record<ReminderStatus, { icon: string; title: string; body: string }>> = {
  'not-connected': { icon: 'construct', title: 'Not connected yet', body: 'RunnX can’t send nudges right now, so nothing will arrive. We’re working on it.' },
  'needs-install': { icon: 'phone-portrait', title: 'First, your home screen', body: 'iPhones only allow nudges from the home-screen app.' },
  blocked: { icon: 'lock-closed', title: 'Your browser said no', body: 'Allow notifications for RunnX in your phone or browser settings, then come back here.' },
  unsupported:
    Platform.OS === 'web'
      ? { icon: 'cloud-offline', title: 'Not in this browser', body: 'This browser can’t show nudges. Try Chrome, Safari or Edge, up to date.' }
      : { icon: 'construct', title: 'Not in this version yet', body: 'For now, nudges only work in RunnX on the web.' },
  offline: { icon: 'cloud-offline', title: 'Can’t check right now', body: 'We couldn’t reach RunnX to see if nudges are on. Try again when you’re online.' },
};

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (on: boolean) => void }) {
  return <Switch accessibilityLabel={label} value={value} onValueChange={(on) => { tap(); onChange(on); }} trackColor={{ true: C.success, false: C.line }} thumbColor="#fff" />;
}

function Line({ icon, title, sub, right }: { icon: string; title: string; sub: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <View style={{ width: 38, height: 38, borderRadius: R.chip, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={C.inkSoft} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="h3" style={{ fontSize: 16 }}>{title}</Txt>
        <Txt v="small" color={C.inkSoft}>{sub}</Txt>
      </View>
      {right}
    </View>
  );
}

/** A line that suits any time of day, for the demo's preview. */
const SAMPLE_NUDGE = LINES.RUN.find((l) => !l.slot)!;
const QUIET_CHOICES = [QUIET_UNTIL, 8 * 60, 10 * 60];
type Test = 'idle' | 'sending' | 'sent' | 'failed';
const TEST_TEXT: Record<Test, string> = { idle: 'Send a test nudge', sending: 'Sending…', sent: 'Sent. Look for it now', failed: 'That didn’t go through. Try again' };

/** Everything about nudges in settings. It only says "on" while they are really being sent. */
export function RemindersCard() {
  const { state, dispatch, account } = useStore();
  const { status, wanted, settings } = useReminders();
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<Test>('idle');
  const { habit } = state.goal;
  const on = status === 'on';
  const note = NOTES[status];

  const toggle = async (want: boolean) => {
    setBusy(true);
    setTest('idle');
    if (want) {
      if ((await turnOnReminders()) === 'on') {
        dispatch({ type: 'setReminders', on: true });
        dispatch({ type: 'completeQuest', id: 'reminders' });
      }
    } else {
      await turnOffReminders();
      dispatch({ type: 'setReminders', on: false });
    }
    setBusy(false);
  };

  const sendTest = async () => {
    setTest('sending');
    setTest((await sendTestPush().catch(() => false)) ? 'sent' : 'failed');
  };

  return (
    <Card style={{ gap: S.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <View style={{ width: 44, height: 44, borderRadius: R.tile, backgroundColor: C.brandTint, alignItems: 'center', justifyContent: 'center' }}>
          <Flame size={30} lit={on} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Txt v="h3">Nudges</Txt>
            <NudgeInfo />
          </View>
          <Txt v="small" color={C.inkSoft}>
            {on ? (DEMO ? 'Shown as on. The demo never sends any.' : 'On for this device. Four a week at most.') : status === 'off' ? (wanted ? 'One more tap and they’re on.' : 'A friendly reminder before you run.') : status === 'checking' ? 'Checking…' : 'A friendly reminder before you run.'}
          </Txt>
        </View>
        {on || status === 'off' ? (
          <View pointerEvents={busy ? 'none' : 'auto'} style={{ opacity: busy ? 0.5 : 1 }}>
            <Toggle label="Nudges" value={on} onChange={toggle} />
          </View>
        ) : (
          note && <Pill text="Off" color={C.inkSoft} tint={C.bg} style={{ alignSelf: 'center' }} />
        )}
      </View>

      {note && (
        <View style={{ flexDirection: 'row', gap: S.md, backgroundColor: C.warnTint, borderRadius: R.md, padding: S.md }}>
          <Icon name={note.icon} size={20} color="#B45309" />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="small" color="#92400E" style={{ fontFamily: F.heavy }}>{note.title}</Txt>
            <Txt v="small" color="#92400E">{note.body}{status === 'not-connected' && wanted ? ' We’ve kept your yes.' : ''}</Txt>
          </View>
        </View>
      )}
      {status === 'needs-install' && (
        <View style={{ gap: S.sm }}>
          <InstallGuide />
          {supabase && !account && (
            <>
              <Txt v="small" color={C.inkSoft}>The home-screen app starts empty. With an account, your runs and streak come with you.</Txt>
              <Button title="Create an account" variant="ghost" color={C.brand} onPress={() => router.push('/account')} />
            </>
          )}
        </View>
      )}
      {(status === 'offline' || status === 'blocked') && <Button title="Check again" size="md" variant="outline" color={C.ink} onPress={() => refreshReminders()} />}

      {on && (
        <>
          <Line icon="footsteps" title="Run-day nudges" sub={habit.days.length ? 'Half an hour before you run' : 'When it’s been a few days'} right={<Toggle label="Run-day nudges" value={settings.runDay} onChange={(runDay) => updateReminders({ runDay })} />} />
          <Line icon="flame" title="Streak heads-up" sub="Once a week at most, when a run would still keep it. It can land on a rest day." right={<Toggle label="Streak heads-up" value={settings.streak} onChange={(streak) => updateReminders({ streak })} />} />
          <View style={{ gap: S.sm }}>
            <Line icon="moon" title="Quiet hours" sub={`Nothing from 9pm to ${clock(settings.quietUntil)}`} />
            <View style={{ flexDirection: 'row', backgroundColor: C.line, borderRadius: R.md, padding: 4 }}>
              {QUIET_CHOICES.map((m) => {
                const picked = settings.quietUntil === m;
                return (
                  <Pressable key={m} style={{ flex: 1 }} accessibilityRole="radio" accessibilityLabel={`Quiet until ${clock(m)}`} accessibilityState={{ checked: picked }} onPress={() => { tap(); updateReminders({ quietUntil: m }); }}>
                    <View style={{ paddingVertical: 10, borderRadius: R.chip, alignItems: 'center', backgroundColor: picked ? '#fff' : 'transparent' }}>
                      <Txt v="small" color={picked ? C.brand : C.inkSoft} style={{ fontFamily: picked ? F.black : F.bold }}>Until {clock(m)}</Txt>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            {settings.quietUntil > nudgeTime('morning') && habit.days.some((d) => timeFor(habit, d) === 'morning') && (
              <Txt v="small" color={C.inkSoft}>Your morning runs won’t get a nudge.</Txt>
            )}
          </View>
        </>
      )}

      <Pressable accessibilityRole="link" onPress={() => { tap(); router.push('/schedule'); }}>
        <Line icon="time" title="Nudge times" sub={nudgeTimes(habit)} right={<Icon name="chevron-forward" size={18} color={C.muted} />} />
      </Pressable>

      {on && DEMO && (
        <View style={{ gap: S.sm }}>
          <Txt v="tiny" color={C.muted}>What a nudge looks like</Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: C.bg, borderRadius: R.md, padding: S.md }}>
            <Flame size={28} />
            <View style={{ flex: 1 }}>
              <Txt v="small" style={{ fontFamily: F.black }}>{SAMPLE_NUDGE.title}</Txt>
              <Txt v="small" color={C.inkSoft}>{SAMPLE_NUDGE.body}</Txt>
            </View>
          </View>
        </View>
      )}

      {on && !DEMO && <Button title={TEST_TEXT[test]} size="md" variant="outline" icon={test === 'sent' ? 'checkmark' : 'paper-plane'} color={test === 'sent' ? C.successDark : C.xp} disabled={test === 'sending'} onPress={sendTest} />}
    </Card>
  );
}
