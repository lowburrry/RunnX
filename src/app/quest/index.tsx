/**
 * All quests, in small chapters. One chapter is open at a time so the list stays short.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { CHAPTERS, isFinished, questDef } from '@/domain/quests';
import type { Quest } from '@/domain/types';
import { restoreQuest } from '@/state/questSkips';
import { PageHeader, Screen } from '@/ui/chrome';
import { Ring } from '@/ui/graphics';
import { Card, Icon, Pill, Rise, Txt, tap } from '@/ui/kit';
import { QuestCard, useCollect, useQuests } from '@/ui/quests';
import { C, F, S } from '@/ui/theme';

export default function AllQuests() {
  const { ready, visible, suggested, skipped } = useQuests();
  const { collect, celebration } = useCollect();
  const [picked, setPicked] = useState<string | null>();
  if (!ready) return null;

  const isSkipped = (q: Quest) => !q.claimed && skipped.includes(q.id);
  const chapters = CHAPTERS.map((c) => {
    const quests = visible.filter((q) => questDef(q.id)?.chapter === c.id);
    const counted = quests.filter((q) => !isSkipped(q));
    return { ...c, quests, done: counted.filter(isFinished).length, total: counted.length };
  }).filter((c) => c.quests.length > 0);
  const open = picked === undefined ? questDef(suggested[0]?.id)?.chapter : picked;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <PageHeader title="Quests" />
        <Txt v="body" color={C.inkSoft}>Small ways to get to know RunnX. Pick any, in any order, or none at all.</Txt>
        <View style={{ gap: S.md, marginTop: S.lg }}>
          {chapters.map((c, i) => {
            const complete = c.total > 0 && c.done === c.total;
            const toCollect = c.quests.filter((q) => isFinished(q) && !q.claimed && !isSkipped(q)).length;
            const isOpen = open === c.id;
            return (
              <Rise key={c.id} delay={i * 60}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={`${c.title}, ${c.done} of ${c.total} done`} onPress={() => { tap(); setPicked(isOpen ? null : c.id); }}>
                  <Card border={isOpen ? c.color : undefined} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
                    <Ring size={56} stroke={6} value={c.total ? c.done / c.total : 0} color={complete ? C.success : c.color}>
                      <Icon name={complete ? 'checkmark' : c.icon} size={24} color={complete ? C.success : c.color} />
                    </Ring>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt v="h3">{c.title}</Txt>
                      <Txt v="small" color={C.inkSoft}>{complete && !toCollect ? 'All done. Nice!' : c.line}</Txt>
                      {toCollect > 0 && !isOpen && <Pill icon="star" text={`${toCollect} to collect`} color={C.successDark} tint={C.successTint} style={{ marginTop: 2 }} />}
                    </View>
                    <Txt v="h3" color={C.muted}>{c.done}/{c.total}</Txt>
                    <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={C.muted} />
                  </Card>
                </Pressable>
                {isOpen && (
                  <View style={{ gap: S.sm, marginTop: S.sm }}>
                    {c.quests.filter((q) => !q.claimed && !isSkipped(q)).map((q, k) => (
                      <Rise key={q.id} delay={k * 50}><QuestCard quest={q} onCollect={() => collect(q.id)} /></Rise>
                    ))}
                    {c.quests.filter((q) => q.claimed).map((q) => (
                      <SmallRow key={q.id} icon="checkmark-circle" color={C.success} title={q.title} right={`+${q.xp} XP`} onPress={() => router.push(`/quest/${q.id}`)} />
                    ))}
                    {c.quests.filter(isSkipped).map((q) => (
                      <SmallRow key={q.id} icon="remove-circle-outline" color={C.muted} title={q.title} right="Bring back" onPress={() => restoreQuest(q.id)} />
                    ))}
                  </View>
                )}
              </Rise>
            );
          })}
        </View>
        <Txt v="small" color={C.muted} center style={{ marginTop: S.xl }}>More quests turn up as you run.</Txt>
      </Screen>
      {celebration}
    </View>
  );
}

function SmallRow({ icon, color, title, right, onPress }: { icon: string; color: string; title: string; right: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={() => { tap(); onPress(); }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: S.sm, minHeight: 40 }}>
        <Icon name={icon} size={22} color={color} />
        <Txt v="small" color={C.inkSoft} style={{ flex: 1, fontFamily: F.bold }}>{title}</Txt>
        <Txt v="tiny" color={C.muted}>{right}</Txt>
      </View>
    </Pressable>
  );
}
