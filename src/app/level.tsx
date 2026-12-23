/**
 * Level: where the runner is, what the next level takes, this week's XP, and
 * for beginners the path of training, the fast track, and a way to open any step early.
 */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { UNLOCK_PATH } from '@/domain/catalog';
import { streakMultiplier } from '@/domain/habitEngine';
import { useDerived, useStore } from '@/state/store';
import { PageHeader, Screen, Sheet } from '@/ui/chrome';
import { COMPASS, CompassInfo, FastTrackCard, StageGate, waitText } from '@/ui/compass';
import { PopBadge, Ring } from '@/ui/graphics';
import { Card, Icon, Pill, ProgressBar, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';

export default function Level() {
  const { state } = useStore();
  const d = useDerived();
  const { level, into, span } = d.level;
  // The bonus comes from the weeks kept before this one, and lifts the cap with it.
  const bonus = streakMultiplier(d.streak - (d.current?.status === 'kept' ? 1 : 0));
  const cap = d.current ? Math.round(d.current.xpCap * bonus) : 0;

  return (
    <Screen>
      <PageHeader title="Your level" />
      <Rise>
        <Card color={C.xpTint} border="#D6D0FF" style={{ alignItems: 'center', paddingVertical: S.xl }}>
          <Ring size={168} stroke={16} value={into / span} color={C.xp} track="#D6D0FF">
            <Txt v="label" color={C.xp}>Level</Txt>
            <Txt v="display" color={C.xp} style={{ fontSize: 60, lineHeight: 64 }}>{level}</Txt>
          </Ring>
          <Txt v="h2" center style={{ marginTop: S.lg }}>{span - into} XP to level {level + 1}</Txt>
          <Txt v="small" color={C.inkSoft} center>{state.runner.xp} XP so far</Txt>
        </Card>
      </Rise>

      {d.current && (
        <Rise delay={80} style={{ marginTop: S.md }}>
          <Card style={{ gap: S.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Txt v="h3">This week</Txt>
              <Txt v="h3" color={C.xp}>{d.current.xp} of {cap} XP</Txt>
            </View>
            <ProgressBar value={d.current.xp / Math.max(1, cap)} color={C.xp} />
            <Txt v="small" color={C.inkSoft}>This week’s runs fill the bar. Running extra adds nothing, so rest easy. Quests are on top.</Txt>
            {bonus > 1 && <Pill icon="flame" text={`×${bonus.toFixed(1)} streak bonus`} color={C.flameDeep} tint={C.brandTint} />}
          </Card>
        </Rise>
      )}

      {d.beginnerPath ? (
        <>
          <SectionTitle right={<CompassInfo />}>Your path</SectionTitle>
          <Txt v="small" color={C.inkSoft}>Each week you keep, CompassX suggests a new kind of run. Nothing is locked: tap any step to see why it can wait, or open it now.</Txt>
          <UnlockPath stage={d.stage} recommended={d.compass.recommended} kept={d.keptTotal} />
          {d.compass.track && <FastTrackCard track={d.compass.track} />}
        </>
      ) : (
        <Rise delay={140} style={{ marginTop: S.md }}>
          <Card color={C.successTint} border="#BBF0CF" style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
            <Icon name="lock-open" size={26} color={C.successDark} />
            <Txt v="small" color={C.successDark} style={{ flex: 1, fontFamily: F.bold }}>Every workout is open to you. Your level is pure bragging rights.</Txt>
          </Card>
        </Rise>
      )}
    </Screen>
  );
}

/** Duolingo-style winding path of training. Tapping a step that isn't open yet says why it can wait. */
function UnlockPath({ stage, recommended, kept }: { stage: number; recommended: number; kept: number }) {
  const [asked, setAsked] = useState<number | null>(null);
  const offsets = [0, 50, 80, 50, 0, -50];
  return (
    <View style={{ alignItems: 'center', paddingVertical: S.md }}>
      {UNLOCK_PATH.map((s, i) => {
        const open = s.stage <= stage;
        const next = s.stage === stage + 1;
        const status = s.stage > recommended ? (open ? 'Opened by you' : waitText(s.stage)) : s.stage === recommended ? 'You are here' : 'Open';
        return (
          <Rise key={s.stage} delay={i * 90} style={{ alignItems: 'center', marginBottom: S.lg }}>
            <Pressable disabled={open} accessibilityRole="button" accessibilityLabel={`${s.title}. ${status}`} onPress={() => { tap(); setAsked(s.stage); }} style={{ alignItems: 'center', width: 190, transform: [{ translateX: offsets[i] }] }}>
              <PathNode icon={s.icon} open={open} pulse={next} />
              <Txt v="h3" center style={{ marginTop: 6, fontSize: 15 }} color={open || next ? C.ink : C.inkSoft}>{s.title}</Txt>
              <Txt v="tiny" center color={open ? C.muted : C.inkSoft}>{status}</Txt>
              {next && s.keptWeeks > 0 && (
                <View style={{ marginTop: 6, width: 160, gap: 4 }}>
                  <ProgressBar value={kept / s.keptWeeks} color={C.success} height={8} />
                  <Txt v="tiny" center color={C.successDark}>{Math.min(kept, s.keptWeeks)} of {s.keptWeeks} weeks kept</Txt>
                </View>
              )}
              {!open && <Txt v="tiny" center color={COMPASS.color} style={{ marginTop: 4, fontSize: 12, fontFamily: F.heavy }}>Why wait?</Txt>}
            </Pressable>
          </Rise>
        );
      })}
      <Sheet visible={asked !== null} onClose={() => setAsked(null)}>
        {asked !== null && (
          <StageGate stage={asked}>
            <View style={{ alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
              <PopBadge icon="checkmark" color={C.success} size={72} />
              <Txt v="h2" center>{UNLOCK_PATH[asked].title}: open</Txt>
              <Txt v="body" center color={C.inkSoft}>{asked === 1 ? 'You can now build your own week from Plan.' : 'It’s in your workouts now. Start with the gentlest version and see how your legs feel the next day.'}</Txt>
            </View>
          </StageGate>
        )}
      </Sheet>
    </View>
  );
}

function PathNode({ icon, open, pulse }: { icon: string; open: boolean; pulse: boolean }) {
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = pulse ? withRepeat(withSequence(withTiming(1.08, { duration: 700 }), withTiming(1, { duration: 700 })), -1) : withTiming(1);
  }, [pulse, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const color = open ? C.success : pulse ? '#BBF0CF' : C.line;
  return (
    <Animated.View style={[{ width: 72, height: 66, borderRadius: R.pill, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 7, borderBottomColor: shade(color, 0.2) }, anim]}>
      <Icon name={icon} size={30} color={open ? '#fff' : pulse ? C.successDark : C.muted} />
    </Animated.View>
  );
}
