/**
 * The runner's challenge on the Today page: how long to go, which phase
 * they're in and what this week is for. Without one, a small invitation.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { View } from 'react-native';

import { PHASES, weekFocus, type Block } from '@/domain/blockEngine';

import { PhaseTrack, useBlock } from './blockIdeas';
import { Card, Icon, Pill, Txt } from './kit';
import { C, F, R, S, shade } from './theme';

export const openBlock = () => router.navigate({ pathname: '/plan', params: { view: 'block' } });

export function ChallengeCard() {
  const { block, easyOnly } = useBlock();
  if (!block) return <Invite />;
  if (block.status === 'after') return <Finished block={block} />;
  if (block.status === 'raceday') return <RaceDay block={block} />;
  const phase = PHASES[block.phase];
  const before = block.status === 'before';
  return (
    <Card color={C.night} border={C.nightSoft} onPress={openBlock} style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
        <View style={{ alignItems: 'center', minWidth: 58 }}>
          <Txt v="display" color="#fff">{block.daysToGo}</Txt>
          <Txt v="label" color="#A5A3C8">{block.daysToGo === 1 ? 'day' : 'days'}</Txt>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt v="label" color={C.flame}>Your challenge</Txt>
          <Txt v="h3" color="#fff" numberOfLines={2}>{block.name}</Txt>
          {before ? (
            <Pill icon="calendar" text="Block starts soon" color="#fff" tint="rgba(255,255,255,0.16)" />
          ) : (
            <Pill icon={phase.icon} text={`${phase.label} · week ${block.current - block.start + 1} of ${block.weeks.length}`} color="#fff" tint={phase.color + '66'} />
          )}
        </View>
        <Icon name="chevron-forward" size={20} color="#A5A3C8" />
      </View>
      <PhaseTrack block={block} />
      <Txt v="small" color="#C9C7E6">
        <Txt v="small" color="#fff" style={{ fontFamily: F.black }}>{before ? 'Until then: ' : 'This week: '}</Txt>
        {before ? 'keep your weekly runs going.' : weekFocus(block, block.current, easyOnly)}
      </Txt>
    </Card>
  );
}

function Invite() {
  return (
    <Card onPress={() => router.push('/challenge')} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
      <View style={{ width: 44, height: 44, borderRadius: R.tile, backgroundColor: C.flame, borderBottomWidth: 3, borderBottomColor: C.flameDeep, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="flag" size={22} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Txt v="h3">Got a race or a time in mind?</Txt>
        <Txt v="small" color={C.inkSoft}>Set a challenge and see the road that leads there.</Txt>
      </View>
      <Icon name="chevron-forward" size={20} color={C.muted} />
    </Card>
  );
}

function RaceDay({ block }: { block: Block }) {
  const workout = block.raceWorkout;
  return (
    <Card border={C.flameDeep} color={C.flameDeep} style={{ padding: 0, overflow: 'hidden' }} onPress={() => (workout ? router.push(`/workout/${workout.id}`) : openBlock())}>
      <LinearGradient colors={[C.flame, C.flameDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.lg, borderRadius: R.md }}>
        <Icon name="trophy" size={44} color="#fff" />
        <View style={{ flex: 1 }}>
          <Txt v="label" color="rgba(255,255,255,0.9)">Today’s the day</Txt>
          <Txt v="h2" color="#fff">{block.name}</Txt>
          <Txt v="small" color="#fff" style={{ fontFamily: F.bold }}>The work is done. Start slower than you want to, and enjoy it.</Txt>
        </View>
      </LinearGradient>
    </Card>
  );
}

function Finished({ block }: { block: Block }) {
  return (
    <Card color={C.xpTint} border="#D6D0FF" onPress={() => router.push('/challenge')} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      <Icon name="ribbon" size={38} color={C.xp} />
      <View style={{ flex: 1 }}>
        <Txt v="h3" color={shade(C.xp, 0.2)}>{block.raceRun ? 'You did it!' : 'How did it go?'}</Txt>
        <Txt v="small" color={C.inkSoft}>{block.name} is behind you. Look back, or pick what’s next.</Txt>
      </View>
      <Icon name="chevron-forward" size={20} color={C.xp} />
    </Card>
  );
}
