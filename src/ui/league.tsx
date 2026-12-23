/** The league, drawn as a running track: each runner has a lane and moves along it as their own week gets done. */
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import * as api from '@/data/social';
import type { League, LeagueRow } from '@/data/social';
import { LEAGUE_RULES, MOVERS, RANKS, RUNS_TO_UNLOCK, rankOf } from '@/domain/league';
import { addDays, prettyDate } from '@/domain/dates';
import { refreshSocial, savePrefs } from '@/state/social';
import { useStore } from '@/state/store';
import { router } from 'expo-router';

import { Sheet } from './chrome';
import { InfoRow } from './compass';
import { Button, Card, Icon, Pill, ProgressBar, SectionTitle, Txt, tap } from './kit';
import { Avatar, ErrorText, InfoButton, SafetySheet, useAction } from './social';
import { C, F, R, S, shade } from './theme';

const TRACK = { lane: '#C9573C', alt: '#BF4F35', line: 'rgba(255,255,255,0.55)' };
const LANE = 52;
const FACE = 36;

/** A race bib in the rank's colour, pinned at the corners. */
export function RankBib({ rank, size = 64, locked }: { rank: number; size?: number; locked?: boolean }) {
  const r = rankOf(rank);
  const color = locked ? C.lineDark : r.color;
  const pin = { position: 'absolute' as const, width: size * 0.07, height: size * 0.07, borderRadius: size, backgroundColor: C.lineDark };
  const edge = size * 0.06;
  return (
    <View accessibilityLabel={`${r.name} rank`} style={{ width: size, height: size * 0.86, borderRadius: size * 0.12, backgroundColor: '#fff', borderWidth: Math.max(1.5, size * 0.035), borderColor: color, overflow: 'hidden' }}>
      <View style={{ height: '26%', backgroundColor: color, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.04 }}>
        {RANKS.map((_, i) => <View key={i} style={{ width: size * 0.055, height: size * 0.055, borderRadius: size, backgroundColor: i <= rank && !locked ? '#fff' : 'rgba(255,255,255,0.35)' }} />)}
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={locked ? 'lock-closed' : r.icon} size={size * 0.4} color={color} />
      </View>
      <View style={[pin, { left: edge, bottom: edge }]} />
      <View style={[pin, { right: edge, bottom: edge }]} />
    </View>
  );
}

export function LeagueSection({ league, days, seenResult, open }: { league: League | null; days: number; seenResult?: string; open: boolean }) {
  const [info, setInfo] = useState(false);
  const joined = !!league?.joined;
  const rank = rankOf(league?.rank ?? 0);
  return (
    <>
      <SectionTitle right={<InfoButton label="How the league works" onPress={() => setInfo(true)} />}>League</SectionTitle>
      {joined ? (
        <>
          {league.last && league.last.week !== seenResult && <LastWeek last={league.last} />}
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.lg, backgroundColor: rank.tint }}>
              <RankBib rank={league.rank} size={62} />
              <View style={{ flex: 1 }}>
                <Txt v="h2" color={shade(rank.color, 0.1)}>{rank.name}</Txt>
                <Txt v="small" color={C.inkSoft}>{rank.line}</Txt>
              </View>
              {league.week && <Pill icon="time" text={`Ends ${prettyDate(addDays(league.week, 6))}`} color={C.inkSoft} tint="#fff" />}
            </View>
            {!league.away && league.rows?.length ? <Track rows={league.rows} /> : (
              <View style={{ padding: S.lg }}>
                <Txt v="body" color={C.inkSoft}>You’re sitting this one out. Your rank waits until you’re back.</Txt>
              </View>
            )}
          </Card>
          {!league.away && !!league.rows?.length && <Outlook rows={league.rows} rank={league.rank} />}
        </>
      ) : <Locked days={Math.max(days, league?.days ?? 0)} open={open} rank={league?.rank ?? 0} />}
      <LeagueInfo visible={info} rank={league?.rank ?? 0} joined={joined} onClose={() => setInfo(false)} />
    </>
  );
}

/** Before joining: three lanes to fill, and no pretend rivals. */
function Locked({ days, open, rank }: { days: number; open: boolean; rank: number }) {
  const { dispatch } = useStore();
  const { busy, error, run } = useAction();
  const left = Math.max(0, RUNS_TO_UNLOCK - days);
  const join = () =>
    run(async () => {
      await api.joinLeague();
      await refreshSocial(true);
      dispatch({ type: 'completeQuest', id: 'league' });
    });
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={{ backgroundColor: TRACK.lane, padding: S.lg, gap: S.sm }}>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          {Array.from({ length: RUNS_TO_UNLOCK }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 58, borderRadius: R.md, borderWidth: 3, borderColor: i < days ? '#fff' : TRACK.line, borderStyle: i < days ? 'solid' : 'dashed', backgroundColor: i < days ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {i < days ? <Icon name="checkmark" size={28} color={TRACK.lane} /> : <Txt v="h2" color="#fff">{i + 1}</Txt>}
            </View>
          ))}
        </View>
      </View>
      <View style={{ padding: S.lg, gap: S.sm }}>
        <Txt v="h3">{left === 0 ? 'The league is open to you' : left === 1 ? 'One more run opens the league' : days === 0 ? 'Three runs open the league' : `${days} of ${RUNS_TO_UNLOCK} runs done`}</Txt>
        <Txt v="small" color={C.inkSoft}>
          {left === 0
            ? 'About 10 runners, each on their own plan. They’ll see how much of your week is done. If your profile is private, people who don’t know you only see your first letter.'
            : 'Any three runs on different days. After that you can join a small pack where everyone runs their own plan. No rush.'}
        </Txt>
        {left === 0 && open && (
          <>
            <ErrorText>{error}</ErrorText>
            <Button title={busy ? 'Finding your pack…' : 'Join the league'} icon="flag" color={rankOf(rank).color} disabled={busy} onPress={join} style={{ marginTop: S.xs }} />
            <Txt v="tiny" color={C.muted} center>Up to you. You can leave whenever you like.</Txt>
          </>
        )}
      </View>
    </Card>
  );
}

function Track({ rows }: { rows: LeagueRow[] }) {
  const [menu, setMenu] = useState<LeagueRow | null>(null);
  const done = rows.filter((r) => r.kept);
  const going = rows.filter((r) => !r.kept);
  return (
    <View style={{ backgroundColor: TRACK.lane }}>
      <TrackLabel text="Recorded runs for league place" />
      {done.length > 0 && <TrackLabel text="Week kept" />}
      {done.map((r, i) => <Lane key={r.id} row={r} i={i} onMenu={() => setMenu(r)} />)}
      {going.length > 0 && <TrackLabel text={done.length ? 'Still on the way' : 'Everyone’s on the way'} />}
      {going.map((r, i) => <Lane key={r.id} row={r} i={done.length + i} onMenu={() => setMenu(r)} />)}
      {rows.length < 4 && <Txt v="small" color="#FFE4DA" center style={{ padding: S.md }}>A small pack for now. It grows as more runners join.</Txt>}
      <SafetySheet person={menu} onClose={() => setMenu(null)} />
    </View>
  );
}

const TrackLabel = ({ text }: { text: string }) => (
  <Txt v="label" color="#FFE4DA" style={{ paddingHorizontal: S.lg, paddingTop: S.md, paddingBottom: 6, fontSize: 12 }}>{text}</Txt>
);

function Lane({ row, i, onMenu }: { row: LeagueRow; i: number; onMenu: () => void }) {
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const share = Math.min(1, row.done / row.target);
  const p = useSharedValue(still ? share : 0);
  useEffect(() => {
    p.set(still ? share : withDelay(120 + i * 60, withTiming(share, { duration: 800, easing: Easing.out(Easing.cubic) })));
  }, [i, p, share, still]);
  const room = Math.max(0, width - FACE);
  const runner = useAnimatedStyle(() => ({ transform: [{ translateX: p.value * room }] }));
  const nameLeft = share > 0.5;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: LANE, backgroundColor: row.me ? shade(TRACK.lane, 0.22) : i % 2 ? TRACK.alt : TRACK.lane, borderTopWidth: 2, borderTopColor: TRACK.line, paddingLeft: S.sm }}>
      <Txt v="h3" center color="#fff" style={{ width: 26, fontFamily: F.black, opacity: row.kept ? 1 : 0 }}>{row.place}</Txt>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${row.me ? 'You' : row.name}, ${row.done} of ${row.target} runs${row.kept ? `, place ${row.place}` : ''}`}
        onPress={() => { tap(); router.push(row.me ? '/profile' : { pathname: '/runner/[id]', params: { id: row.id } }); }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flex: 1, height: LANE, justifyContent: 'center' }}>
        <View style={{ position: 'absolute', left: nameLeft ? 4 : FACE + room * share + 10, right: nameLeft ? room * (1 - share) + FACE + 10 : 4 }}>
          <Txt v="h3" color="#fff" numberOfLines={1} style={{ fontSize: 15, textAlign: nameLeft ? 'right' : 'left' }}>{row.me ? 'You' : row.name}</Txt>
        </View>
        <Animated.View style={[{ width: FACE }, runner]}>
          <Avatar name={row.name} color={row.color} photo={row.photo} size={FACE} ring="#fff" />
        </Animated.View>
      </Pressable>
      <FinishLine />
      <Txt v="tiny" center color="#fff" style={{ width: 34, fontSize: 13 }}>{row.done}/{row.target}</Txt>
      {row.me ? <View style={{ width: 30 }} /> : (
        <Pressable accessibilityRole="button" accessibilityLabel={`Report or block ${row.name}`} hitSlop={6} onPress={() => { tap(); onMenu(); }} style={{ width: 30, height: LANE, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="ellipsis-vertical" size={16} color="#FFE4DA" />
        </Pressable>
      )}
    </View>
  );
}

const FinishLine = () => (
  <View style={{ width: 10, height: LANE - 2, marginLeft: 6, flexDirection: 'row', flexWrap: 'wrap' }}>
    {Array.from({ length: 20 }, (_, i) => <View key={i} style={{ width: 5, height: 5, backgroundColor: (i + Math.floor(i / 2)) % 2 ? '#fff' : '#1F2937' }} />)}
  </View>
);

/** Where this week would leave the runner, in one line. */
function Outlook({ rows, rank }: { rows: LeagueRow[]; rank: number }) {
  const me = rows.find((r) => r.me);
  if (!me) return null;
  const [icon, color, text] = me.kept
    ? me.done >= me.target && me.place <= MOVERS && rank < RANKS.length - 1
      ? ['arrow-up-circle', C.successDark, `Week kept. Stay in the top ${MOVERS} and you move up to ${rankOf(rank + 1).name}.`]
      : ['shield-checkmark', '#0284C7', 'Week kept, so your rank is safe.']
    : ['walk', C.inkSoft, `Reach your own goal to keep your week${rank > 0 ? ' and your rank' : ''}.`];
  return (
    <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center', paddingHorizontal: S.xs, paddingTop: S.md }}>
      <Icon name={icon} size={22} color={color} />
      <Txt v="small" color={color} style={{ flex: 1, fontFamily: F.bold }}>{text}</Txt>
    </View>
  );
}

function LastWeek({ last }: { last: NonNullable<League['last']> }) {
  const rank = rankOf(last.rank);
  const text = {
    up: `You moved up to ${rank.name}!`,
    down: `You’re in ${rank.name} this week. One full week can take you back up.`,
    stay: last.place ? `You finished in place ${last.place} and stay in ${rank.name}.` : `You stay in ${rank.name}.`,
    away: `You sat last week out. Your rank waited for you.`,
  }[last.result];
  return (
    <Card color={rank.tint} border={rank.color + '55'} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, marginBottom: S.md }}>
      <RankBib rank={last.rank} size={48} />
      <View style={{ flex: 1 }}>
        <Txt v="tiny" color={C.inkSoft} style={{ fontSize: 12 }}>Last week</Txt>
        <Txt v="h3" color={shade(rank.color, 0.15)}>{text}</Txt>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={() => { tap(); savePrefs({ seenResult: last.week }); }}>
        <Icon name="close" size={22} color={C.muted} />
      </Pressable>
    </Card>
  );
}

function LeagueInfo({ visible, rank, joined, onClose }: { visible: boolean; rank: number; joined: boolean; onClose: () => void }) {
  const { busy, error, run } = useAction();
  const { height } = useWindowDimensions();
  return (
    <Sheet visible={visible} onClose={onClose} title="How the league works">
      <ScrollView style={{ maxHeight: height * 0.65 }} contentContainerStyle={{ gap: S.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {RANKS.map((r, i) => (
            <View key={r.name} style={{ alignItems: 'center', gap: 4, width: '16.6%' }}>
              <RankBib rank={i} size={42} locked={i > rank} />
              <Txt v="tiny" center color={i === rank && joined ? r.color : C.muted} style={{ fontSize: 9, lineHeight: 12 }}>{r.name}</Txt>
            </View>
          ))}
        </View>
        <ProgressBar value={joined ? (rank + 1) / RANKS.length : 0} color={rankOf(rank).color} height={8} />
        {LEAGUE_RULES.map((r) => <InfoRow key={r.title} icon={r.icon} title={r.title} text={r.body} color={TRACK.lane} />)}
        {joined && (
          <>
            <ErrorText>{error}</ErrorText>
            <Button title="Leave the league" variant="ghost" color={C.muted} disabled={busy} onPress={() => run(async () => { await api.leaveLeague(); await refreshSocial(true); }).then((ok) => ok && onClose())} />
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}
