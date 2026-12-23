import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { joinSocial, useSocial } from '@/state/social';
import { useStore } from '@/state/store';
import { CloseButton, Screen } from '@/ui/chrome';
import { Button, Card, Txt } from '@/ui/kit';
import { ErrorText, Field, SocialGate, SwitchRow, useAction } from '@/ui/social';
import { C, S } from '@/ui/theme';

export default function FriendsJoin() {
  const { state } = useStore();
  const { stage, prefs, ageSaved } = useSocial();
  const [name, setName] = useState(state.runner.name);
  const [username, setUsername] = useState('');
  const [year, setYear] = useState('');
  const [agreed, setAgreed] = useState(false);
  const { busy, error, run } = useAction();
  const now = new Date().getFullYear();
  const tooYoung = !!prefs.opensIn && now < prefs.opensIn;
  const canSubmit = !!name.trim() && /^[a-z0-9_.]{3,20}$/i.test(username.trim()) && (ageSaved || (/^\d{4}$/.test(year) && Number(year) >= 1900 && Number(year) <= now)) && agreed;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginVertical: S.md }}>
        <CloseButton icon="arrow-back" onPress={() => router.canGoBack() ? router.back() : router.replace('/social')} />
        <Txt v="h1" style={{ flex: 1 }}>Social profile</Txt>
      </View>
      {stage === 'join' && !tooYoung ? (
        <Card style={{ gap: S.md }}>
          <Field label="Display name" value={name} onChangeText={setName} maxLength={30} />
          <Field label="Username" placeholder="Letters, numbers, dots or underscores" value={username} onChangeText={setUsername} maxLength={20} autoCapitalize="none" />
          {!ageSaved && <Field label="Birth year" placeholder="YYYY" value={year} onChangeText={setYear} maxLength={4} keyboardType="number-pad" />}
          <Txt v="small" color={C.inkSoft}>Your birth year isn’t shared. Profiles under 18 are private and won’t appear in search. RunnX estimates age from your year, not your birthday.</Txt>
          <SwitchRow title="I’ll follow the house rules" sub="Keep it about running. Be kind. Don’t share anyone’s personal information or pretend to be someone else." icon="shield-checkmark" value={agreed} onChange={setAgreed} />
          <ErrorText>{error}</ErrorText>
          <Button title={busy ? 'Setting up…' : 'Set up my profile'} color={C.xp} disabled={!canSubmit || busy} onPress={() => run(async () => {
            if (!(await joinSocial({ name: name.trim(), username: username.trim().toLowerCase(), birthYear: ageSaved ? undefined : Number(year) }))) return;
            router.replace(prefs.invite ? { pathname: '/friends-accept', params: { code: prefs.invite } } : '/social');
          })} />
        </Card>
      ) : stage === 'in' ? <Button title="Back to Social" color={C.xp} onPress={() => router.replace('/social')} /> : <SocialGate stage={stage} opensIn={prefs.opensIn} />}
    </Screen>
  );
}
