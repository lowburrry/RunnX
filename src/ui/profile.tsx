import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import type { League } from '@/data/social';
import { myItems } from '@/domain/profile';
import { useDerived, useStore } from '@/state/store';

import { Button, Card, Icon, Txt, tap } from './kit';
import { Avatar } from './social';
import { C, R, S } from './theme';

export function useProfileItems(league?: League) {
  const { state } = useStore();
  const d = useDerived();
  return myItems({
    runs: state.runs,
    plan: state.plan,
    goal: state.goal,
    results: d.results,
    current: d.current,
    streak: d.streak,
    kept: d.keptTotal,
    level: d.level.level,
    rank: league?.joined ? league.rank : undefined,
  });
}

export function ProfileHeader({ name, color, photo, username, following, followers, edit, extra }: {
  name: string; color?: string; photo?: string | null; username?: string; following?: number; followers?: number; edit?: boolean; extra?: React.ReactNode;
}) {
  return (
    <Card color={C.brandTint} border="#FFD2BD" style={{ alignItems: 'center', gap: S.sm }}>
      {edit && (
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => { tap(); router.push('/settings'); }} hitSlop={8} style={{ position: 'absolute', top: S.md, right: S.md, width: 42, height: 42, borderRadius: R.tile, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="settings-outline" size={23} color={C.inkSoft} />
        </Pressable>
      )}
      <Avatar name={name} color={color} photo={photo} size={88} ring="#fff" />
      <Txt v="h1" center>{name}</Txt>
      {username && <Txt v="body" color={C.inkSoft}>@{username}</Txt>}
      {following != null && followers != null && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
          {(['following', 'followers'] as const).map((kind) => (
            <Pressable key={kind} accessibilityRole={edit ? 'link' : undefined} disabled={!edit} onPress={() => { tap(); router.push({ pathname: '/friends', params: { kind } }); }} style={{ paddingVertical: 5 }}>
              <Txt v="small" center color={C.inkSoft}><Txt v="h3">{kind === 'following' ? following : followers}</Txt> {kind}</Txt>
            </Pressable>
          ))}
        </View>
      )}
      {edit && !photo && <Button title="Add a photo" icon="camera" color={C.inkSoft} size="md" variant="ghost" onPress={() => router.push('/settings')} />}
      {extra}
    </Card>
  );
}
