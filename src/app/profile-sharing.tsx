import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import * as api from '@/data/social';
import { itemsFor, SHARE_ITEMS, type Audience, type ShareItem } from '@/domain/profile';
import { appLink, shareText } from '@/lib/share';
import { changeSharing, useOwnFace, useSocial, withPhotos } from '@/state/social';
import { useStore } from '@/state/store';
import { CloseButton, Screen } from '@/ui/chrome';
import { Button, Card, Icon, SectionTitle, Txt, tap } from '@/ui/kit';
import { ProfileHeader, useProfileItems } from '@/ui/profile';
import { AUDIENCE, ProfileItemsView } from '@/ui/profileItems';
import { ErrorText, IconTile, PersonRow, SwitchRow, useAction } from '@/ui/social';
import { C, R, S } from '@/ui/theme';

const AUDIENCES = Object.keys(AUDIENCE) as Audience[];
type Viewer = 'anyone' | 'friend';

export default function ProfileSharing() {
  const { state, dispatch } = useStore();
  const { prefs, home, stage, ready } = useSocial();
  const face = useOwnFace(state.runner.name);
  const items = useProfileItems(home?.league);
  const [preview, setPreview] = useState<Viewer | null>(null);
  const [blocked, setBlocked] = useState<api.ListedPerson[] | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, error, run } = useAction();
  const teen = !!home?.me.teen;
  const change = (patch: Parameters<typeof changeSharing>[0]) => run(async () => {
    await changeSharing(patch);
    dispatch({ type: 'completeQuest', id: 'profile' });
  });
  const choose = (id: ShareItem, audience: Audience) => change({ sharing: { [id]: audience } });
  const hidden = (prefs.private || teen) && preview === 'anyone';
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginTop: S.md }}>
        <CloseButton icon="arrow-back" onPress={() => preview ? setPreview(null) : router.canGoBack() ? router.back() : router.replace('/profile')} />
        <Txt v="h1" style={{ flex: 1 }}>{preview ? 'Profile preview' : 'What others see'}</Txt>
      </View>
      {preview ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginVertical: S.md }}>
            <Button title="Anyone" icon="earth" color={C.xp} size="md" variant={preview === 'anyone' ? 'solid' : 'outline'} onPress={() => setPreview('anyone')} />
            <Button title="A friend" icon="people" color={C.xp} size="md" variant={preview === 'friend' ? 'solid' : 'outline'} onPress={() => setPreview('friend')} />
          </View>
          {hidden ? <Card><Txt v="body">Your profile is private. Someone you don’t know only sees your initial if you’re in the same league pack.</Txt></Card> : (
            <>
              <ProfileHeader {...face} photo={home?.me.photoHidden ? null : face.photo} username={home?.me.username} following={home?.me.following} followers={home?.me.followers} />
              {home && !prefs.private && !teen && preview === 'anyone' && (
                <View style={{ marginTop: S.md, gap: S.xs }}>
                  <Button title={copied ? 'Link copied' : 'Share profile link'} disabled={busy} icon="share-social" color={C.xp} variant="outline" onPress={() => run(async () => {
                    if (await shareText(appLink(`/runner/${home.me.id}`)) === 'copied') setCopied(true);
                  })} />
                  <Txt v="small" color={C.muted} center>People with a RunnX social profile can open this link.</Txt>
                  <ErrorText>{error}</ErrorText>
                </View>
              )}
              <ProfileItemsView items={itemsFor(items, prefs.sharing, preview, { hidden: prefs.private, teen })} />
            </>
          )}
        </>
      ) : (
        <>
          <Txt v="body" color={C.inkSoft} style={{ marginVertical: S.md }}>Choose one audience for each part. Your routes, run times of day, heart rate and injury status are never shared.</Txt>
          <Button title="Preview my profile" icon="eye" color={C.xp} disabled={!ready} onPress={() => { setPreview('anyone'); dispatch({ type: 'completeQuest', id: 'profile' }); }} />
          <ErrorText>{error}</ErrorText>
          <SectionTitle>Findability</SectionTitle>
          <Card>
            <SwitchRow title="Private profile" sub={teen ? 'Profiles under 18 stay private' : 'Approve requests before people can follow you'} icon="lock-closed" value={teen || prefs.private} locked={!ready || teen || busy} onChange={(value) => change({ private: value, ...(value && { byEmail: false }) })} />
            <SwitchRow title="Find me by username" sub="Let people find my profile in search" icon="search" value={!teen && prefs.findable} locked={!ready || teen || busy} onChange={(findable) => change({ findable })} />
            <SwitchRow title="Find me by email" sub="Only when someone looks for friends in their contacts" icon="mail" value={!teen && !prefs.private && prefs.byEmail} locked={!ready || teen || busy || prefs.private} onChange={(byEmail) => change({ byEmail })} />
          </Card>
          <SectionTitle>On your profile</SectionTitle>
          <Card style={{ gap: S.md }}>
            {SHARE_ITEMS.map(({ id, title, sub, icon }, i) => (
              <View key={id} style={{ gap: S.sm, paddingTop: i ? S.md : 0, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                  <IconTile icon={icon} />
                  <View style={{ flex: 1 }}>
                    <Txt v="h3">{title}</Txt>
                    <Txt v="small" color={C.muted}>{sub}</Txt>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
                  {AUDIENCES.filter((a) => !teen || a !== 'everyone').map((a) => {
                    const selected = prefs.sharing[id] === a || (teen && a === 'friends' && prefs.sharing[id] === 'everyone');
                    return (
                      <Pressable key={a} accessibilityRole="radio" accessibilityLabel={`${title}: ${AUDIENCE[a].label}`} accessibilityState={{ selected }} disabled={!ready || busy} onPress={() => { tap(); choose(id, a); }} style={{
                        flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, minHeight: 40,
                        borderRadius: R.sm, borderWidth: 2, borderColor: selected ? AUDIENCE[a].color : C.line, backgroundColor: selected ? AUDIENCE[a].color : C.bg,
                      }}>
                        <Icon name={AUDIENCE[a].icon} size={14} color={selected ? '#fff' : C.inkSoft} />
                        <Txt v="small" color={selected ? '#fff' : C.inkSoft}>{AUDIENCE[a].label}</Txt>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </Card>
          {stage === 'in' && (
            <>
              <SectionTitle>Blocked runners</SectionTitle>
              <Card style={{ gap: S.sm }}>
                {blocked === null ? <Button title="See blocked runners" icon="ban" color={C.inkSoft} variant="outline" disabled={busy} onPress={() => run(async () => setBlocked(await withPhotos(api.fetchPeople('blocked'))))} />
                  : blocked.length === 0 ? <Txt v="small" color={C.muted}>You haven’t blocked anyone.</Txt>
                    : blocked.map((p) => <PersonRow person={p} key={p.id} right={<Button title="Unblock" size="md" variant="outline" color={C.inkSoft} disabled={busy} onPress={() => run(async () => {
                      await api.unblock(p.id);
                      setBlocked(blocked.filter((person) => person.id !== p.id));
                    })} />} />)}
              </Card>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
