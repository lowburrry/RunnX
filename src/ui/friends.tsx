import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import * as api from '@/data/social';
import type { Friend, Home } from '@/data/social';
import { refreshSocial } from '@/state/social';
import { useDerived, useStore } from '@/state/store';

import { Sheet } from './chrome';
import { Flame } from './graphics';
import { Button, Card, OptionCard, ProgressBar, SectionTitle, Txt } from './kit';
import { Avatar, ErrorText, FollowButton, PersonRow, useAction } from './social';
import { C, S } from './theme';

export function FriendStreaks({ friends, own }: { friends: Friend[]; own: { name: string; photo?: string | null; color?: string } }) {
  const d = useDerived();
  const { state, dispatch } = useStore();
  const pending = state.quests.some((q) => q.id === 'friend' && q.progress < q.goal);
  const hasFriend = friends.length > 0;
  useEffect(() => {
    if (hasFriend && pending) dispatch({ type: 'completeQuest', id: 'friend' });
  }, [dispatch, hasFriend, pending]);
  if (!friends.length) return null;
  return (
    <>
      <SectionTitle right={<Button title="Add" icon="person-add" size="md" variant="outline" color={C.xp} onPress={() => router.push('/friends')} />}>Friend streaks</SectionTitle>
      <View style={{ gap: S.sm }}>
        {friends.map((f) => {
          const mine = d.current?.week.targetRuns ?? 1;
          const done = Math.min(mine, d.current?.done ?? 0);
          const theirs = f.done == null || f.target == null ? null : Math.min(f.target, f.done);
          return (
            <Card key={f.id} style={{ gap: S.sm }}>
              <PersonRow person={f} sub={theirs !== null && done >= mine && theirs >= (f.target ?? 1) ? 'You both kept the week!' : 'Keep your own weeks, together'} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Flame size={26} lit={!!f.together} /><Txt v="h3">{f.together ?? 0}</Txt></View>} />
              <View style={{ flexDirection: 'row', gap: S.md }}>
                <Meter name="You" color={own.color ?? C.brand} done={done} goal={mine} />
                {theirs !== null && <Meter name={f.name} color={C.xp} done={theirs} goal={f.target!} />}
              </View>
              <NudgeButton person={f} />
            </Card>
          );
        })}
      </View>
    </>
  );
}

function Meter({ name, color, done, goal }: { name: string; color: string; done: number; goal: number }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Txt v="tiny" numberOfLines={1} color={C.muted}>{name} · {done}/{goal}</Txt>
      <ProgressBar value={done / Math.max(1, goal)} color={color} height={9} />
    </View>
  );
}

export function NudgeButton({ person }: { person: Pick<Friend, 'id' | 'name' | 'nudged'> }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  return (
    <>
      <Button title={sent || person.nudged ? 'Nudge sent' : 'Send a nudge'} icon="hand-left" color={C.xp} size="md" variant="outline" disabled={sent || person.nudged} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={`A nudge for ${person.name}`}>
        <View style={{ gap: S.sm }}>
          {api.NUDGES.map((n) => <OptionCard key={n.id} title={n.text} icon={n.icon} color={C.xp} compact selected={false} onPress={() => {
            if (busy) return;
            run(async () => {
              await api.nudge(person.id, n.id);
              setSent(true);
              setOpen(false);
            });
          }} />)}
          <ErrorText>{error}</ErrorText>
        </View>
      </Sheet>
    </>
  );
}

export function Suggestions({ people }: { people: Home['suggestions'] }) {
  if (!people.length) return null;
  return (
    <>
      <SectionTitle>People you may know</SectionTitle>
      <Card>
        {people.map((p) => <PersonRow key={p.id} person={p} sub={p.followsMe ? 'Follows you' : `${p.mutual} friend${p.mutual === 1 ? '' : 's'} in common`} right={<FollowButton person={{ ...p, iFollow: 'no' }} />} />)}
      </Card>
    </>
  );
}

export function FriendInbox({ home }: { home: Home }) {
  const { busy, error, run } = useAction();
  if (!home.nudges.length && !home.requests.length) return null;
  return (
    <>
      <SectionTitle>For you</SectionTitle>
      <Card style={{ gap: S.md }}>
        {home.requests.map((p) => (
          <View key={p.id} style={{ gap: S.sm }}>
            <PersonRow person={p} sub="Asked to follow you" />
            <View style={{ flexDirection: 'row', gap: S.sm, flexWrap: 'wrap' }}>
              <Button title="Accept request" size="md" color={C.xp} disabled={busy} onPress={() => run(async () => { await api.acceptRequest(p.id); await refreshSocial(true); })} />
              <Button title="Decline" size="md" variant="outline" color={C.inkSoft} disabled={busy} onPress={() => run(async () => { await api.removeFollower(p.id); await refreshSocial(true); })} />
            </View>
          </View>
        ))}
        {home.nudges.map((p, i) => (
          <View key={`${p.id}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
            <Avatar name={p.name} photo={p.photo} color={p.color} size={36} />
            <View style={{ flex: 1 }}>
              <Txt v="h3">{p.name}</Txt>
              <Txt v="small" color={C.inkSoft}>{api.NUDGES.find((n) => n.id === p.message)?.text}</Txt>
            </View>
          </View>
        ))}
        {!!home.nudges.length && <Button title="Mark nudges as read" size="md" variant="outline" color={C.inkSoft} disabled={busy} onPress={() => run(async () => { await api.nudgesSeen(); await refreshSocial(true); })} />}
        <ErrorText>{error}</ErrorText>
      </Card>
    </>
  );
}
