/**
 * Quest pieces shared by Today and the quest list: which quests suit the runner
 * now, the quest card, and collecting XP.
 */
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { isFinished, questDef, suggestQuests, visibleQuests, type QuestContext } from '@/domain/quests';
import type { Quest } from '@/domain/types';
import { canReadContacts } from '@/lib/contacts';
import { useQuestSkips } from '@/state/questSkips';
import { useRaceReviews } from '@/state/raceReviews';
import { useDerived, useStore } from '@/state/store';

import { QuestCelebration } from './celebrations';
import { Button, Card, Icon, ProgressBar, Txt } from './kit';
import { C, R, S } from './theme';

/** The web app was opened from the home screen, not in a browser tab. */
const isInstalled = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' && (!!window.matchMedia?.('(display-mode: standalone)').matches || !!(window.navigator as Navigator & { standalone?: boolean }).standalone);

export function useInstallQuest() {
  const { state, dispatch } = useStore();
  const quest = state.quests.find((q) => q.id === 'install');
  const pending = !!quest && !isFinished(quest);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !pending) return;
    const complete = () => dispatch({ type: 'completeQuest', id: 'install' });
    if (isInstalled()) complete();
    else {
      window.addEventListener('appinstalled', complete);
      return () => window.removeEventListener('appinstalled', complete);
    }
  }, [dispatch, pending]);
}

export function useQuests() {
  const { state } = useStore();
  const d = useDerived();
  const { ready, ids: skipped } = useQuestSkips();
  const race = state.goal.race;
  const context: QuestContext = {
    canBuild: d.canBuild,
    runs: state.runs.length,
    hasChallenge: !!race && race.date >= d.today,
    raceRun: state.runs.some((r) => r.isRace) || (!!race && race.date <= d.today),
    web: Platform.OS === 'web',
    canReadContacts,
    skipped,
  };
  return { ready, skipped, visible: visibleQuests(state.quests, context), suggested: suggestQuests(state.quests, context) };
}

/** Finishes quests for things the runner has already done, such as picking a race while signing up. */
export function useQuestCatchUp() {
  const { state, dispatch } = useStore();
  const { reviews } = useRaceReviews();
  const { runs, goal, customWorkouts, quests } = state;
  useEffect(() => {
    const done: Record<string, boolean> = {
      run: runs.length > 0,
      effort: runs.some((r) => r.effort),
      league: runs.length >= 3,
      manual: runs.some((r) => r.source === 'manual'),
      challenge: !!goal.race,
      custom: customWorkouts.length > 0,
      review: reviews.some((review) => [review.training, review.preRace, review.raceStory, review.postRace].some((text) => text.trim())),
    };
    for (const q of quests) if (done[q.id] && !isFinished(q)) dispatch({ type: 'completeQuest', id: q.id });
  }, [runs, goal, customWorkouts, quests, reviews, dispatch]);
}

/** Collects a finished quest and plays its celebration. Render `celebration` on the screen. */
export function useCollect(): { collect: (id: string) => void; celebration: ReactNode } {
  const { state, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const last = state.lastQuest;
  return {
    collect: (id) => {
      dispatch({ type: 'claimQuest', id });
      setOpen(true);
    },
    celebration: open && last && (
      <QuestCelebration key={last.id} title={questDef(last.id)?.title ?? 'Quest'} xp={last.xp} levelBefore={last.levelBefore} levelAfter={last.levelAfter} onDone={() => setOpen(false)} />
    ),
  };
}

export function QuestCard({ quest: q, onCollect }: { quest: Quest; onCollect: () => void }) {
  const ready = isFinished(q);
  const optional = questDef(q.id)?.optional;
  return (
    <Card color={ready ? C.successTint : C.card} border={ready ? '#BBF0CF' : C.line} onPress={ready ? undefined : () => router.push(`/quest/${q.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
      <View style={{ width: 44, height: 44, borderRadius: R.tile, backgroundColor: ready ? C.success : C.warnTint, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={ready ? 'checkmark' : q.icon} size={24} color={ready ? '#fff' : C.warn} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{q.title}</Txt>
        {!ready && q.goal > 1 && q.progress > 0 && <ProgressBar value={q.progress / q.goal} color={C.flame} height={10} />}
        <Txt v="tiny" color={C.xp}>
          +{q.xp} XP{!ready && q.goal > 1 ? ` · ${q.progress} of ${q.goal}` : ''}
          {!ready && optional && <Txt v="tiny" color={C.muted}> · Optional</Txt>}
        </Txt>
      </View>
      {ready ? <Button title="Collect" size="md" color={C.success} onPress={onCollect} /> : <Icon name="chevron-forward" size={20} color={C.lineDark} />}
    </Card>
  );
}
