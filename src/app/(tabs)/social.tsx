import { router } from 'expo-router';
import { View } from 'react-native';

import { useOwnFace, useSocial } from '@/state/social';
import { useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { FriendInbox, FriendStreaks, Suggestions } from '@/ui/friends';
import { Button, Card, Icon, SectionTitle, Txt } from '@/ui/kit';
import { LeagueSection } from '@/ui/league';
import { SocialGate } from '@/ui/social';
import { C, S } from '@/ui/theme';

export default function Social() {
  const { state } = useStore();
  const { stage, home, prefs } = useSocial();
  const own = useOwnFace(state.runner.name);
  const days = new Set(state.runs.map((r) => r.date)).size;
  return (
    <Screen>
      <StatusBar />
      <Txt v="h1">Social</Txt>
      <Txt v="body" color={C.inkSoft} style={{ marginBottom: S.md }}>Keep each other going. Everyone has their own goal.</Txt>
      {prefs.invite && stage !== 'off' && <Button title="Open your friend invite" icon="mail" color={C.xp} variant="outline" onPress={() => router.push({ pathname: '/friends-accept', params: { code: prefs.invite! } })} style={{ marginBottom: S.md }} />}
      {home ? (
        <>
          <FriendInbox home={home} />
          <FriendStreaks friends={home.friends} own={own} />
          {!home.friends.length && (
            <>
              <SectionTitle>Friend streaks</SectionTitle>
              <Card color={C.xpTint} border="#D6D0FF" style={{ gap: S.md }}>
                <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>
                  <Icon name="people" color={C.xp} size={28} />
                  <Txt v="h3" style={{ flex: 1 }}>A run is yours. A streak can be shared.</Txt>
                </View>
                <Txt v="small" color={C.inkSoft}>Follow each other, then each keep your own running week.</Txt>
              </Card>
            </>
          )}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.md }}>
            <Button title="Find friends" icon="search" color={C.xp} onPress={() => router.push('/friends')} />
            <Button title="Invite" icon="qr-code" color={C.xp} variant="outline" onPress={() => router.push('/friends-invite')} />
          </View>
          <Suggestions people={home.suggestions} />
        </>
      ) : <SocialGate stage={stage} opensIn={prefs.opensIn} />}
      <LeagueSection league={home?.league ?? null} days={days} seenResult={prefs.seenResult} open={stage === 'in'} />
    </Screen>
  );
}
