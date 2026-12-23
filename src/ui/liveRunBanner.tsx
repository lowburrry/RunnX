/** Shown wherever a run in progress could be forgotten: tap to go back to it. */
import { router } from 'expo-router';

import { useLiveRun } from '@/state/liveRun';

import { Card, Icon, Txt } from './kit';
import { C, S } from './theme';

export function LiveRunBanner() {
  const { run } = useLiveRun();
  if (!run) return null;
  const going = run.tracker.runningSince !== undefined;
  return (
    <Card color={C.night} border={C.nightSoft} onPress={() => router.push('/record')} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md, marginTop: S.md }}>
      <Icon name={going ? 'radio-button-on' : 'pause-circle'} size={28} color={going ? C.nightBad : C.nightWarn} />
      <Txt v="h3" color="#fff" style={{ flex: 1 }}>{going ? 'Your run is still recording' : run.recovered ? 'We kept your unfinished run' : 'Your run is paused'}</Txt>
      <Icon name="chevron-forward" size={20} color={C.nightMuted} />
    </Card>
  );
}
