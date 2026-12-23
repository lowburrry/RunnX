/**
 * Onboarding: short, friendly questions, Duolingo-style, that set the
 * runner's mode and build their first plan. Spec: "Onboarding flow".
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DAY_LONG, addDays, mondayOf, prettyDate, todayISO, weekday } from '@/domain/dates';
import { placeRunner } from '@/domain/abilityEngine';
import { timeFor } from '@/domain/habitEngine';
import { questDef } from '@/domain/quests';
import { clock, nudgeTime } from '@/domain/reminders';
import { addWorkout, createBlock, defaultRange, type Sizing } from '@/domain/planEngine';
import { capRange, MIN_BLOCK_WEEKS } from '@/domain/guardrails';
import { minPerKm } from '@/domain/mileage';
import { DaySlotPicker, WeekBuilder } from '@/ui/weekBuilder';
import { WATCHES } from '@/domain/syncEngine';
import type { Goal, PlannedWorkout, RaceDistance, RunnerMode, WatchBrand } from '@/domain/types';
import { onIPhoneTab } from '@/lib/push';
import { supabase } from '@/lib/supabase';
import { turnOffReminders, turnOnReminders, useReminders, type ReminderStatus } from '@/state/reminders';
import { useStore, type OnboardingAnswers } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { PopBadge } from '@/ui/graphics';
import { InstallGuide, InstallSteps } from '@/ui/installGuide';
import { Button, Card, Chip, Icon, OptionCard, ProgressBar, Rise, Txt, tap } from '@/ui/kit';
import { NudgeInfo, RunningFlame } from '@/ui/reminders';
import { RuleInfo } from '@/ui/ruleInfo';
import { LogoName, LogoX } from '@/ui/logo';
import { C, F, R, S } from '@/ui/theme';

type StepId = 'welcome' | 'home' | 'name' | 'why' | 'where' | 'detail' | 'level' | 'injury' | 'days' | 'race' | 'plan' | 'watch' | 'reminders';

/** Weekly distance buckets: what runners can answer without a spreadsheet. */
const WEEKLY: { km: number; label: string }[] = [
  { km: 0, label: 'None yet' },
  { km: 3, label: 'Under 5 km' },
  { km: 7, label: '5–10 km' },
  { km: 15, label: '10–20 km' },
  { km: 25, label: '20–30 km' },
  { km: 37, label: '30–45 km' },
  { km: 52, label: '45–60 km' },
  { km: 70, label: '60 km +' },
];
const LONGEST: { km: number; label: string }[] = [
  { km: 3, label: 'Under 5 km' },
  { km: 7, label: '5–8 km' },
  { km: 10, label: '8–12 km' },
  { km: 15, label: '12–18 km' },
  { km: 21, label: '18–25 km' },
  { km: 28, label: '25 km +' },
];
const MODE_INFO: Record<RunnerMode, { title: string; icon: string; color: string; line: string }> = {
  beginner: { title: 'Beginner', icon: 'footsteps', color: C.success, line: 'A weekly run count, run/walk welcome. New kinds of runs unlock as you level up.' },
  improver: { title: 'Improver', icon: 'walk', color: '#3B82F6', line: 'You build your weeks with RunnX checking them. Harder sessions unlock step by step.' },
  'self-planner': { title: 'Self-planner', icon: 'rocket', color: C.xp, line: 'Everything unlocked: full blocks, phases and the whole workout catalog.' },
};

const DISTANCES: { id: RaceDistance; label: string }[] = [
  { id: '5k', label: '5K' },
  { id: '10k', label: '10K' },
  { id: 'half', label: 'Half' },
  { id: 'marathon', label: 'Marathon' },
];

/** The coach's line. RunnX speaks in short, warm sentences. */
function Coach({ text }: { text: string }) {
  const bob = useSharedValue(0);
  useEffect(() => {
    bob.value = withRepeat(withSequence(withTiming(-3, { duration: 900 }), withTiming(0, { duration: 900 })), -1);
  }, [bob]);
  const anim = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.md, marginBottom: S.xl }}>
      <Animated.View style={[{ width: 52, height: 52, borderRadius: 16, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }], borderBottomWidth: 4, borderBottomColor: C.brandDark }, anim]}>
        <LogoX size={28} />
      </Animated.View>
      <View style={{ flex: 1, backgroundColor: '#fff', borderWidth: 2, borderColor: C.line, borderRadius: R.lg, borderBottomLeftRadius: 4, padding: S.md }}>
        <Txt v="h3">{text}</Txt>
      </View>
    </View>
  );
}

function Teach({ text }: { text: string }) {
  return (
    <Rise delay={120} style={{ marginTop: S.lg }}>
      <View style={{ flexDirection: 'row', gap: S.sm, backgroundColor: C.successTint, borderRadius: R.md, padding: S.md, alignItems: 'center' }}>
        <Icon name="bulb" size={20} color={C.successDark} />
        <Txt v="small" color={C.successDark} style={{ flex: 1, fontFamily: F.bold }}>{text}</Txt>
      </View>
    </Rise>
  );
}

export default function Onboarding() {
  const { state, dispatch } = useStore();
  // A saved plan can arrive from the cloud after this screen has opened.
  const toAccount = useRef(false);
  useEffect(() => {
    if (!state.onboarded) return;
    router.replace('/today');
    if (toAccount.current) router.push('/account');
  }, [state.onboarded]);
  const [iPhoneTab] = useState(onIPhoneTab);
  const [addedHome, setAddedHome] = useState(false);
  const [i, setI] = useState(0);
  const [a, setA] = useState<OnboardingAnswers>({
    name: '',
    why: 'habit',
    experience: 'none',
    weeklyKm: 0,
    runsPerWeekNow: 0,
    canJog10: true,
    injury: false,
    runsPerWeek: 3,
    days: [],
    time: 'evening',
    race: undefined,
    watches: [],
    reminders: false,
    firstWeek: [],
  });
  const [why, setWhy] = useState<Goal['why'] | null>(null);
  const [weeklyKm, setWeeklyKm] = useState<number | null>(null);
  const [runsNow, setRunsNow] = useState<number | null>(null);
  const [can30, setCan30] = useState<boolean | null>(null);
  const [longest, setLongest] = useState<number | null>(null);
  const [injury, setInjury] = useState<boolean | null>(null);
  const [raceKind, setRaceKind] = useState<'none' | 'race' | 'timetrial' | null>(null);
  const [distance, setDistance] = useState<RaceDistance>('5k');
  const [weeksOut, setWeeksOut] = useState(8);
  const [watch, setWatch] = useState<WatchBrand | 'none' | null>(null);

  // Placement comes from facts (weekly distance, runs a week), not a self-rating, and is final.
  const lowVolume = weeklyKm !== null && (weeklyKm < 10 || (runsNow ?? 0) === 0);
  const placement = useMemo(
    () => (weeklyKm === null || runsNow === null ? null : placeRunner({ weeklyKm, runsPerWeek: runsNow, longestRecentRunKm: longest ?? undefined, canRun30MinNonstop: lowVolume ? can30 === true : true })),
    [weeklyKm, runsNow, longest, can30, lowVolume],
  );
  const exp = placement?.experience ?? null;
  const sizing = useMemo<Sizing>(() => ({ experience: exp ?? 'some', weeklyKm: weeklyKm ?? undefined, runsPerWeekNow: runsNow ?? undefined, longestRecentKm: longest ?? undefined }), [exp, weeklyKm, runsNow, longest]);
  // Absolute beginners don't build a plan: they pick a weekly run count instead, and skip races for now.
  const simple = exp === 'none';
  const steps: StepId[] = ['welcome', ...(iPhoneTab ? ['home' as const] : []), 'name', 'why', 'where', 'detail', 'level', 'injury', 'days', ...(simple ? [] : ['race' as const]), 'plan', 'watch', 'reminders'];
  const step = steps[i];
  const set = (patch: Partial<OnboardingAnswers>) => setA((p) => ({ ...p, ...patch }));

  const race = useMemo<Goal['race']>(() => {
    if (!raceKind || raceKind === 'none') return undefined;
    return { kind: raceKind, distance, date: addDays(mondayOf(todayISO()), weeksOut * 7 - 1) };
  }, [raceKind, distance, weeksOut]);

  const tooBig = exp === 'none' && race && (distance === 'marathon' || (distance === 'half' && weeksOut < 16));

  const valid: Record<StepId, boolean> = {
    welcome: true,
    home: true,
    name: a.name.trim().length > 0,
    why: !!why,
    where: weeklyKm !== null && runsNow !== null,
    detail: lowVolume ? can30 !== null : longest !== null,
    level: !!placement,
    injury: injury !== null,
    days: simple ? a.runsPerWeek >= 1 : a.days.length >= 1,
    race: raceKind !== null && (raceKind === 'none' || weeksOut >= MIN_BLOCK_WEEKS[distance]),
    plan: simple || a.firstWeek.length >= 1,
    watch: watch !== null,
    reminders: true,
  };

  const next = () => {
    if (step === 'reminders') return;
    setI((n) => Math.min(steps.length - 1, n + 1));
  };
  const back = () => (i === 0 ? null : setI((n) => n - 1));

  // Skipped steps come back as quests, so nothing here is required to finish.
  const skipQuest = simple ? undefined : step === 'days' && a.days.length === 0 ? questDef('schedule') : step === 'plan' && a.firstWeek.length === 0 ? questDef('plan') : undefined;
  const plannedRuns = Math.max(...[0, 1].map((w) => a.firstWeek.filter((r) => (r.week ?? 0) === w).length));
  const runsPerWeek = simple ? a.runsPerWeek : Math.max(a.days.length || 3, plannedRuns);

  const finish = (reminders: boolean) => {
    dispatch({
      type: 'onboard',
      answers: {
        ...a,
        runsPerWeek,
        race: simple ? undefined : race,
        firstWeek: simple ? [] : a.firstWeek,
        why: why ?? 'habit',
        experience: exp ?? 'none',
        mode: placement?.mode,
        levelReason: placement?.reason,
        weeklyKm: weeklyKm ?? 0,
        runsPerWeekNow: runsNow ?? 0,
        longestRecentKm: longest ?? undefined,
        canJog10: exp !== 'none' || can30 === true,
        injury: !!injury,
        watches: watch && watch !== 'none' ? [watch] : [],
        reminders,
      },
    });
    if (reminders) dispatch({ type: 'completeQuest', id: 'reminders' });
  };

  const { status: nudges } = useReminders();
  const [asking, setAsking] = useState(false);
  const sayYes = async () => {
    setAsking(true);
    const status = await turnOnReminders();
    setAsking(false);
    if (status === 'on' || status === 'off' || status === 'not-connected') finish(status === 'on');
  };

  const planGoal = useMemo<Goal>(
    () => ({ why: why ?? 'habit', habit: { runsPerWeek: a.days.length || 3, days: a.days, time: a.time, times: a.times }, race }),
    [why, a.days, a.time, a.times, race],
  );
  const firstDay = a.days.length ? Math.min(...a.days) : null;
  const nudgeExample = firstDay === null
    ? 'Only when it’s been a few days since your last run.'
    : `Half an hour before you run. For ${DAY_LONG[firstDay]}, that’s ${clock(nudgeTime(timeFor(a, firstDay)))}.`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: step === 'welcome' ? C.brand : C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
          {step !== 'welcome' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingTop: S.md }}>
              <CloseButton icon="arrow-back" onPress={back} />
              <View style={{ flex: 1 }}>
                <ProgressBar value={i / (steps.length - 1)} color={C.brand} height={16} />
              </View>
            </View>
          )}

          <ScrollView key={step} contentContainerStyle={{ padding: S.lg, paddingTop: S.xl, flexGrow: 1 }} keyboardShouldPersistTaps="handled">
            {step === 'welcome' && <Welcome />}

            {step === 'home' && !addedHome && (
              <Rise>
                <Coach text="On an iPhone? Put me on your home screen first." />
                <Card><InstallSteps /></Card>
                <Teach text="iPhones keep the home-screen app separate from this page. Start there, and your answers stay with you." />
                <Teach text="It opens full screen, works offline and can nudge you on run days." />
              </Rise>
            )}
            {step === 'home' && addedHome && (
              <Rise style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <PopBadge icon="phone-portrait" color={C.success} size={110} />
                <Txt v="h1" center style={{ marginTop: S.xl }}>See you there!</Txt>
                <Txt v="body" center color={C.inkSoft} style={{ marginTop: S.sm }}>Tap the RunnX icon on your home screen and get started from there. You can close this page.</Txt>
              </Rise>
            )}

            {step === 'name' && (
              <Rise>
                <Coach text="Hi! I'm RunnX. What should I call you?" />
                <TextInput
                  autoFocus
                  value={a.name}
                  onChangeText={(name) => set({ name })}
                  placeholder="Your first name"
                  placeholderTextColor={C.muted}
                  onSubmitEditing={() => valid.name && next()}
                  style={{ fontFamily: F.heavy, fontSize: 22, color: C.ink, backgroundColor: '#fff', borderWidth: 2, borderBottomWidth: 4, borderColor: C.line, borderRadius: R.lg, padding: S.lg }}
                />
              </Rise>
            )}

            {step === 'why' && (
              <Rise>
                <Coach text={`Nice to meet you, ${a.name.trim() || 'runner'}! What brings you here?`} />
                <View style={{ gap: S.md }}>
                  {([
                    ['habit', 'Start a running habit', 'leaf'],
                    ['faster', 'Get faster', 'flash'],
                    ['race', 'Train for a race', 'trophy'],
                    ['health', 'Feel healthier', 'heart'],
                    ['return', 'Come back after a break', 'refresh'],
                  ] as const).map(([id, title, icon]) => (
                    <OptionCard key={id} selected={why === id} onPress={() => setWhy(id)} title={title} icon={icon} compact />
                  ))}
                </View>
              </Rise>
            )}

            {step === 'where' && (
              <Rise>
                <Coach text="Over the last month, how far do you run in a typical week?" />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
                  {WEEKLY.map((o) => (
                    <Chip key={o.km} label={o.label} selected={weeklyKm === o.km} onPress={() => { setWeeklyKm(o.km); if (o.km === 0) setRunsNow(0); }} color="#3B82F6" />
                  ))}
                </View>
                <Txt v="label" color={C.muted} style={{ marginTop: S.xl, marginBottom: S.sm }}>And how many runs a week?</Txt>
                <View style={{ flexDirection: 'row', gap: S.sm, justifyContent: 'space-between' }}>
                  {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <View key={n} style={{ flex: 1 }}>
                      <Chip label={n === 7 ? '7+' : `${n}`} selected={runsNow === n} onPress={() => setRunsNow(n)} color="#3B82F6" />
                    </View>
                  ))}
                </View>
                <Teach text="Real numbers beat labels. RunnX sizes your runs from these, then keeps adjusting from the runs you log." />
              </Rise>
            )}

            {step === 'detail' && (
              <Rise>
                {lowVolume ? (
                  <>
                    <Coach text="Can you run for 30 minutes without stopping?" />
                    <View style={{ gap: S.md }}>
                      <OptionCard selected={can30 === true} onPress={() => setCan30(true)} title="Yes" icon="checkmark-circle" color={C.success} />
                      <OptionCard selected={can30 === false} onPress={() => setCan30(false)} title="Not yet" subtitle="We'll start with run/walk" icon="walk" color={C.success} />
                    </View>
                    {can30 === false && <Teach text="Walking breaks aren't cheating. They are how almost every runner starts." />}
                  </>
                ) : (
                  <>
                    <Coach text="What's your longest run in the last month?" />
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
                      {LONGEST.map((o) => (
                        <Chip key={o.km} label={o.label} selected={longest === o.km} onPress={() => setLongest(o.km)} color="#3B82F6" />
                      ))}
                    </View>
                    <Teach text="Your longest recent run sets a safe ceiling: no run more than about 10% longer for now." />
                  </>
                )}
              </Rise>
            )}

            {step === 'level' && placement && (
              <Rise>
                <Coach text="Here's where you start." />
                <Card color={MODE_INFO[placement.mode].color + '14'} border={MODE_INFO[placement.mode].color} style={{ gap: S.sm }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                    <View style={{ width: 52, height: 52, borderRadius: R.md, backgroundColor: MODE_INFO[placement.mode].color, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={MODE_INFO[placement.mode].icon} size={28} color="#fff" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt v="label" color={MODE_INFO[placement.mode].color}>Your level</Txt>
                      <Txt v="h1">{MODE_INFO[placement.mode].title}</Txt>
                    </View>
                  </View>
                  <Txt v="body" color={C.inkSoft}>{placement.reason}</Txt>
                  <Txt v="small" color={C.inkSoft}>{MODE_INFO[placement.mode].line}</Txt>
                  {!simple && (
                    <View style={{ flexDirection: 'row', gap: S.sm, marginTop: 4 }}>
                      <Pill2 label="Easy runs" value={`${placement.easyRunKm.min}–${placement.easyRunKm.max} km`} />
                      <Pill2 label="Long run" value={`${placement.longRunKm.min}–${placement.longRunKm.max} km`} />
                    </View>
                  )}
                </Card>
                <Teach text="Your level comes from these answers. From here, the runs you log can move it up." />
              </Rise>
            )}

            {step === 'injury' && (
              <Rise>
                <Coach text="Any injury or health concern right now?" />
                <View style={{ gap: S.md }}>
                  <OptionCard selected={injury === false} onPress={() => setInjury(false)} title="No, all good" icon="happy" color={C.success} />
                  <OptionCard selected={injury === true} onPress={() => setInjury(true)} title="Yes, something's niggling" icon="bandage" color={C.warn} />
                </View>
                {injury && <Teach text="If running hurts, rest it and have it checked. You can pause your streak in the app without losing it." />}
              </Rise>
            )}

            {step === 'days' && simple && (
              <Rise>
                <Coach text="How many times a week would you like to run? Any days, any length." />
                <View style={{ flexDirection: 'row', gap: S.sm, justifyContent: 'space-between' }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <View key={n} style={{ flex: 1 }}>
                      <Chip label={`${n}`} selected={a.runsPerWeek === n} onPress={() => set({ runsPerWeek: n })} />
                    </View>
                  ))}
                </View>
                <Teach text={`${a.runsPerWeek} run${a.runsPerWeek > 1 ? 's' : ''} a week, whenever suits you. Ten minutes counts. Showing up is the whole game.`} />
                <Teach text="This isn't a lifetime commitment. Change it any week as you find your rhythm." />
              </Rise>
            )}

            {step === 'days' && !simple && (
              <Rise>
                <Coach text="Which days could you run? Pick what's realistic, not ideal." />
                <DaySlotPicker habit={a} onChange={set} />
                {a.days.length > 0 && (
                  <Teach text={a.days.length >= 5 ? 'Most of these will be easy. Easy days are where most of your fitness is built.' : `${a.days.length} run${a.days.length > 1 ? 's' : ''} a week. Easy days are where most of your fitness is built.`} />
                )}
                <Teach text="These days aren't a lifetime commitment. You can move any run, any week, whenever life changes." />
              </Rise>
            )}

            {step === 'race' && (
              <Rise>
                <Coach text="Are you training towards something?" />
                <View style={{ gap: S.md }}>
                  <OptionCard selected={raceKind === 'none'} onPress={() => setRaceKind('none')} title="Just the habit for now" icon="leaf" compact />
                  <OptionCard selected={raceKind === 'race'} onPress={() => setRaceKind('race')} title="A race" icon="trophy" compact color={C.flame} />
                  <OptionCard selected={raceKind === 'timetrial'} onPress={() => setRaceKind('timetrial')} title="A time trial on my own" icon="stopwatch" compact color={C.xp} />
                </View>
                {raceKind && raceKind !== 'none' && (
                  <Rise style={{ marginTop: S.xl, gap: S.md }}>
                    <View style={{ flexDirection: 'row', gap: S.sm }}>
                      {DISTANCES.map((d) => (
                        <Chip key={d.id} label={d.label} selected={distance === d.id} onPress={() => { setDistance(d.id); setWeeksOut((w) => Math.max(w, MIN_BLOCK_WEEKS[d.id])); }} color={C.flame} />
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', gap: S.sm }}>
                      {[6, 8, 10, 12, 14, 16].filter((w) => w >= MIN_BLOCK_WEEKS[distance]).map((w) => (
                        <Chip key={w} label={`${w} wks`} selected={weeksOut === w} onPress={() => setWeeksOut(w)} color={C.flame} />
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Txt v="tiny" color={C.muted} style={{ flex: 1 }}>
                        A {DISTANCES.find((d) => d.id === distance)?.label} block needs at least {MIN_BLOCK_WEEKS[distance]} weeks, so there’s time to build and taper safely. You can change the date later.
                      </Txt>
                      <RuleInfo id="C2" />
                    </View>
                    {tooBig && (
                      <Card color={C.warnTint} border="#FCD9A0">
                        <Txt v="h3" color="#92400E">Let’s be honest with each other</Txt>
                        <Txt v="small" color="#92400E" style={{ marginVertical: 6 }}>
                          Going from not running to a {distance === 'half' ? 'half marathon' : 'marathon'} in {weeksOut} weeks is a big jump, and a common way to get hurt. A 5K first is a great Challenge.
                        </Txt>
                        <Button title="Switch to 5K" size="md" color={C.warn} onPress={() => { setDistance('5k'); setWeeksOut((w) => Math.max(w, 6)); }} />
                      </Card>
                    )}
                  </Rise>
                )}
              </Rise>
            )}

            {step === 'plan' && simple && <GoalReveal runs={a.runsPerWeek} />}
            {step === 'plan' && !simple && (
              <FirstWeek sizing={sizing} goal={planGoal} firstWeek={a.firstWeek} onChange={(firstWeek) => set({ firstWeek })} />
            )}

            {step === 'watch' && (
              <Rise>
                <Coach text="Do you run with a watch?" />
                <View style={{ gap: S.md }}>
                  {WATCHES.map((w) => (
                    <OptionCard key={w.brand} selected={watch === w.brand} onPress={() => setWatch(w.brand)} title={w.name} icon="watch" compact />
                  ))}
                  <OptionCard selected={watch === 'none'} onPress={() => setWatch('none')} title="No watch" icon="phone-portrait" compact />
                </View>
                <Teach text="RunnX can’t connect to watches yet. It’s coming, and your answer helps us pick which one goes first. For now, record with your phone or log a run by hand." />
              </Rise>
            )}

            {step === 'reminders' && <NudgeAsk status={nudges} example={nudgeExample} simple={simple} />}
          </ScrollView>

          <View style={{ padding: S.lg, gap: S.sm, borderTopWidth: step === 'welcome' ? 0 : 2, borderTopColor: C.line }}>
            {step === 'welcome' ? (
              <>
                <Button title="Get started" color="#FFFFFF" textColor={C.brand} onPress={next} />
                {supabase && <Button title="I already have an account" variant="ghost" color="#fff" onPress={() => router.push('/account')} />}
                {!iPhoneTab && <InstallGuide onBrand />}
              </>
            ) : step === 'home' ? (
              <>
                {!addedHome && <Button title="I’ve added it" color={C.success} onPress={() => setAddedHome(true)} />}
                <Button title="Carry on here instead" variant="ghost" color={C.inkSoft} onPress={next} />
              </>
            ) : step === 'reminders' ? (
              nudges === 'needs-install' ? (
                <>
                  {!!supabase && <Button title="Create an account" color={C.xp} onPress={() => { toAccount.current = true; finish(false); }} />}
                  <Button title="Not now" variant="ghost" color={C.inkSoft} onPress={() => finish(false)} />
                </>
              ) : nudges === 'blocked' || nudges === 'unsupported' || nudges === 'offline' ? (
                <Button title="Let’s go" color={C.success} onPress={() => finish(false)} />
              ) : (
                <>
                  <Button title={asking ? 'One moment…' : nudges === 'not-connected' ? 'Yes, when it’s ready' : 'Yes, nudge me'} disabled={asking || nudges === 'checking'} color={C.xp} onPress={sayYes} />
                  <Button title="Not now" variant="ghost" color={C.inkSoft} onPress={() => { turnOffReminders(); finish(false); }} />
                </>
              )
            ) : (
              <>
                <Button title={step === 'plan' ? (simple ? "Let's go" : 'Done planning') : 'Continue'} disabled={!valid[step]} color={C.success} onPress={next} />
                {skipQuest && (
                  <View>
                    <Button title="Skip for now" variant="ghost" color={C.inkSoft} onPress={next} />
                    <Txt v="small" color={C.inkSoft} center>You’ll get a quest to do it later, for {skipQuest.xp} XP.</Txt>
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Welcome() {
  const s = useSharedValue(0);
  const r = useSharedValue(0);
  useEffect(() => {
    s.value = withSpring(1, { damping: 8, stiffness: 120 });
    r.value = withRepeat(withSequence(withTiming(-10, { duration: 1100 }), withTiming(-4, { duration: 1100 })), -1);
  }, [r, s]);
  const logo = useAnimatedStyle(() => ({ transform: [{ scale: s.value }, { rotate: `${r.value}deg` }] }));
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: S.xl }}>
      <Animated.View style={[{ width: 140, height: 140, borderRadius: 40, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderBottomWidth: 8, borderBottomColor: '#FFD2BD' }, logo]}>
        <LogoX size={84} color={C.brand} />
      </Animated.View>
      <Rise delay={250}>
        <View style={{ alignItems: 'center' }}><LogoName size={40} lineHeight={44} spacing={-0.5} /></View>
        <Txt v="h3" color="#FFE3D6" center style={{ marginTop: S.sm }}>Consistency outlives talent.</Txt>
      </Rise>
    </View>
  );
}

const NO_NUDGES: Partial<Record<ReminderStatus, { title: string; body: string }>> = {
  'needs-install': {
    title: 'Nudges live on your home screen',
    body: supabase
      ? 'iPhones only allow them from the home-screen app, and that app starts empty. Create an account and confirm your email, then sign in there. Your answers come with you.'
      : 'iPhones only allow them from the home-screen app. It starts empty, so you’d answer these questions again there.',
  },
  blocked: { title: 'No nudges, no problem', body: 'Your browser is set to block them. If you change your mind, allow notifications for RunnX, then look in Settings.' },
  unsupported: { title: 'You’re all set', body: 'This browser can’t show nudges, so RunnX will wait quietly until you open it.' },
  offline: { title: 'We’ll try that again later', body: 'RunnX couldn’t connect to check nudges. You’ll find them in Settings whenever you like.' },
};

/** The last question. Where nudges can't work, it says why instead of asking. */
function NudgeAsk({ status, example, simple }: { status: ReminderStatus; example: string; simple: boolean }) {
  const no = NO_NUDGES[status];
  return (
    <Rise style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <RunningFlame size={130} />
      <Txt v="h1" center style={{ marginTop: S.xl }}>{no?.title ?? (simple ? 'Want a friendly nudge?' : 'Want a nudge on run days?')}</Txt>
      <Txt v="body" center color={C.inkSoft} style={{ marginTop: S.sm }}>{no?.body ?? `${example} Four a week at most, and quiet when you’re injured.`}</Txt>
      {status === 'not-connected' && (
        <Txt v="small" center color={C.inkSoft} style={{ marginTop: S.md, fontFamily: F.bold }}>Nudges aren’t switched on in RunnX yet, so nothing will arrive for now. Say yes and we’ll remember it.</Txt>
      )}
      {!no && <View style={{ marginTop: S.lg }}><NudgeInfo /></View>}
    </Rise>
  );
}

/** Absolute beginners: no plan, just a weekly count. */
function GoalReveal({ runs }: { runs: number }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: S.xl }}>
      <Rise>
        <Txt v="label" color={C.brand} center>Your goal</Txt>
        <Txt v="h1" center style={{ marginTop: 4 }}>{runs} run{runs > 1 ? 's' : ''} a week</Txt>
        <Txt v="body" center color={C.inkSoft} style={{ marginTop: 6 }}>Any days. Any length. Keep it up and your streak grows.</Txt>
      </Rise>
      <View style={{ flexDirection: 'row', gap: S.md, marginTop: S.xl, flexWrap: 'wrap', justifyContent: 'center' }}>
        {Array.from({ length: runs }, (_, k) => (
          <Rise key={k} delay={200 + k * 120}>
            <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 3, borderStyle: 'dashed', borderColor: C.flame, alignItems: 'center', justifyContent: 'center', backgroundColor: C.brandTint }}>
              <Icon name="footsteps" size={26} color={C.flame} />
            </View>
          </Rise>
        ))}
      </View>
      <Rise delay={300 + runs * 120} style={{ marginTop: S.xl, width: '100%' }}>
        <Card color={C.xpTint} border="#D6D0FF">
          <Txt v="h3" color={C.xp}>As you level up</Txt>
          <Txt v="small" color={C.inkSoft}>You’ll learn to build your own weeks, then unlock new kinds of runs. Challenges are there whenever you want to step up.</Txt>
        </Card>
      </Rise>
    </View>
  );
}

function Pill2({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', borderRadius: R.md, padding: S.sm, alignItems: 'center' }}>
      <Txt v="tiny" color={C.muted}>{label.toUpperCase()}</Txt>
      <Txt v="h3">{value}</Txt>
    </View>
  );
}

/** Signing up on a weekend: planning starts on next week, and this week stays open. */
const WEEKEND = 5;

/** Everyone else builds their own first weeks, with the guardrails checking live. */
function FirstWeek({ sizing, goal, firstWeek, onChange }: { sizing: Sizing; goal: Goal; firstWeek: OnboardingAnswers['firstWeek']; onChange: (w: OnboardingAnswers['firstWeek']) => void }) {
  const today = todayISO();
  const start = mondayOf(today);
  const daysLeft = 7 - weekday(today);
  const late = weekday(today) >= WEEKEND;
  const [week, setWeek] = useState<0 | 1>(late ? 1 : 0);
  const experience = sizing.experience;
  const plan = useMemo(() => {
    let p = createBlock({ runner: sizing, goal, startDate: start });
    for (const r of firstWeek) {
      const w = r.week ?? 0;
      p = addWorkout(p, w, addDays(p.weeks[w].startDate, r.day), r.type, r.range ?? defaultRange(r.type, sizing, goal), goal, r.variant);
    }
    return p;
  }, [sizing, goal, start, firstWeek]);
  const mode = experience === 'lots' ? 'self-planner' : 'improver';
  const isRun = (w: PlannedWorkout) => (r: OnboardingAnswers['firstWeek'][number]) => (r.week ?? 0) === w.weekIndex && r.day === weekday(w.date) && r.type === w.type;
  return (
    <View>
      <Rise>
        <Txt v="label" color={C.brand}>Build your first week</Txt>
        <Txt v="h1" style={{ marginTop: 4 }}>You plan it. RunnX checks it.</Txt>
        <Txt v="body" color={C.inkSoft} style={{ marginTop: 6, marginBottom: S.lg }}>
          Tap a day to add a run. RunnX checks each choice and tells you why. You can change all of it later.
        </Txt>
        {late && <View style={{ flexDirection: 'row', backgroundColor: C.line, borderRadius: R.md, padding: 4, marginBottom: S.md }}>
          {([0, 1] as const).map((w) => {
            const count = firstWeek.filter((r) => (r.week ?? 0) === w).length;
            const from = addDays(start, w * 7);
            return (
              <Pressable key={w} style={{ flex: 1 }} onPress={() => { tap(); setWeek(w); }} accessibilityRole="tab" accessibilityState={{ selected: week === w }}>
                <View style={{ paddingVertical: S.sm, borderRadius: R.chip, alignItems: 'center', gap: 2, backgroundColor: week === w ? '#fff' : 'transparent' }}>
                  <Txt v="label" color={week === w ? C.ink : C.inkSoft}>{w === 0 ? 'This week' : 'Next week'}</Txt>
                  <Txt v="tiny" color={count ? C.brand : C.inkSoft}>{count ? `${count} run${count > 1 ? 's' : ''}` : `${prettyDate(from)} – ${prettyDate(addDays(from, 6))}`}</Txt>
                </View>
              </Pressable>
            );
          })}
        </View>}
        {late && (
          <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', backgroundColor: C.xpTint, borderRadius: R.md, padding: S.md, marginBottom: S.lg }}>
            <Icon name="calendar" size={20} color={C.xp} />
            <Txt v="small" color={C.xp} style={{ flex: 1, fontFamily: F.bold }}>
              {week === 1
                ? `${daysLeft === 1 ? 'Today is the last day of this week' : `Only ${daysLeft} days left this week`}, so we start with next week. Want to run before then? Switch to This week and plan both.`
                : `${daysLeft === 1 ? 'Just today is left' : `${daysLeft} days left`} this week. Add a run if you like, then plan next week too.`}
            </Txt>
          </View>
        )}
      </Rise>
      <WeekBuilder
        input={{ plan, goal, runner: { ...sizing, mode }, runs: [] }}
        weekIndex={week}
        today={today}
        stage={5}
        sizing={sizing}
        preferredDays={goal.habit.days}
        onAdd={(date, type, range, variant) => onChange([...firstWeek, { day: weekday(date), week, type, range, variant }])}
        onFix={(f, fix) => {
          const w = plan.workouts.find((x) => x.id === f.workoutId);
          if (!w) return;
          const same = isRun(w);
          if (fix === 'remove') onChange(firstWeek.filter((r) => !same(r)));
          if (fix === 'easy') onChange(firstWeek.map((r) => (same(r) ? { day: r.day, week: r.week, type: 'easy' } : r)));
          if (fix === 'shorten' && f.maxMinutes) onChange(firstWeek.map((r) => (same(r) ? { ...r, range: capRange(w.range, f.maxMinutes!, minPerKm(sizing)), variant: undefined } : r)));
        }}
        onRemove={(w) => onChange(firstWeek.filter((r) => !isRun(w)(r)))}
      />
    </View>
  );
}
