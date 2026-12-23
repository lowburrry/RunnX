/**
 * Schedule: the runner's run days and a time slot for each, editable any time
 * after onboarding.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { timeFor } from '@/domain/habitEngine';
import { useDerived, useStore } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { Button, Card, Icon, Txt, tap } from '@/ui/kit';
import { C, F, S } from '@/ui/theme';
import { DaySlotPicker } from '@/ui/weekBuilder';

export default function Schedule() {
  const { state, dispatch } = useStore();
  const { canBuild } = useDerived();
  const saved = state.goal.habit;
  const [habit, setHabit] = useState(saved);
  const count = habit.days.length;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  const save = () => {
    tap('success');
    dispatch({ type: 'setSchedule', days: habit.days, times: Object.fromEntries(habit.days.map((d) => [d, timeFor(habit, d)])) });
    back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, paddingBottom: S.xxl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <CloseButton icon="arrow-back" onPress={back} />
          <Txt v="h1">Your run days</Txt>
        </View>
        <Txt v="body" color={C.inkSoft} style={{ marginTop: S.sm, marginBottom: S.xl }}>
          Pick the days that fit your life right now. You can change them any time.
        </Txt>

        <DaySlotPicker habit={habit} onChange={(patch) => setHabit((h) => ({ ...h, ...patch }))} />

        {count > 0 && (
          <Card color={C.successTint} border="#BBF0CF" style={{ marginTop: S.xl, flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
            <Icon name="flag" size={22} color={C.successDark} />
            <Txt v="small" color={C.successDark} style={{ flex: 1, fontFamily: F.bold }}>
              Your goal: {count} run{count > 1 ? 's' : ''} a week{saved.days.length > 0 && count !== saved.runsPerWeek ? ', starting next week' : ''}.{canBuild ? ' Runs you’ve already planned stay where they are.' : ''}
            </Txt>
          </Card>
        )}
      </ScrollView>
      <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, borderTopWidth: 2, borderTopColor: C.line }}>
        <Button title={count ? 'Save' : 'Pick at least one day'} disabled={count === 0} color={C.success} onPress={save} />
      </View>
    </SafeAreaView>
  );
}
