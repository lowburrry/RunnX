/**
 * Post-run celebration, Duolingo lesson-end style: XP, the week's streak,
 * level-up, then the effort rating that teaches the plan how hard it was.
 */
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useStore } from '@/state/store';
import { Confetti, Flame, PopBadge } from '@/ui/graphics';
import { Button, Card, CountUp, Icon, ProgressBar, Rise, Txt, tap } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';

type Stage = 'xp' | 'week' | 'level' | 'effort';

const EFFORT = [
  { v: 1, icon: 'happy', label: 'Very easy', color: C.success },
  { v: 2, icon: 'happy-outline', label: 'Easy', color: '#84CC16' },
  { v: 3, icon: 'remove-circle-outline', label: 'Steady', color: C.warn },
  { v: 4, icon: 'sad-outline', label: 'Hard', color: '#F97316' },
  { v: 5, icon: 'skull-outline', label: 'All out', color: C.danger },
];

export default function Complete() {
  const { state, dispatch } = useStore();
  const res = state.lastResult;
  const stages: Stage[] = ['xp', 'week', ...(res && res.levelAfter > res.levelBefore ? (['level'] as Stage[]) : []), 'effort'];
  const [i, setI] = useState(0);
  const [effort, setEffort] = useState<number | null>(null);
  const stage = stages[i];

  useEffect(() => {
    tap('success');
  }, [i]);

  if (!res) return <Redirect href="/today" />;

  const next = () => {
    if (stage === 'effort') {
      if (effort) dispatch({ type: 'rateEffort', runId: res.runId, effort });
      router.replace('/today');
      return;
    }
    setI(i + 1);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.xl }}>
        <View key={stage} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {stage === 'xp' && (
            <>
              <PopBadge icon="checkmark" color={C.success} size={120} />
              <Rise delay={250}>
                <Txt v="display" center style={{ marginTop: S.xl }} color={C.successDark}>Run complete!</Txt>
                <Txt v="body" center color={C.inkSoft} style={{ marginTop: 4 }}>You showed up. That's the whole game.</Txt>
              </Rise>
              <View style={{ flexDirection: 'row', gap: S.md, marginTop: S.xxl }}>
                <Tile delay={450} color={C.xp} label="TOTAL XP">
                  <CountUp to={res.xp.total} prefix="+" style={{ fontFamily: F.black, fontSize: 30, color: C.xp }} />
                </Tile>
                <Tile delay={600} color={C.success} label="IN RANGE">
                  <Txt v="h1" color={C.success}>{res.xp.rangeBonus ? `+${res.xp.rangeBonus}` : '–'}</Txt>
                </Tile>
                <Tile delay={750} color={C.flame} label="STREAK BONUS">
                  <Txt v="h1" color={C.flame}>×{res.xp.multiplier.toFixed(1)}</Txt>
                </Tile>
              </View>
              {res.xp.capped && (
                <Rise delay={900} style={{ marginTop: S.lg }}>
                  <Card color={C.shieldTint} border="#B8E6FC" style={{ flexDirection: 'row', gap: S.sm }}>
                    <Icon name="information-circle" size={20} color={C.shield} />
                    <Txt v="small" color="#0369A1" style={{ flex: 1, fontFamily: F.bold }}>You're above your plan this week, so recovery counts too. Extra running doesn't earn more XP.</Txt>
                  </Card>
                </Rise>
              )}
              <Confetti />
            </>
          )}

          {stage === 'week' && <WeekStage done={res.weekDone} target={res.weekTarget} kept={res.weekJustKept} streak={res.streak} />}

          {stage === 'level' && (
            <>
              <PopBadge icon="star" color={C.xp} size={130} />
              <Rise delay={250}>
                <Txt v="label" center color={C.xp} style={{ marginTop: S.xl }}>Level up</Txt>
                <Txt v="display" center>Level {res.levelAfter}</Txt>
                <Txt v="body" center color={C.inkSoft}>Earned by consistency, not distance.</Txt>
              </Rise>
              <Confetti count={60} />
            </>
          )}

          {stage === 'effort' && (
            <Rise style={{ width: '100%' }}>
              <Txt v="h1" center>How did that feel?</Txt>
              <Txt v="body" center color={C.inkSoft} style={{ marginTop: 4, marginBottom: S.xl }}>Your answer helps tune the next weeks.</Txt>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {EFFORT.map((e) => (
                  <EffortFace key={e.v} {...e} selected={effort === e.v} onPress={() => setEffort(e.v)} />
                ))}
              </View>
            </Rise>
          )}
        </View>

        <Button title={stage === 'effort' ? (effort ? 'Done' : 'Skip') : 'Continue'} color={stage === 'effort' && !effort ? C.muted : C.success} onPress={next} />
      </View>
    </SafeAreaView>
  );
}

function Tile({ children, label, color, delay }: { children: React.ReactNode; label: string; color: string; delay: number }) {
  return (
    <Rise delay={delay} style={{ flex: 1 }}>
      <View style={{ borderRadius: R.lg, borderWidth: 2, borderColor: color, overflow: 'hidden' }}>
        <View style={{ backgroundColor: color, paddingVertical: 4 }}>
          <Txt v="tiny" color="#fff" center>{label}</Txt>
        </View>
        <View style={{ alignItems: 'center', paddingVertical: S.md }}>{children}</View>
      </View>
    </Rise>
  );
}

function WeekStage({ done, target, kept, streak }: { done: number; target: number; kept: boolean; streak: number }) {
  const grow = useSharedValue(0.3);
  useEffect(() => {
    grow.value = withDelay(200, withSequence(withSpring(1.25, { damping: 6 }), withTiming(1, { duration: 300 })));
  }, [grow]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: grow.value }] }));
  return (
    <>
      <Animated.View style={anim}>
        <Flame size={150} />
      </Animated.View>
      <Rise delay={300}>
        {kept ? (
          <>
            <Txt v="display" center color={C.flameDeep} style={{ marginTop: S.lg }}>{streak} week streak!</Txt>
            <Txt v="body" center color={C.inkSoft}>Week kept. Anything else this week is a bonus.</Txt>
          </>
        ) : (
          <>
            <Txt v="display" center color={C.flameDeep} style={{ marginTop: S.lg }}>{done} of {target}</Txt>
            <Txt v="body" center color={C.inkSoft}>
              {target - done} more run{target - done > 1 ? 's' : ''} this week keeps your streak alive.
            </Txt>
          </>
        )}
      </Rise>
      <Rise delay={500} style={{ width: '100%', marginTop: S.xl }}>
        <ProgressBar value={done / target} color={C.flame} height={20} />
      </Rise>
      {kept && <Confetti />}
    </>
  );
}

function EffortFace({ icon, label, color, selected, onPress }: { icon: string; label: string; color: string; selected: boolean; onPress: () => void }) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      onPress={() => {
        tap();
        s.value = withSequence(withTiming(0.85, { duration: 80 }), withSpring(1.1, { damping: 6 }));
        onPress();
      }}
      style={{ alignItems: 'center', gap: 6 }}>
      <Animated.View style={[{ width: 58, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderBottomWidth: 4, borderColor: selected ? color : C.line, borderBottomColor: selected ? shade(color, 0.2) : C.lineDark, backgroundColor: selected ? color + '1A' : '#fff' }, anim]}>
        <Icon name={icon} size={30} color={selected ? color : C.muted} />
      </Animated.View>
      <Txt v="tiny" color={selected ? color : C.muted}>{label}</Txt>
    </Pressable>
  );
}
