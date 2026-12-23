import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { DEMO } from '@/demo/flag';
import * as api from '@/data/social';
import { canReadContacts, contactEmails } from '@/lib/contacts';
import { findContacts, refreshSocial, useSocial, withPhotos } from '@/state/social';
import { useStore } from '@/state/store';
import { CloseButton, Screen } from '@/ui/chrome';
import { Button, Card, SectionTitle, Txt } from '@/ui/kit';
import { ErrorText, Field, FollowButton, PersonRow, SocialGate, useAction } from '@/ui/social';
import { C, S } from '@/ui/theme';

type Kind = 'find' | 'following' | 'followers';

export default function Friends() {
  const params = useLocalSearchParams<{ kind?: Kind }>();
  const [kind, setKind] = useState<Kind>(params.kind === 'following' || params.kind === 'followers' ? params.kind : 'find');
  const { stage, prefs } = useSocial();
  const { dispatch } = useStore();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<api.ListedPerson[] | null>(null);
  const [contacts, setContacts] = useState<api.ListedPerson[] | null>(null);
  const [list, setList] = useState<{ kind: Kind; people: api.ListedPerson[] } | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const action = useAction();
  useEffect(() => {
    if (stage !== 'in' || kind === 'find') return;
    let active = true;
    withPhotos(api.fetchPeople(kind)).then((people) => {
      if (active) { setList({ kind, people }); setListError(null); }
    }).catch((e) => {
      if (active) setListError(e instanceof api.SocialError ? e.message : 'Couldn’t load this list.');
    });
    return () => { active = false; };
  }, [kind, stage]);
  const search = () => action.run(async () => {
    if (query.trim().replace(/^@/, '').length < 3) return;
    setHits(await withPhotos(api.search(query.trim().replace(/^@/, ''))));
  });
  const checkContacts = () => action.run(async () => {
    setNotice('');
    const emails = await contactEmails();
    if (emails === null) {
      setNotice('No contacts were shared. You can still look up a username or invite a friend.');
      return;
    }
    setContacts(await findContacts(emails));
    dispatch({ type: 'completeQuest', id: 'contacts' });
  });
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginVertical: S.md }}>
        <CloseButton icon="arrow-back" onPress={() => router.canGoBack() ? router.back() : router.replace('/social')} />
        <Txt v="h1">Friends</Txt>
      </View>
      {stage !== 'in' ? <SocialGate stage={stage} opensIn={prefs.opensIn} /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.xs, marginBottom: S.md }}>
            {(['find', 'following', 'followers'] as const).map((k) => (
              <Button key={k} title={{ find: 'Find', following: 'Following', followers: 'Followers' }[k]} size="md" color={C.xp} variant={kind === k ? 'solid' : 'outline'} onPress={() => { if (kind !== k) { setList(null); setListError(null); setKind(k); } }} />
            ))}
          </View>
          {kind === 'find' ? (
            <>
              <Card style={{ gap: S.sm }}>
                <Field label="Search by username" placeholder="@username" value={query} onChangeText={(v) => { setQuery(v); setHits(null); }} maxLength={21} autoCapitalize="none" returnKeyType="search" onSubmitEditing={search} />
                <Button title="Search" icon="search" color={C.xp} disabled={action.busy || query.trim().replace(/^@/, '').length < 3} onPress={search} />
                <ErrorText>{action.error}</ErrorText>
                {hits?.length === 0 && <Txt v="small" color={C.muted}>No one found. Check the username or share an invite instead.</Txt>}
                {hits?.map((p) => <PersonRow key={p.id} person={p} right={<FollowButton person={p} />} />)}
              </Card>
              <SectionTitle>Invite a friend</SectionTitle>
              <Card style={{ gap: S.sm }}>
                <Txt v="small" color={C.inkSoft}>Send a link or show them a QR code. You’ll follow each other if they accept.</Txt>
                <Button title="Get my invite" icon="qr-code" color={C.xp} variant="outline" onPress={() => router.push('/friends-invite')} />
              </Card>
              <SectionTitle>From your contacts</SectionTitle>
              <Card style={{ gap: S.sm }}>
                <Txt v="small" color={C.inkSoft}>{DEMO ? 'This demo uses a made-up address book, never yours. In the real app, ' : 'Optional. '}RunnX checks email addresses against runners who opted in. Names, phone numbers and your address book aren’t saved.</Txt>
                {canReadContacts ? <Button title="Check contacts" icon="people" color={C.xp} variant="outline" disabled={action.busy} onPress={checkContacts} />
                  : <Txt v="small" color={C.muted}>This browser doesn’t let RunnX pick contacts. Search or use an invite instead.</Txt>}
                {!!notice && <Txt v="small" color={C.muted}>{notice}</Txt>}
                {contacts?.length === 0 && <Txt v="small" color={C.muted}>No matches this time.</Txt>}
                {contacts?.map((p) => <PersonRow key={p.id} person={p} sub="From your contacts" right={<FollowButton person={p} />} />)}
              </Card>
            </>
          ) : (
            <Card>
              <ErrorText>{listError ?? action.error}</ErrorText>
              {!list && !listError && <Txt v="small" color={C.muted}>Loading…</Txt>}
              {list?.kind === kind && !list.people.length && <Txt v="small" color={C.muted}>{kind === 'following' ? 'You’re not following anyone yet.' : 'No followers yet.'}</Txt>}
              {list?.kind === kind && list.people.map((p) => <PersonRow key={p.id} person={p} right={kind === 'following'
                ? <FollowButton person={p} onChange={(next) => { if (next === 'no') setList({ kind, people: list.people.filter((item) => item.id !== p.id) }); }} />
                : <Button title="Remove" size="md" color={C.inkSoft} variant="outline" disabled={action.busy} onPress={() => action.run(async () => {
                  await api.removeFollower(p.id);
                  setList({ kind, people: list.people.filter((item) => item.id !== p.id) });
                  refreshSocial(true);
                })} />} />)}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}
