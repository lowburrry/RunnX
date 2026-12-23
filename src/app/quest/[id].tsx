/**
 * Quest: a short tap-through tutorial, one picture per step, ending in the
 * place where the quest is done or, once it's finished, in collecting its XP.
 */
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CHAPTERS, isFinished, questDef } from '@/domain/quests';
import { skipQuest, useQuestSkips } from '@/state/questSkips';
import { useDerived, useStore } from '@/state/store';
import { CloseButton } from '@/ui/chrome';
import { InstallGuide } from '@/ui/installGuide';
import { Button, Pill, Rise, Txt, tap } from '@/ui/kit';
import { QuestArt } from '@/ui/questArt';
import { useCollect, useInstallQuest } from '@/ui/quests';
import { C, R, S } from '@/ui/theme';

const TAB_PAGES = ['/today', '/plan', '/progress', '/social', '/profile'];

export default function QuestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, dispatch } = useStore();
  const { todayWorkouts } = useDerived();
  const { ids: skipped } = useQuestSkips();
  const { collect, celebration } = useCollect();
  useInstallQuest();
  const [i, setI] = useState(0);
  const def = questDef(id);
  const quest = state.quests.find((q) => q.id === id);
  if (!def || !quest) return <Redirect href="/today" />;

  const last = i === def.steps.length - 1;
  const done = isFinished(quest);
  const color = CHAPTERS.find((c) => c.id === def.chapter)?.color ?? C.brand;
  const step = def.steps[i];
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

  const show = (n: number) => {
    if (n < 0 || n >= def.steps.length) return;
    setI(n);
    if (def.kind === 'learn' && n === def.steps.length - 1 && !done) dispatch({ type: 'completeQuest', id: def.id });
  };
  const go = () => {
    const run = def.id === 'run' ? todayWorkouts.find((w) => !w.finishedRunId) : undefined;
    if (def.id === 'tip') router.dismissTo({ pathname: '/today', params: { tip: '1' } });
    else if (run) router.replace({ pathname: '/record', params: { id: run.id } });
    else if (TAB_PAGES.includes(def.cta.href.split('?')[0])) router.dismissTo(def.cta.href);
    else router.replace(def.cta.href);
  };
  const skip = () => {
    skipQuest(def.id);
    leave();
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
            <CloseButton onPress={leave} />
            <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
              {def.steps.map((s, n) => (
                <Pressable key={s.title} accessibilityRole="button" accessibilityState={{ selected: n === i }} accessibilityLabel={`Step ${n + 1} of ${def.steps.length}`} hitSlop={10} style={{ flex: 1 }} onPress={() => { tap(); show(n); }}>
                  <View style={{ height: 10, borderRadius: 5, backgroundColor: n <= i ? color : C.line }} />
                </Pressable>
              ))}
            </View>
            <Pill icon={quest.claimed ? 'checkmark' : 'star'} text={quest.claimed ? 'Collected' : `+${quest.xp} XP`} color={C.xp} tint={C.xpTint} style={{ alignSelf: 'center' }} />
          </View>

          <ScrollView key={i} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: S.lg }} showsVerticalScrollIndicator={false}>
            <View aria-hidden style={{ minHeight: 270, borderRadius: R.xl, backgroundColor: color + '14', alignItems: 'center', justifyContent: 'center', padding: S.lg, overflow: 'hidden' }}>
              <QuestArt id={def.id} step={i} icon={step.icon} color={color} />
            </View>
            <Rise delay={120}>
              <Txt v="h1" center style={{ marginTop: S.xl }}>{step.title}</Txt>
              <Txt v="body" center color={C.inkSoft} style={{ marginTop: S.sm, paddingHorizontal: S.sm }}>{step.body}</Txt>
            </Rise>
            {def.id === 'install' && last && <InstallGuide />}
          </ScrollView>

          {!last ? (
            <Button title="Next" color={color} onPress={() => show(i + 1)} />
          ) : done && !quest.claimed ? (
            <>
              <Button title={`Collect ${quest.xp} XP`} icon="star" color={C.success} onPress={() => collect(def.id)} />
              <Button title={def.cta.label} variant="ghost" color={color} onPress={go} style={{ marginTop: S.sm }} />
            </>
          ) : (
            <>
              <Button title={def.cta.label} color={color} onPress={go} />
              {def.optional && !done && !skipped.includes(def.id) && <Button title="Not for me" variant="ghost" color={C.muted} onPress={skip} style={{ marginTop: S.sm }} />}
            </>
          )}
        </View>
      </SafeAreaView>
      {celebration}
    </View>
  );
}
