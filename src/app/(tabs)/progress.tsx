/**
 * Progress: streak and protectors, level and XP, the beginner unlock path,
 * planned versus actual, and personal bests.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { UNLOCK_PATH } from '@/domain/catalog';
import { MAX_PROTECTORS, PROTECTOR_EVERY, streakMultiplier } from '@/domain/habitEngine';
import type { WeekStatus } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { Flame, Ring, Shield, Stat } from '@/ui/graphics';
import { Card, Icon, Pill, ProgressBar, Rise, SectionTitle, Txt } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';

const STATUS_STYLE: Record<WeekStatus, { bg: string; icon?: string; fg: string }> = {
  kept: { bg: C.flame, icon: 'flame', fg: '#fff' },
  protected: { bg: C.shield, icon: 'shield-checkmark', fg: '#fff' },
  missed: { bg: C.line, icon: 'close', fg: C.muted },
  'in-progress': { bg: C.brandTint, icon: 'ellipsis-horizontal', fg: C.brand },
  paused: { bg: C.shieldTint, icon: 'pause', fg: C.shield },
  upcoming: { bg: C.bg, fg: C.lineDark },
};

export default function Progress() {
  const { state } = useStore();
  const d = useDerived();
  const lvl = d.level;
  const mult = streakMultiplier(d.streak);
  const toNextProtector = PROTECTOR_EVERY - (d.keptTotal % PROTECTOR_EVERY);
  const past = d.results.filter((r) => r.status !== 'upcoming');
  const longest = state.runs.reduce((m, r) => Math.max(m, r.distanceKm), 0);
  const fastest = state.runs.filter((r) => r.distanceKm >= 1).reduce((m, r) => Math.min(m, r.avgPaceSecPerKm), Infinity);

  return (
    <Screen>
      <StatusBar />
      <Txt v="h1">Progress</Txt>

      <Rise delay={60} style={{ marginTop: S.lg }}>
        <Card color={C.brandTint} border="#FFD2BD" style={{ alignItems: 'center', paddingVertical: S.xl }}>
          <Flame size={96} lit={d.streak > 0} />
          <Txt v="display" color={C.flameDeep} style={{ marginTop: S.sm }}>{d.streak}</Txt>
          <Txt v="h3" color={shade(C.flameDeep, 0.1)}>week streak</Txt>
          <Txt v="small" color={C.inkSoft} center style={{ marginTop: S.sm, maxWidth: 280 }}>
            Weeks, not days. Rest days and planned easy weeks never break it.
          </Txt>
        </Card>
      </Rise>

      <Rise delay={120} style={{ marginTop: S.md }}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {Array.from({ length: MAX_PROTECTORS }, (_, i) => (
              <Shield key={i} size={40} filled={i < d.protectors} />
            ))}
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="h3">Streak protectors</Txt>
            <Txt v="small" color={C.inkSoft}>
              {d.protectors >= MAX_PROTECTORS ? 'Fully stocked. A short week is covered.' : `Next one in ${toNextProtector} kept week${toNextProtector > 1 ? 's' : ''}. Earned, never bought.`}
            </Txt>
          </View>
        </Card>
      </Rise>

      <SectionTitle>Every week</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {d.results.map((r, i) => {
            const st = STATUS_STYLE[r.status];
            return (
              <Rise key={r.week.index} delay={i * 35}>
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: st.bg, alignItems: 'center', justifyContent: 'center', borderBottomWidth: r.status === 'kept' || r.status === 'protected' ? 3 : 0, borderBottomColor: shade(st.bg, 0.2) }}>
                  {st.icon ? <Icon name={st.icon} size={18} color={st.fg} /> : <Txt v="tiny" color={st.fg}>{r.week.index + 1}</Txt>}
                </View>
              </Rise>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, marginTop: S.md }}>
          {(['kept', 'protected', 'missed', 'in-progress'] as WeekStatus[]).map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: STATUS_STYLE[s].bg === C.brandTint ? C.brand : STATUS_STYLE[s].bg }} />
              <Txt v="tiny" color={C.muted}>{s.replace('-', ' ')}</Txt>
            </View>
          ))}
        </View>
      </Card>

      <SectionTitle right={<Pill icon="trending-up" text={`×${mult.toFixed(1)} streak bonus`} color={C.xp} tint={C.xpTint} />}>Level</SectionTitle>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <Ring size={110} stroke={12} value={lvl.into / lvl.span} color={C.xp} track={C.xpTint}>
          <Txt v="tiny" color={C.muted}>LEVEL</Txt>
          <Txt v="h1" color={C.xp} style={{ fontFamily: F.black }}>{lvl.level}</Txt>
        </Ring>
        <View style={{ flex: 1, gap: 6 }}>
          <Txt v="h3">{lvl.span - lvl.into} XP to level {lvl.level + 1}</Txt>
          <Txt v="small" color={C.inkSoft}>{state.runner.xp} XP total</Txt>
          {d.current && (
            <>
              <Txt v="tiny" color={C.muted} style={{ marginTop: 4 }}>THIS WEEK · {d.current.xp} OF {d.current.xpCap} XP</Txt>
              <ProgressBar value={d.current.xp / Math.max(1, d.current.xpCap)} color={C.xp} height={10} />
              <Txt v="tiny" color={C.muted}>Capped at your planned week. Running extra earns nothing more.</Txt>
            </>
          )}
        </View>
      </Card>

      {state.runner.mode === 'beginner' ? (
        <>
          <SectionTitle>Your path</SectionTitle>
          <UnlockPath stage={d.stage} level={lvl.level} kept={d.keptTotal} />
        </>
      ) : (
        <Card color={C.successTint} border="#BBF0CF" style={{ marginTop: S.lg, flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
          <Icon name="lock-open" size={26} color={C.successDark} />
          <Txt v="small" color={C.successDark} style={{ flex: 1, fontFamily: F.bold }}>Every workout type is unlocked for you. Your level is pure bragging rights.</Txt>
        </Card>
      )}

      <SectionTitle>Planned vs done</SectionTitle>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 10 }}>
          {past.map((r) => {
            const max = Math.max(...past.map((x) => Math.max(x.planned, x.done)), 1);
            return (
              <View key={r.week.index} style={{ flex: 1, alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 100 }}>
                  <View style={{ width: 10, height: (r.planned / max) * 100, borderRadius: 4, backgroundColor: C.line }} />
                  <View style={{ width: 10, height: (r.done / max) * 100, borderRadius: 4, backgroundColor: r.done >= r.week.targetRuns ? C.flame : C.brand + '88' }} />
                </View>
                <Txt v="tiny" color={C.muted} style={{ marginTop: 4 }}>W{r.week.index + 1}</Txt>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: S.lg, marginTop: S.sm }}>
          <Legend color={C.line} text="Planned runs" />
          <Legend color={C.flame} text="Runs done" />
        </View>
      </Card>

      <SectionTitle>Personal bests</SectionTitle>
      <Card style={{ flexDirection: 'row' }}>
        <Stat value={`${longest || '–'}`} label="LONGEST KM" color="#3B82F6" />
        <Stat value={Number.isFinite(fastest) ? `${Math.floor(fastest / 60)}:${String(fastest % 60).padStart(2, '0')}` : '–'} label="BEST PACE /KM" color={C.success} />
        <Stat value={`${state.runs.length}`} label="RUNS" color={C.flame} />
      </Card>
    </Screen>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
      <Txt v="tiny" color={C.muted}>{text}</Txt>
    </View>
  );
}

/** Duolingo-style winding path of training unlocks. */
function UnlockPath({ stage, level, kept }: { stage: number; level: number; kept: number }) {
  const offsets = [0, 60, 90, 60, 0, -60];
  return (
    <View style={{ alignItems: 'center', paddingVertical: S.md }}>
      {UNLOCK_PATH.map((s, i) => {
        const unlocked = s.stage <= stage;
        const next = s.stage === stage + 1;
        return (
          <Rise key={s.stage} delay={i * 90} style={{ alignItems: 'center', transform: [{ translateX: offsets[i] }], marginBottom: S.lg }}>
            <PathNode icon={unlocked ? s.icon : 'lock-closed'} unlocked={unlocked} pulse={next} />
            <Txt v="h3" center style={{ marginTop: 6, fontSize: 15 }} color={unlocked ? C.ink : C.muted}>{s.title}</Txt>
            <Txt v="tiny" center color={C.muted}>
              {unlocked ? (s.stage === stage ? 'Where you are' : 'Unlocked') : `Level ${s.level} · ${s.keptWeeks} kept weeks`}
            </Txt>
            {next && (
              <View style={{ marginTop: 6, width: 160, gap: 4 }}>
                <ProgressBar value={Math.min(1, level / s.level) * 0.5 + Math.min(1, kept / s.keptWeeks) * 0.5} color={C.success} height={8} />
                <Txt v="tiny" center color={C.successDark}>{s.line}</Txt>
              </View>
            )}
          </Rise>
        );
      })}
      <Txt v="small" color={C.muted} center style={{ maxWidth: 300 }}>Moving faster than expected? You can take a test run to unlock early.</Txt>
    </View>
  );
}

function PathNode({ icon, unlocked, pulse }: { icon: string; unlocked: boolean; pulse: boolean }) {
  const s = useSharedValue(1);
  useEffect(() => {
    if (pulse) s.value = withRepeat(withSequence(withTiming(1.08, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
  }, [pulse, s]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const color = unlocked ? C.success : pulse ? '#BBF0CF' : C.line;
  return (
    <Animated.View style={[{ width: 72, height: 66, borderRadius: R.pill, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 7, borderBottomColor: shade(color, 0.2) }, anim]}>
      <Icon name={icon} size={30} color={unlocked ? '#fff' : pulse ? C.successDark : C.muted} />
    </Animated.View>
  );
}
