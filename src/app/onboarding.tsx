/**
 * Onboarding: short, friendly questions, Duolingo-style, that set the
 * runner's mode and build their first plan. Spec: "Onboarding flow".
 */
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DAY_LONG, DAY_SHORT, addDays, mondayOf, todayISO, weekday } from '@/domain/dates';
import { placeRunner } from '@/domain/abilityEngine';
import { addWorkout, createBlock, defaultRange, type Sizing } from '@/domain/planEngine';
import { capRange, MIN_BLOCK_WEEKS } from '@/domain/guardrails';
import { WeekBuilder } from '@/ui/weekBuilder';
import { WATCHES } from '@/domain/syncEngine';
import type { Goal, RaceDistance, RunnerMode, WatchBrand } from '@/domain/types';
import { supabase } from '@/lib/supabase';
import { useStore, type OnboardingAnswers } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { PopBadge } from '@/ui/graphics';
import { InstallGuide } from '@/ui/installGuide';
import { Button, Card, Chip, Icon, OptionCard, ProgressBar, Rise, Txt } from '@/ui/kit';
import { RuleInfo } from '@/ui/ruleInfo';
import { C, F, R, S } from '@/ui/theme';

type StepId = 'welcome' | 'name' | 'why' | 'where' | 'detail' | 'level' | 'injury' | 'days' | 'race' | 'plan' | 'watch' | 'reminders';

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

const TIMES: { id: Goal['habit']['time']; label: string; at: string }[] = [
  { id: 'morning', label: 'Morning', at: '7am' },
  { id: 'lunch', label: 'Lunch', at: '12pm' },
  { id: 'evening', label: 'After work', at: '6pm' },
];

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
        <Txt v="h1" color="#fff" style={{ fontFamily: F.black }}>X</Txt>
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
  useEffect(() => {
    if (state.onboarded) router.replace('/today');
  }, [state.onboarded]);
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
  const sizing = useMemo<Sizing>(() => ({ experience: exp ?? 'some', weeklyKm: weeklyKm ?? undefined, runsPerWeekNow: runsNow ?? undefined }), [exp, weeklyKm, runsNow]);
  // Absolute beginners don't build a plan: they pick a weekly run count instead, and skip races for now.
  const simple = exp === 'none';
  const steps: StepId[] = simple
    ? ['welcome', 'name', 'why', 'where', 'detail', 'level', 'injury', 'days', 'plan', 'watch', 'reminders']
    : ['welcome', 'name', 'why', 'where', 'detail', 'level', 'injury', 'days', 'race', 'plan', 'watch', 'reminders'];
  const step = steps[i];
  const set = (patch: Partial<OnboardingAnswers>) => setA((p) => ({ ...p, ...patch }));

  const race = useMemo<Goal['race']>(() => {
    if (!raceKind || raceKind === 'none') return undefined;
    return { kind: raceKind, distance, date: addDays(mondayOf(todayISO()), weeksOut * 7 - 1) };
  }, [raceKind, distance, weeksOut]);

  const tooBig = exp === 'none' && race && (distance === 'marathon' || (distance === 'half' && weeksOut < 16));

  const valid: Record<StepId, boolean> = {
    welcome: true,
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

  const finish = (reminders: boolean) => {
    dispatch({
      type: 'onboard',
      answers: {
        ...a,
        runsPerWeek: simple ? a.runsPerWeek : Math.max(a.days.length, a.firstWeek.length),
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
    router.replace('/today');
  };

  const firstDay = [...a.days].sort((x, y) => x - y)[0] ?? 1;
  const timeLabel = TIMES.find((t) => t.id === a.time)?.at ?? '6pm';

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
                    <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: MODE_INFO[placement.mode].color, alignItems: 'center', justifyContent: 'center' }}>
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
                <Teach text="Your level is set from these answers, so RunnX can coach you the right way. From here, your heart rate, pace and cadence keep it up to date as you improve." />
              </Rise>
            )}

            {step === 'injury' && (
              <Rise>
                <Coach text="Any injury or health concern right now?" />
                <View style={{ gap: S.md }}>
                  <OptionCard selected={injury === false} onPress={() => setInjury(false)} title="No, all good" icon="happy" color={C.success} />
                  <OptionCard selected={injury === true} onPress={() => setInjury(true)} title="Yes, something's niggling" icon="bandage" color={C.warn} />
                </View>
                {injury && <Teach text="We'll start gentler. You can pause your streak any time without losing it." />}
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
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, justifyContent: 'space-between' }}>
                  {DAY_SHORT.map((d, idx) => (
                    <Chip key={d} label={d.slice(0, 2)} selected={a.days.includes(idx)} onPress={() => set({ days: a.days.includes(idx) ? a.days.filter((x) => x !== idx) : [...a.days, idx].slice(-6) })} />
                  ))}
                </View>
                <Txt v="label" color={C.muted} style={{ marginTop: S.xl, marginBottom: S.sm }}>Usually</Txt>
                <View style={{ flexDirection: 'row', gap: S.sm }}>
                  {TIMES.map((t) => (
                    <View key={t.id} style={{ flex: 1 }}>
                      <OptionCard selected={a.time === t.id} onPress={() => set({ time: t.id })} title={t.label} subtitle={t.at} compact />
                    </View>
                  ))}
                </View>
                <Teach text="These days aren't a lifetime commitment. Pick what works right now; you can move any run, any week, whenever life changes." />
                {a.days.length > 0 && (
                  <Teach text={a.days.length >= 5 ? 'Most of these will be easy. Easy days are where most of your fitness is built.' : `${a.days.length} run${a.days.length > 1 ? 's' : ''} a week. Easy days are where most of your fitness is built.`} />
                )}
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
              <FirstWeek sizing={sizing} goal={{ why: why ?? 'habit', habit: { runsPerWeek: a.days.length, days: a.days, time: a.time }, race }} days={a.days} firstWeek={a.firstWeek} onChange={(firstWeek) => set({ firstWeek })} />
            )}

            {step === 'watch' && (
              <Rise>
                <Coach text="Got a watch? I'll send your runs to it, two weeks at a time." />
                <View style={{ gap: S.md }}>
                  {WATCHES.map((w) => (
                    <View key={w.brand} style={{ opacity: w.status === 'ready' ? 1 : 0.55 }}>
                      <OptionCard
                        selected={watch === w.brand}
                        onPress={() => w.status === 'ready' && setWatch(w.brand)}
                        title={w.name}
                        subtitle={w.note}
                        icon="watch"
                        color={w.status === 'ready' ? C.ink : C.muted}
                        compact
                      />
                    </View>
                  ))}
                  <OptionCard selected={watch === 'none'} onPress={() => setWatch('none')} title="No watch" subtitle="Record runs with your phone instead" icon="phone-portrait" compact color={C.brand} />
                </View>
              </Rise>
            )}

            {step === 'reminders' && (
              <Rise style={{ flex: 1, justifyContent: 'center' }}>
                <View style={{ alignItems: 'center', marginBottom: S.xl }}>
                  <PopBadge icon="notifications" color={C.xp} size={110} />
                </View>
                <Txt v="h1" center>{simple ? 'Want a friendly nudge?' : `Remind you ${DAY_LONG[firstDay]} at ${timeLabel}?`}</Txt>
                <Txt v="body" center color={C.inkSoft} style={{ marginTop: S.sm }}>
                  {simple ? "Only when you haven't run for a few days." : 'One nudge on run days. Never on rest days.'}
                </Txt>
              </Rise>
            )}
          </ScrollView>

          <View style={{ padding: S.lg, gap: S.sm, borderTopWidth: step === 'welcome' ? 0 : 2, borderTopColor: C.line }}>
            {step === 'welcome' ? (
              <>
                <Button title="Get started" color="#FFFFFF" textColor={C.brand} onPress={next} />
                {supabase && <Button title="I already have an account" variant="ghost" color="#fff" onPress={() => router.push('/account')} />}
                <InstallGuide onBrand />
              </>
            ) : step === 'reminders' ? (
              <>
                <Button title="Yes, remind me" color={C.xp} onPress={() => finish(true)} />
                <Button title="Not now" variant="ghost" color={C.muted} onPress={() => finish(false)} />
              </>
            ) : (
              <Button title={step === 'plan' ? (simple ? "Let's go" : 'Done for this week') : 'Continue'} disabled={!valid[step]} color={C.success} onPress={next} />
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
        <Txt v="display" color={C.brand} style={{ fontSize: 84, lineHeight: 96 }}>X</Txt>
      </Animated.View>
      <Rise delay={250}>
        <Txt v="display" color="#fff" center>RunnX</Txt>
        <Txt v="h3" color="#FFE3D6" center style={{ marginTop: S.sm }}>Consistency outlives talent.</Txt>
      </Rise>
    </View>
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

/** Everyone else builds their own first week, with the guardrails checking live. */
function FirstWeek({ sizing, goal, days, firstWeek, onChange }: { sizing: Sizing; goal: Goal; days: number[]; firstWeek: OnboardingAnswers['firstWeek']; onChange: (w: OnboardingAnswers['firstWeek']) => void }) {
  const start = mondayOf(todayISO());
  const experience = sizing.experience;
  const plan = useMemo(() => {
    let p = createBlock({ runner: sizing, goal, startDate: start });
    for (const r of firstWeek) p = addWorkout(p, 0, addDays(start, r.day), r.type, r.range ?? defaultRange(r.type, sizing, goal), goal, r.variant);
    return p;
  }, [sizing, goal, start, firstWeek]);
  const mode = experience === 'lots' ? 'self-planner' : 'improver';
  return (
    <View>
      <Rise>
        <Txt v="label" color={C.brand}>Build your first week</Txt>
        <Txt v="h1" style={{ marginTop: 4 }}>You plan it. RunnX checks it.</Txt>
        <Txt v="body" color={C.inkSoft} style={{ marginTop: 6, marginBottom: S.lg }}>
          Tap a day to add a run. RunnX checks each choice and tells you why. You can change all of it later.
        </Txt>
      </Rise>
      <WeekBuilder
        input={{ plan, goal, runner: { experience, mode }, runs: [] }}
        weekIndex={0}
        today="0000-00-00"
        stage={5}
        sizing={sizing}
        preferredDays={days}
        onAdd={(date, type, range, variant) => onChange([...firstWeek, { day: weekday(date), type, range, variant }])}
        onFix={(f, fix) => {
          const w = plan.workouts.find((x) => x.id === f.workoutId);
          if (!w) return;
          const same = (r: OnboardingAnswers['firstWeek'][number]) => r.day === weekday(w.date) && r.type === w.type;
          if (fix === 'remove') onChange(firstWeek.filter((r) => !same(r)));
          if (fix === 'easy') onChange(firstWeek.map((r) => (same(r) ? { day: r.day, type: 'easy' } : r)));
          if (fix === 'shorten' && f.maxMinutes) onChange(firstWeek.map((r) => (same(r) ? { ...r, range: capRange(w.range, f.maxMinutes!) } : r)));
        }}
        onRemove={(w) => onChange(firstWeek.filter((r) => !(r.day === weekday(w.date) && r.type === w.type)))}
      />
    </View>
  );
}
