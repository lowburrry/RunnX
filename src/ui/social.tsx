/** Pieces shared by the profile, friends and league screens. */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, TextInput, View, useWindowDimensions, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { DEMO } from '@/demo/flag';
import * as api from '@/data/social';
import type { ListedPerson, Person, ReportReason } from '@/data/social';
import { refreshSocial, usePhotoLink, type SocialStage } from '@/state/social';

import { Sheet } from './chrome';
import { Button, Card, Icon, OptionCard, Txt, tap } from './kit';
import { C, F, R, S, shade } from './theme';

const FACE_COLORS = ['#FF6B2C', '#3B82F6', '#22C55E', '#6C5CE7', '#DB2777', '#0EA5A4', '#F59E0B'];

/** A photo, or the first letter on a colour until there is one. */
export function Avatar({ name, color, photo, size = 44, ring }: { name: string; color?: string; photo?: string | null; size?: number; ring?: string }) {
  const uri = usePhotoLink(photo);
  const bg = color && color !== FACE_COLORS[0] ? color : FACE_COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % FACE_COLORS.length];
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: ring ? Math.max(2, size * 0.05) : 0, borderColor: ring }}>
      {uri ? (
        <Image source={{ uri }} accessibilityLabel={`Photo of ${name}`} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
      ) : (
        <Txt color="#fff" style={{ fontFamily: F.black, fontSize: size * 0.42, lineHeight: size * 0.56 }}>{([...name][0] ?? '?').toUpperCase()}</Txt>
      )}
    </View>
  );
}

/** Runs one request at a time and keeps the message if it fails. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (e) {
      setError(e instanceof api.SocialError ? e.message : 'Something went wrong. Try again.');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function ErrorText({ children }: { children: string | null }) {
  return children ? <Txt v="small" color={C.danger} style={{ fontFamily: F.bold }}>{children}</Txt> : null;
}

export function Field(props: TextInputProps & { label?: string; style?: StyleProp<ViewStyle> }) {
  const { label, style, ...input } = props;
  return (
    <View style={[{ gap: 6 }, style]}>
      {label && <Txt v="h3" style={{ fontSize: 15 }}>{label}</Txt>}
      <TextInput
        accessibilityLabel={label ?? input.placeholder}
        placeholderTextColor={C.muted}
        autoCorrect={false}
        {...input}
        style={{ fontFamily: F.bold, fontSize: 17, color: C.ink, backgroundColor: '#fff', borderWidth: 2, borderBottomWidth: 4, borderColor: C.line, borderRadius: R.md, paddingHorizontal: S.lg, paddingVertical: 12, minWidth: 0 }}
      />
    </View>
  );
}

export function InfoButton({ label, onPress, color = C.muted }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={() => { tap(); onPress(); }}>
      <Icon name="information-circle-outline" size={22} color={color} />
    </Pressable>
  );
}

const FOLLOW_LABEL = (p: Pick<ListedPerson, 'iFollow' | 'followsMe'>) =>
  p.iFollow === 'yes' ? (p.followsMe ? 'Friends' : 'Following') : p.iFollow === 'asked' ? 'Asked' : p.followsMe ? 'Follow back' : 'Follow';

/** Follow, or stop following. Following each other makes you friends. */
export function FollowButton({ person, size = 'md', onChange }: { person: Pick<ListedPerson, 'id' | 'iFollow' | 'followsMe'>; size?: 'md' | 'lg'; onChange?: (state: api.FollowState) => void }) {
  const [state, setState] = useState(person.iFollow);
  const [from, setFrom] = useState(person.iFollow);
  const { busy, error, run } = useAction();
  if (from !== person.iFollow) {
    setFrom(person.iFollow);
    setState(person.iFollow);
  }
  const on = state !== 'no';
  const press = () =>
    run(async () => {
      let next: api.FollowState = 'no';
      if (on) await api.unfollow(person.id);
      else next = await api.follow(person.id);
      setState(next);
      onChange?.(next);
      refreshSocial(true);
    });
  return (
    <View style={{ gap: 4 }}>
      <Button
        title={FOLLOW_LABEL({ ...person, iFollow: state })}
        icon={state === 'yes' ? (person.followsMe ? 'people' : 'checkmark') : state === 'asked' ? 'time' : 'person-add'}
        size={size}
        variant={on ? 'outline' : 'solid'}
        color={on ? C.inkSoft : C.xp}
        disabled={busy}
        onPress={press}
      />
      <ErrorText>{error}</ErrorText>
    </View>
  );
}

export function PersonRow({ person, sub, right }: { person: Person; sub?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: 10 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${person.name}’s profile`} onPress={() => { tap(); router.push({ pathname: '/runner/[id]', params: { id: person.id } }); }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        <Avatar name={person.name} color={person.color} photo={person.photo} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" numberOfLines={1}>{person.name}</Txt>
          <Txt v="small" color={C.muted} numberOfLines={1}>{sub ?? (person.username ? `@${person.username}` : 'Private profile')}</Txt>
        </View>
      </Pressable>
      {right}
    </View>
  );
}

const REASONS: { id: ReportReason; title: string; icon: string }[] = [
  { id: 'photo', title: 'The photo isn’t okay', icon: 'image' },
  { id: 'name', title: 'The name isn’t okay', icon: 'text' },
  { id: 'harassment', title: 'They’re bothering me or someone else', icon: 'hand-left' },
  { id: 'off-topic', title: 'It isn’t about running', icon: 'megaphone' },
  { id: 'pretending', title: 'They’re pretending to be someone else', icon: 'person' },
  { id: 'cheating', title: 'Their runs don’t look real', icon: 'speedometer' },
  { id: 'safety', title: 'I’m worried about someone’s safety', icon: 'heart' },
];

/** Report and block, from any profile or league row. */
export function SafetySheet({ person, onClose, onBlocked, extra }: { person: Person | null; onClose: () => void; onBlocked?: () => void; extra?: ReactNode }) {
  const [step, setStep] = useState<'menu' | 'report' | 'block' | 'sent'>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const { height } = useWindowDimensions();
  const { busy, error, run } = useAction();
  const close = () => {
    onClose();
    setStep('menu');
    setReason(null);
    setNote('');
  };
  if (!person) return null;
  const block = () =>
    run(async () => {
      await api.block(person.id);
      await refreshSocial(true);
    }).then((ok) => {
      if (!ok) return;
      close();
      onBlocked?.();
    });
  const title = { menu: person.name, report: 'What’s wrong?', block: `Block ${person.name}?`, sent: 'Thank you' }[step];
  return (
    <Sheet visible onClose={close} title={title}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: height * 0.63 }} contentContainerStyle={{ gap: S.sm }}>
        {step === 'menu' && (
          <>
            {extra}
            <Button title="Report" icon="flag" variant="outline" color={C.inkSoft} onPress={() => setStep('report')} />
            <Button title="Block" icon="ban" variant="outline" color={C.danger} onPress={() => setStep('block')} />
          </>
        )}
        {step === 'report' && (
          <>
            {REASONS.map((r) => <OptionCard key={r.id} compact title={r.title} icon={r.icon} color={C.xp} selected={reason === r.id} onPress={() => setReason(r.id)} />)}
            {reason && <Field value={note} onChangeText={setNote} maxLength={300} placeholder="Anything to add? (optional)" />}
            <ErrorText>{error}</ErrorText>
            <Button title={busy ? 'Sending…' : 'Send report'} disabled={!reason || busy} color={C.xp} onPress={() => run(() => api.report(person.id, reason!, note)).then((ok) => ok && setStep('sent'))} />
          </>
        )}
        {step === 'sent' && (
          <>
            <Txt v="body" color={C.inkSoft}>{DEMO ? 'This is a demo, so no one was reported. In the real app, your report goes to RunnX' : 'Your report is in'} and {person.name} won’t know it was you. You can also block them so you don’t see each other.</Txt>
            <Button title="Block them too" icon="ban" variant="outline" color={C.danger} disabled={busy} onPress={block} />
            <ErrorText>{error}</ErrorText>
            <Button title="Done" color={C.success} onPress={close} />
          </>
        )}
        {step === 'block' && (
          <>
            <Txt v="body" color={C.inkSoft}>You won’t see each other anywhere in RunnX, and you’ll stop following each other. They aren’t told. You can undo this in What others see.</Txt>
            <ErrorText>{error}</ErrorText>
            <Button title={busy ? 'One moment…' : 'Block'} color={C.danger} disabled={busy} onPress={block} />
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

export function SwitchTrack({ value }: { value: boolean }) {
  return (
    <View style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? C.success : C.lineDark, alignItems: value ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} />
    </View>
  );
}

export function SwitchRow({ title, sub, icon, value, onChange, locked }: { title: string; sub: string; icon: string; value: boolean; onChange: (on: boolean) => void; locked?: boolean }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: value, disabled: locked }} disabled={locked} onPress={() => { tap(); onChange(!value); }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md, opacity: locked ? 0.55 : 1 }}>
        <IconTile icon={icon} />
        <View style={{ flex: 1 }}>
          <Txt v="h3" style={{ fontSize: 16 }}>{title}</Txt>
          <Txt v="small" color={C.inkSoft}>{sub}</Txt>
        </View>
        {locked ? <Icon name="lock-closed" size={20} color={C.muted} /> : <SwitchTrack value={value} />}
      </View>
    </Pressable>
  );
}

export function IconTile({ icon, color = C.inkSoft, tint = C.bg }: { icon: string; color?: string; tint?: string }) {
  return (
    <View style={{ width: 38, height: 38, borderRadius: R.chip, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={20} color={color} />
    </View>
  );
}

const GATE: Partial<Record<SocialStage, { icon: string; title: string; body: string; cta?: string; href?: '/account' | '/friends-join' }>> = {
  account: { icon: 'people', title: 'Better with friends', body: 'With a free account you can add friends, build streaks together and join the league. Your runs get backed up too.', cta: 'Create an account', href: '/account' },
  join: { icon: 'people', title: 'Set up your profile', body: 'Pick a username and choose what others see. Then add friends and join the league.', cta: 'Set up my profile', href: '/friends-join' },
  off: { icon: 'cloud-offline', title: 'Friends need the online version', body: 'This copy of RunnX works on this device only. Everything else is yours to use.' },
  soon: { icon: 'construct', title: 'Friends are nearly ready', body: 'We’re switching this on soon. Your runs already count, so you won’t miss anything.' },
  offline: { icon: 'cloud-offline', title: 'Can’t reach RunnX right now', body: 'Your runs are safe on this device. Friends and the league come back when you’re online.', cta: 'Try again' },
  suspended: { icon: 'pause-circle', title: 'Your social profile is paused', body: 'Someone is looking into a report. Your runs, plan and streak carry on as normal.' },
};

/** Says what's needed before friends and leagues work, or that they can't yet. */
export function SocialGate({ stage, opensIn }: { stage: SocialStage; opensIn?: number }) {
  const gate = opensIn && opensIn > new Date().getFullYear()
    ? { icon: 'happy', title: 'Friends open when you’re older', body: 'For now, enjoy your streak, your plan and your badges. They’re all yours, and they’ll be waiting when friends open up.' }
    : GATE[stage];
  if (!gate) return null;
  return (
    <Card color={C.xpTint} border="#D6D0FF" style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <View style={{ width: 54, height: 54, borderRadius: R.block, backgroundColor: C.xp, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 4, borderBottomColor: shade(C.xp, 0.25) }}>
          <Icon name={gate.icon} size={28} color="#fff" />
        </View>
        <Txt v="h2" style={{ flex: 1 }}>{gate.title}</Txt>
      </View>
      <Txt v="body" color={C.inkSoft}>{gate.body}</Txt>
      {'cta' in gate && gate.cta && <Button title={gate.cta} color={C.xp} onPress={() => (gate.href ? router.push(gate.href) : refreshSocial(true))} />}
    </Card>
  );
}
