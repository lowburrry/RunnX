import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import * as api from '@/data/social';
import { useSocial, withPhotos } from '@/state/social';
import { CloseButton, Screen } from '@/ui/chrome';
import { NudgeButton } from '@/ui/friends';
import { Button, Card, Txt } from '@/ui/kit';
import { ProfileHeader } from '@/ui/profile';
import { ProfileItemsView } from '@/ui/profileItems';
import { ErrorText, FollowButton, SafetySheet, SocialGate } from '@/ui/social';
import { C, S } from '@/ui/theme';

export default function Runner() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { stage, prefs, home } = useSocial();
  const [profile, setProfile] = useState<api.RunnerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (stage !== 'in' || !id || !/^[a-f0-9-]{36}$/i.test(id)) return;
    if (home?.me.id === id) { router.replace('/profile'); return; }
    let active = true;
    withPhotos(api.fetchProfile(id).then((person) => [person])).then(([person]) => {
      if (active) { setProfile(person); setError(null); }
    }).catch((e) => {
      if (active) { setProfile(null); setError(e instanceof api.SocialError ? e.message : 'Couldn’t load this runner.'); }
    });
    return () => { active = false; };
  }, [home?.me.id, id, stage, version]);
  const back = () => router.canGoBack() ? router.back() : router.replace('/social');
  const p = profile?.id === id && stage === 'in' ? profile : null;
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginVertical: S.md }}>
        <CloseButton icon="arrow-back" onPress={back} />
        <Txt v="h1" style={{ flex: 1 }}>Runner</Txt>
        {p && <Button title="Safety" icon="ellipsis-horizontal" size="md" variant="outline" color={C.inkSoft} onPress={() => setMenu(true)} />}
      </View>
      {stage !== 'in' ? <SocialGate stage={stage} opensIn={prefs.opensIn} /> : p ? (
        <>
          <ProfileHeader {...p} following={p.masked ? undefined : p.following} followers={p.masked ? undefined : p.followers} extra={(!p.inviteOnly || p.iFollow !== 'no') && <FollowButton person={p} onChange={() => setVersion((v) => v + 1)} />} />
          {p.masked && <Card style={{ marginTop: S.md }}><Txt v="small" color={C.muted}>{p.inviteOnly ? 'This profile is private. Ask for an invite to connect.' : 'This profile is private. Ask to follow to connect.'}</Txt></Card>}
          {p.friends && <Card style={{ gap: S.sm, marginTop: S.md }}><Txt v="h3">{p.together ?? 0} weeks together</Txt><NudgeButton person={p} /></Card>}
          <ProfileItemsView items={p.items} />
          <SafetySheet person={menu ? p : null} onClose={() => setMenu(false)} onBlocked={back} />
        </>
      ) : <Card><ErrorText>{error || (!id || !/^[a-f0-9-]{36}$/i.test(id) ? 'Couldn’t find this runner.' : null)}</ErrorText>{!error && id && /^[a-f0-9-]{36}$/i.test(id) && <Txt v="small">Loading…</Txt>}</Card>}
    </Screen>
  );
}
