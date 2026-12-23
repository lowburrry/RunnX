import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import * as api from '@/data/social';
import { refreshSocial, savePrefs, useSocial } from '@/state/social';
import { useStore } from '@/state/store';
import { CloseButton, Screen } from '@/ui/chrome';
import { Button, Card, Txt } from '@/ui/kit';
import { ErrorText, SocialGate, useAction } from '@/ui/social';
import { C, S } from '@/ui/theme';

export default function FriendsAccept() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { stage, prefs } = useSocial();
  const { state, dispatch } = useStore();
  const { busy, error, run } = useAction();
  const valid = typeof code === 'string' && /^[a-f0-9]{12}$/.test(code);
  useEffect(() => {
    if (valid) savePrefs({ invite: code });
  }, [code, valid]);
  const exit = () => {
    savePrefs({ invite: undefined });
    router.replace(state.onboarded ? '/social' : '/onboarding');
  };
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginVertical: S.md }}>
        <CloseButton icon="arrow-back" onPress={exit} />
        <Txt v="h1">Friend invite</Txt>
      </View>
      {!valid ? <Card><Txt v="body">This link isn’t a RunnX invite. Ask your friend to share it again.</Txt></Card> : !state.onboarded ? (
        <Card style={{ gap: S.md }}>
          <Txt v="body">Set up RunnX to answer this invite. We’ll keep the link here for when you’re ready.</Txt>
          <Button title="Get started" color={C.xp} onPress={() => router.replace('/onboarding')} />
        </Card>
      ) : stage !== 'in' ? <SocialGate stage={stage} opensIn={prefs.opensIn} /> : (
        <Card style={{ gap: S.md }}>
          <Txt v="body">Accept this only if you know who sent it. You’ll follow each other and can build a streak together.</Txt>
          <Button title={busy ? 'Connecting…' : 'Accept invite'} color={C.xp} disabled={busy} onPress={() => run(async () => {
            const person = await api.acceptInvite(code);
            savePrefs({ invite: undefined });
            dispatch({ type: 'completeQuest', id: 'friend' });
            await refreshSocial(true);
            router.replace({ pathname: '/runner/[id]', params: { id: person.id } });
          })} />
          <ErrorText>{error}</ErrorText>
          <Button title="Not now" color={C.inkSoft} variant="outline" onPress={exit} />
        </Card>
      )}
    </Screen>
  );
}
