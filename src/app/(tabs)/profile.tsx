import { router } from 'expo-router';

import { useOwnFace, useSocial } from '@/state/social';
import { useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { FriendStreaks, Suggestions } from '@/ui/friends';
import { Button, Card, Txt } from '@/ui/kit';
import { ProfileHeader, useProfileItems } from '@/ui/profile';
import { ProfileItemsView } from '@/ui/profileItems';
import { SocialGate } from '@/ui/social';
import { C, S } from '@/ui/theme';

export default function Profile() {
  const { state } = useStore();
  const { home, prefs, stage } = useSocial();
  const face = useOwnFace(state.runner.name);
  const items = useProfileItems(home?.league);
  return (
    <Screen>
      <StatusBar />
      <ProfileHeader
        {...face}
        username={home?.me.username}
        following={home?.me.following}
        followers={home?.me.followers}
        edit
      />
      <Button title="What others see" icon="eye" color={C.xp} variant="outline" onPress={() => router.push('/profile-sharing')} style={{ marginTop: S.md }} />
      <ProfileItemsView items={items} sharing={prefs.sharing} onTag={() => router.push('/profile-sharing')} onRank={() => router.push('/social')} />
      <FriendStreaks friends={home?.friends ?? []} own={face} />
      <Suggestions people={home?.suggestions ?? []} />
      {stage !== 'in' && <SocialGate stage={stage} opensIn={prefs.opensIn} />}
      {stage === 'in' && !home?.friends.length && !home?.suggestions.length && (
        <Card style={{ gap: S.sm }}>
          <Txt v="small" color={C.muted}>Your friends’ streaks and suggestions show up here.</Txt>
          <Button title="Find friends" icon="person-add" color={C.xp} onPress={() => router.push('/friends')} />
        </Card>
      )}
    </Screen>
  );
}
