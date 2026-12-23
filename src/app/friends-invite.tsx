import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { encode } from 'uqr';

import { DEMO } from '@/demo/flag';
import * as api from '@/data/social';
import { appLink, shareText } from '@/lib/share';
import { useSocial } from '@/state/social';
import { CloseButton, Screen } from '@/ui/chrome';
import { Button, Card, Txt } from '@/ui/kit';
import { ErrorText, SocialGate, useAction } from '@/ui/social';
import { C, S } from '@/ui/theme';

function QR({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = encode(text, { ecc: 'M' });
    return { size: qr.size + 8, path: qr.data.flatMap((row, y) => row.flatMap((on, x) => on ? [`M${x + 4},${y + 4}h1v1h-1z`] : [])).join('') };
  }, [text]);
  return <Svg accessibilityLabel="Invite QR code" width={200} height={200} viewBox={`0 0 ${size} ${size}`} style={{ backgroundColor: '#fff' }}><Path d={path} fill="#1F2937" /></Svg>;
}

export default function FriendsInvite() {
  const { stage, prefs } = useSocial();
  const [code, setCode] = useState('');
  const [note, setNote] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (stage !== 'in') return;
    let active = true;
    api.inviteCode().then((value) => { if (active) setCode(value); }).catch((e) => { if (active) setLoadError(e instanceof api.SocialError ? e.message : 'Couldn’t create an invite.'); });
    return () => { active = false; };
  }, [stage]);
  const url = code ? appLink(`/friends-accept?code=${encodeURIComponent(code)}`) : '';
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginVertical: S.md }}>
        <CloseButton icon="arrow-back" onPress={() => router.canGoBack() ? router.back() : router.replace('/social')} />
        <Txt v="h1" style={{ flex: 1 }}>Invite a friend</Txt>
      </View>
      {stage !== 'in' ? <SocialGate stage={stage} opensIn={prefs.opensIn} /> : (
        <Card style={{ alignItems: 'center', gap: S.md }}>
          <Txt v="body" center>Send this only to people you want to follow. If they accept, you’ll follow each other.</Txt>
          {DEMO && <Txt v="small" color={C.inkSoft} center>This is a demo link. It can’t connect you to a real person.</Txt>}
          {!!url && <QR text={url} />}
          {!url && !loadError && <Txt v="small" color={C.muted}>Getting your link…</Txt>}
          <ErrorText>{error ?? loadError}</ErrorText>
          {!!url && (
            <>
              <Button title="Share invite link" icon="share-social" color={C.xp} disabled={busy} onPress={() => run(async () => {
                const status = await shareText(`Join me on RunnX: ${url}`);
                if (status === 'copied') setNote('Invite copied');
              })} />
              <Txt v="small" color={C.inkSoft} center>{url}</Txt>
            </>
          )}
          {!!note && <Txt v="small" color={C.successDark}>{note}</Txt>}
          <Button title={url ? 'Replace this link' : 'Try again'} variant="ghost" size="md" color={C.inkSoft} disabled={busy} onPress={() => run(async () => {
            setCode(await api.inviteCode(!!url));
            setLoadError(null);
            setNote(url ? 'The old link no longer works.' : '');
          })} />
        </Card>
      )}
    </Screen>
  );
}
