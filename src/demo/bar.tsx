/** The strip that marks every screen of the demo, and the one place to start it again. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Sheet } from '@/ui/chrome';
import { Button, Icon, Txt } from '@/ui/kit';
import { C, F, S } from '@/ui/theme';

import { startDemo } from './storage';

export function DemoBar() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const start = (as: 'sample' | 'new') => {
    setBusy(true);
    startDemo(as);
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Demo options" hitSlop={{ bottom: 8 }} onPress={() => setOpen(true)}>
        <View style={{ height: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: C.ink }}>
          <Txt v="tiny" color="#fff" style={{ fontFamily: F.black }}>Demo</Txt>
          <Txt v="tiny" color={'#D9D4D1'}>Made-up people and runs</Txt>
          <Icon name="chevron-down" size={12} color={'#D9D4D1'} />
        </View>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="You’re in the demo">
        <View style={{ gap: S.md }}>
          <Txt v="body" color={C.inkSoft}>Try anything. The runner, friends and league are made up, and it all stays in this browser. No emails, notifications or watch syncs are sent.</Txt>
          <Button title="Reset the demo" icon="refresh" disabled={busy} onPress={() => start('sample')} />
          <Txt v="small" color={C.inkSoft}>Back to Alex, with 12 weeks of running. Alex also starts fresh each new day.</Txt>
          <Button title="Start as a new runner" icon="person-add" variant="outline" disabled={busy} onPress={() => start('new')} />
          <Txt v="small" color={C.inkSoft}>Begin with the welcome questions and no runs. Your new runner stays until you reset.</Txt>
        </View>
      </Sheet>
    </>
  );
}
