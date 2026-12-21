/**
 * Social (version 1): friend streaks and a small league ranked by plan
 * completion, not distance. Community and race reviews come in version 2.
 */
import { View } from 'react-native';

import { useDerived, useStore } from '@/state/store';
import { Screen, StatusBar } from '@/ui/chrome';
import { Flame } from '@/ui/graphics';
import { Button, Card, Icon, Pill, ProgressBar, Rise, SectionTitle, Txt } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';

function Avatar({ name, color, size = 44 }: { name: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: shade(color, 0.2) }}>
      <Txt v="h3" color="#fff" style={{ fontSize: size * 0.4 }}>{name[0]}</Txt>
    </View>
  );
}

export default function Social() {
  const { state } = useStore();
  const d = useDerived();
  const myDone = d.current?.done ?? 0;
  const myGoal = d.current?.week.targetRuns ?? 3;
  const league = [...state.league].sort((a, b) => b.completion - a.completion);
  const PROMOTE = 3;

  return (
    <Screen>
      <StatusBar />
      <Txt v="h1">Social</Txt>
      <Txt v="body" color={C.inkSoft}>Keep each other going. Everyone has their own goal.</Txt>

      <SectionTitle right={<Button title="Add" icon="person-add" size="md" variant="outline" color={C.xp} />}>Friend streaks</SectionTitle>
      <View style={{ gap: S.sm }}>
        {state.friends.map((f, i) => {
          const bothOn = myDone >= myGoal && f.doneThisWeek >= f.goal;
          return (
            <Rise key={f.id} delay={i * 80}>
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                  <View style={{ flexDirection: 'row' }}>
                    <Avatar name={state.runner.name} color={C.brand} />
                    <View style={{ marginLeft: -12 }}>
                      <Avatar name={f.name} color={f.color} />
                    </View>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt v="h3">You & {f.name}</Txt>
                    <Txt v="small" color={C.inkSoft}>{bothOn ? 'Both goals hit this week!' : 'Survives if you both hit your goals'}</Txt>
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Flame size={30} />
                    <Txt v="h3" color={C.flameDeep}>{f.sharedStreak}</Txt>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: S.md, marginTop: S.md }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Txt v="tiny" color={C.muted}>YOU · {myDone}/{myGoal}</Txt>
                    <ProgressBar value={myDone / myGoal} color={C.brand} height={10} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Txt v="tiny" color={C.muted}>{f.name.toUpperCase()} · {f.doneThisWeek}/{f.goal}</Txt>
                    <ProgressBar value={f.doneThisWeek / f.goal} color={f.color} height={10} />
                  </View>
                </View>
                {f.doneThisWeek === 0 && (
                  <View style={{ marginTop: S.md }}>
                    <Button title={`Nudge ${f.name}`} icon="hand-left" size="md" variant="outline" color={f.color} />
                  </View>
                )}
              </Card>
            </Rise>
          );
        })}
      </View>

      <SectionTitle right={<Pill icon="time" text="Ends Sunday" color={C.inkSoft} tint={C.line} />}>Bronze league</SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View style={{ backgroundColor: '#CD7F32', padding: S.lg, flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Icon name="shield" size={36} color="#FFE2C2" />
          <View style={{ flex: 1 }}>
            <Txt v="h3" color="#fff">Ranked by plan completion</Txt>
            <Txt v="small" color="#FFE9D6">3 of 3 beats 5 of 6. Top {PROMOTE} move up.</Txt>
          </View>
        </View>
        {league.map((m, i) => (
          <View key={m.id}>
            {i === PROMOTE && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: S.lg, paddingVertical: 6 }}>
                <View style={{ flex: 1, height: 2, backgroundColor: C.success + '55' }} />
                <Txt v="tiny" color={C.successDark}>PROMOTION ZONE</Txt>
                <View style={{ flex: 1, height: 2, backgroundColor: C.success + '55' }} />
              </View>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingHorizontal: S.lg, paddingVertical: 10, backgroundColor: m.isMe ? C.brandTint : 'transparent' }}>
              <Txt v="h3" color={i < PROMOTE ? C.successDark : C.muted} style={{ width: 22 }}>{i + 1}</Txt>
              <Avatar name={m.name} color={m.color} size={36} />
              <Txt v="h3" style={{ flex: 1, fontFamily: m.isMe ? F.black : F.heavy }}>{m.isMe ? `${m.name} (you)` : m.name}</Txt>
              <Txt v="h3" color={m.completion >= 100 ? C.flameDeep : C.inkSoft}>{m.completion}%</Txt>
            </View>
          </View>
        ))}
      </Card>

      <SectionTitle>Coming next</SectionTitle>
      <Card color={C.night} border={C.nightSoft} style={{ borderRadius: R.lg }}>
        <Pill icon="sparkles" text="Version 2" color="#FFD66B" tint="#3A3560" />
        <Txt v="h2" color="#fff" style={{ marginTop: S.sm }}>Race reviews with the plan attached</Txt>
        <Txt v="small" color="#C9C7E6" style={{ marginTop: 4 }}>
          See exactly how someone trained for their race, missed weeks included, and copy the plan scaled to your level.
        </Txt>
      </Card>
    </Screen>
  );
}
