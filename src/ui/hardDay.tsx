import { View } from 'react-native';

import type { HardClash } from '@/domain/hardDays';
import { useDerived, useStore } from '@/state/store';

import { Button, Card, Icon, Txt } from './kit';
import { C, S } from './theme';

/** Asks the runner not to run hard two days in a row, says why, and leaves the choice to them. */
export function HardDayCard({ clash, onMove, onKeep }: { clash: HardClash; onMove: () => void; onKeep?: () => void }) {
  const { dispatch } = useStore();
  const { today } = useDerived();
  const { workout } = clash;
  const isToday = workout.date === today;
  return (
    <Card color={C.warnTint} border="#FFE0A3" style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
        <Icon name="bed" size={28} color={C.warn} />
        <Txt v="h2" style={{ flex: 1 }}>{isToday ? 'Please don’t run hard today' : 'Please don’t run hard tomorrow'}</Txt>
      </View>
      <Txt v="body" color={C.inkSoft}>
        You ran hard {isToday ? 'yesterday' : 'today'}, and “{workout.title}” is planned for {isToday ? 'today' : 'tomorrow'}. Your legs need a day or two to repair. Going hard again before that raises your risk of injury and won’t make you fitter.
      </Txt>
      <View style={{ flexDirection: 'row', gap: S.sm }}>
        <Button title="Move it" icon="swap-horizontal" size="md" onPress={onMove} style={{ flex: 1 }} />
        <Button title="Make it easy" icon="leaf" size="md" variant="outline" color={C.successDark} onPress={() => dispatch({ type: 'swap', id: workout.id, to: 'easy' })} style={{ flex: 1 }} />
      </View>
      {onKeep && (
        <View>
          <Button title="Do it anyway" variant="ghost" color={C.inkSoft} onPress={onKeep} />
          <Txt v="small" center color={C.inkSoft}>It will be saved, but it won’t earn XP.</Txt>
        </View>
      )}
    </Card>
  );
}
