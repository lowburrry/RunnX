/**
 * Workout catalog. Beginners see locked types with the level that unlocks
 * them; everyone else sees everything. "Make your own" is a stub for v1.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CATALOG, UNLOCK_PATH, buildSteps, rangeFor } from '@/domain/catalog';
import type { WorkoutType } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { TypeBadge, WorkoutChart } from '@/ui/graphics';
import { Card, Icon, Pill, Rise, Txt } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const ORDER: WorkoutType[] = ['easy', 'long', 'runwalk', 'strides', 'hills', 'tempo', 'threshold', 'intervals', 'vo2max', 'timetrial'];

export default function Catalog() {
  const { create } = useLocalSearchParams<{ create?: string }>();
  const { state } = useStore();
  const d = useDerived();
  const beginner = state.runner.mode === 'beginner';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, paddingBottom: 80 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <CloseButton icon="arrow-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan'))} />
          <Txt v="h1">{create ? 'Make your own' : 'Workout catalog'}</Txt>
        </View>
        {create && (
          <Card color={C.xpTint} border="#D6D0FF" style={{ marginTop: S.lg }}>
            <Txt v="h3">Workout builder</Txt>
            <Txt v="small" color={C.inkSoft}>Coming next: stack warm-up, repeats and cool-down blocks, set ranges, and save it to your catalog. Pick a template below to start from.</Txt>
          </Card>
        )}
        <View style={{ gap: S.md, marginTop: S.lg }}>
          {ORDER.map((t, i) => {
            const m = CATALOG[t];
            const locked = beginner && m.unlockStage > d.stage;
            const unlock = UNLOCK_PATH[m.unlockStage];
            const range = rangeFor(t, { min: 5, max: 7, unit: 'km' });
            return (
              <Rise key={t} delay={i * 50}>
                <Card style={{ opacity: locked ? 0.6 : 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                    {locked ? (
                      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
                        <Icon name="lock-closed" size={22} color={C.muted} />
                      </View>
                    ) : (
                      <TypeBadge type={t} />
                    )}
                    <View style={{ flex: 1 }}>
                      <Txt v="h3">{m.label}</Txt>
                      <Txt v="small" color={C.inkSoft}>{m.purpose}</Txt>
                    </View>
                    <Pill text={`${m.baseXp} XP`} color={C.xp} tint={C.xpTint} />
                  </View>
                  {!locked && (
                    <View style={{ marginTop: S.md }}>
                      <WorkoutChart workout={{ id: t, weekIndex: 0, date: '', type: t, title: m.label, purpose: m.purpose, range, steps: buildSteps(t, range), syncStatus: 'local' }} height={34} />
                    </View>
                  )}
                  {locked && <Txt v="tiny" color={C.muted} style={{ marginTop: S.sm }}>UNLOCKS AT LEVEL {unlock.level} · {unlock.keptWeeks} KEPT WEEKS</Txt>}
                </Card>
              </Rise>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
