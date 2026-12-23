/**
 * One finished run: the route as a line, pace, climb, splits, how each step
 * went against the plan, and a picture to share.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, Switch, View } from 'react-native';

import { deleteRoute, loadRoute, type RouteData } from '@/data/routes';
import { CATALOG, expandSteps, formatRange } from '@/domain/catalog';
import { DAY_LONG, prettyDate, weekday } from '@/domain/dates';
import { completionOf } from '@/domain/habitEngine';
import { formatDuration, paceFor } from '@/domain/raceReview';
import { amountText, repOf, stepMetres, stepMs } from '@/domain/recorder';
import { heightCurve, paceCurve } from '@/domain/runCharts';
import type { FinishedRun, PlannedWorkout } from '@/domain/types';
import { drawCard, shareCard, type Picture, type ShareCard } from '@/lib/shareCard';
import { useStore } from '@/state/store';
import { PageHeader, Screen, Sheet } from '@/ui/chrome';
import { Stat } from '@/ui/graphics';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { stepColor } from '@/ui/recordViews';
import { CurveChart, RouteLine } from '@/ui/runCharts';
import { C, F, R, S, TABULAR } from '@/ui/theme';

const WEB = Platform.OS === 'web';
const EFFORT = ['', 'very easy', 'easy', 'steady', 'hard', 'all out'];
const SOURCE = {
  app: { icon: 'locate', text: 'Recorded with RunnX' },
  manual: { icon: 'create', text: 'Logged by hand' },
  watch: { icon: 'watch', text: 'From your watch' },
};

/** Seconds spent running. Standing at a crossing on an easy run isn't in it. */
const movingSec = (run: FinishedRun) => (run.movingMin ?? run.durationMin) * 60;

export default function RunDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useStore();
  const run = state.runs.find((r) => r.id === id);
  const planned = state.plan?.workouts.find((w) => w.id === run?.plannedWorkoutId);
  // undefined while it loads
  const [route, setRoute] = useState<RouteData | null | undefined>(undefined);
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    loadRoute(id).then(setRoute);
  }, [id]);

  if (!run) {
    return (
      <Screen>
        <PageHeader title="Run" />
        <Txt v="body" color={C.inkSoft}>This run isn’t in your log any more.</Txt>
      </Screen>
    );
  }
  if (route === undefined) return <Screen>{null}</Screen>;

  const title = planned?.title ?? (run.isRace ? 'Race' : run.kind ? CATALOG[run.kind].label : 'Run');
  const color = planned ? CATALOG[planned.type].color : C.brand;
  const moving = movingSec(run);
  const stood = run.durationMin * 60 - moving;
  const pace = paceCurve(run, route);
  const height = heightCurve(route);
  const started = run.startedAt ? `, ${new Date(run.startedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}` : '';

  return (
    <Screen contentStyle={{ gap: S.md }}>
      <PageHeader title={title} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        <Pill icon="calendar" text={`${DAY_LONG[weekday(run.date)]} ${prettyDate(run.date)}${started}`} color={C.inkSoft} tint="#fff" />
        <Pill {...SOURCE[run.source]} color={C.inkSoft} tint="#fff" />
      </View>

      <Rise>
        <Card style={{ gap: S.lg }}>
          <View style={{ flexDirection: 'row' }}>
            <Stat value={run.distanceKm ? run.distanceKm.toFixed(2) : '–'} label="KM" color={color} />
            <Stat value={formatDuration(moving)} label={stood > 5 ? 'MOVING' : 'TIME'} />
            <Stat value={run.distanceKm ? formatDuration(moving / run.distanceKm) : '–'} label="PER KM" />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, justifyContent: 'center' }}>
            <Pill icon="star" text={`+${run.xp} XP`} color={C.xp} tint={C.xpTint} />
            {stood > 5 && <Pill icon="time" text={`${formatDuration(run.durationMin * 60)} with stops`} color={C.inkSoft} tint={C.bg} />}
            {run.elevationGainM !== undefined && <Pill icon="trending-up" text={`${run.elevationGainM} m up${run.elevationLossM === undefined ? '' : `, ${run.elevationLossM} m down`}`} color={C.inkSoft} tint={C.bg} />}
            {!!run.avgHr && <Pill icon="heart" text={`${run.avgHr} bpm`} color="#E11D48" tint="#FDEAF0" />}
            {!!run.effort && <Pill icon="happy" text={`Felt ${EFFORT[run.effort]}`} color={C.inkSoft} tint={C.bg} />}
          </View>
        </Card>
      </Rise>

      {planned && <AgainstPlan run={run} planned={planned} />}
      {run.distanceKm > 0 && <Button title="Share this run" icon="share-social" color={C.xp} onPress={() => setSharing(true)} />}

      {route && route.lines.length > 0 ? (
        <Card style={{ gap: S.md }}>
          <Heading title="Route" info="This line is drawn on your phone and stored only here. It is never uploaded, so it won’t show on your other devices." />
          <RouteLine route={route} color={color} />
          {route.gapM > 50 && <Txt v="small" color={C.inkSoft}>GPS dropped out for part of this run. About {(route.gapM / 1000).toFixed(2)} km is a straight-line guess.</Txt>}
          <RemoveRoute onRemove={() => { deleteRoute(run.id).then(() => setRoute(null)); }} />
        </Card>
      ) : run.hasRoute ? (
        <Card style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
          <Icon name="phone-portrait" size={22} color={C.muted} />
          <Txt v="small" color={C.inkSoft} style={{ flex: 1 }}>There’s no route on this device. Routes stay on the phone that recorded them, unless you delete them.</Txt>
        </Card>
      ) : null}

      {pace.length > 1 && (
        <Card style={{ gap: S.md }}>
          <Heading title="Pace" info="Higher means faster. The dashed line is your average. Little bumps are often GPS, not you." />
          <CurveChart points={pace} color={color} minSpan={60} upsideDown average={moving / run.distanceKm} format={formatDuration} />
        </Card>
      )}
      {height.length > 1 && (
        <Card style={{ gap: S.md }}>
          <Heading title="Height" info="Metres above sea level, from your phone. It only shows when the phone measured height precisely for nearly the whole run." />
          <CurveChart points={height} color="#0EA5E9" minSpan={20} format={(n) => `${Math.round(n)} m`} height={100} />
        </Card>
      )}

      {run.steps && run.steps.length > 1 && <StepResults run={run} planned={planned} />}
      {run.splits && run.splits.length > 0 && <Splits splits={run.splits} color={color} />}
      {run.notes && (
        <Card style={{ gap: 4 }}>
          <Txt v="h3">Notes</Txt>
          <Txt v="body" color={C.inkSoft}>{run.notes}</Txt>
        </Card>
      )}
      {sharing && <ShareSheet run={run} title={title} color={color} route={route} onClose={() => setSharing(false)} />}
    </Screen>
  );
}

function Heading({ title, info }: { title: string; info: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: S.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt v="h3">{title}</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel={`About ${title.toLowerCase()}`} hitSlop={12} onPress={() => { tap(); setOpen(!open); }}>
          <Icon name={open ? 'close-circle-outline' : 'information-circle-outline'} size={20} color={C.muted} />
        </Pressable>
      </View>
      {open && <Txt v="small" color={C.inkSoft}>{info}</Txt>}
    </View>
  );
}

function RemoveRoute({ onRemove }: { onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return <Button title={sure ? 'Tap again to delete the route' : 'Delete route'} variant="ghost" color={C.muted} onPress={() => (sure ? onRemove() : setSure(true))} style={{ paddingVertical: 2 }} />;
}

function AgainstPlan({ run, planned }: { run: FinishedRun; planned: PlannedWorkout }) {
  const full = completionOf(planned, run) >= 1;
  return (
    <Card color={full ? C.successTint : C.warnTint} border={full ? '#BBF0CF' : '#FCD9A0'} onPress={() => router.push(`/workout/${planned.id}`)} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
      <Icon name={full ? 'checkmark-circle' : 'footsteps'} size={24} color={full ? C.success : C.warn} />
      <View style={{ flex: 1 }}>
        <Txt v="h3">{full ? 'You did what you planned' : 'Part of the plan, done'}</Txt>
        <Txt v="small" color={C.inkSoft}>Planned: {planned.title}, {formatRange(planned.range)}</Txt>
      </View>
      <Icon name="chevron-forward" size={18} color={C.muted} />
    </Card>
  );
}

function StepResults({ run, planned }: { run: FinishedRun; planned?: PlannedWorkout }) {
  const plan = planned ? expandSteps(planned.steps) : [];
  return (
    <>
      <SectionTitle>Steps</SectionTitle>
      <View style={{ gap: S.sm }}>
        {run.steps!.map((s, i) => {
          const want = plan[i]?.label === s.label ? plan[i] : undefined;
          const metres = want && stepMetres(want);
          const done = !want ? undefined : metres ? s.distanceKm * 1000 >= metres * 0.95 : s.sec * 1000 >= stepMs(want)! * 0.95;
          const rep = want && s.kind === 'run' ? repOf(plan, i) : null;
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: '#fff', borderRadius: R.md, borderWidth: 2, borderColor: C.line, padding: S.md }}>
              <View style={{ width: 8, alignSelf: 'stretch', borderRadius: 4, backgroundColor: stepColor(s.kind, planned?.type ?? 'intervals') }} />
              <View style={{ flex: 1 }}>
                <Txt v="h3" style={{ fontSize: 15 }}>{rep ? `${rep.rep}. ` : ''}{s.label}</Txt>
                {want && <Txt v="small" color={C.muted}>Planned {amountText(want)}</Txt>}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Txt v="h3" style={{ fontSize: 15 }}>{formatDuration(s.sec)}{s.distanceKm ? ` · ${s.distanceKm.toFixed(2)} km` : ''}</Txt>
                {s.distanceKm >= 0.05 && <Txt v="small" color={C.muted}>{paceFor(s.sec, s.distanceKm)}</Txt>}
              </View>
              {done !== undefined && <Icon name={done ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={done ? C.success : C.lineDark} />}
            </View>
          );
        })}
      </View>
    </>
  );
}

function Splits({ splits, color }: { splits: NonNullable<FinishedRun['splits']>; color: string }) {
  const paces = splits.map((s) => s.sec / s.km);
  const fastest = Math.min(...paces);
  const climb = splits.some((s) => s.elevationM !== undefined);
  return (
    <Card style={{ gap: S.sm }}>
      <Txt v="h3">Splits</Txt>
      {splits.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
          <Txt v="small" color={C.muted} style={{ width: 34 }}>{s.km === 1 ? i + 1 : s.km.toFixed(2)}</Txt>
          <View style={{ flex: 1, height: 22, borderRadius: 8, backgroundColor: C.bg }}>
            <View style={{ height: '100%', width: `${Math.max(12, (fastest / paces[i]) ** 2 * 100)}%`, borderRadius: 8, backgroundColor: color, opacity: paces[i] === fastest && splits.length > 1 ? 1 : 0.55 }} />
          </View>
          <Txt v="small" style={{ ...TABULAR, width: 48, textAlign: 'right', fontFamily: F.bold }}>{formatDuration(paces[i])}</Txt>
          {climb && <Txt v="tiny" color={C.muted} style={{ width: 40, textAlign: 'right' }}>{s.elevationM === undefined ? '' : `${s.elevationM > 0 ? '+' : ''}${s.elevationM} m`}</Txt>}
        </View>
      ))}
    </Card>
  );
}

function ShareSheet({ run, title, color, route, onClose }: { run: FinishedRun; title: string; color: string; route: RouteData | null; onClose: () => void }) {
  const [withRoute, setWithRoute] = useState(false);
  const [rendered, setRendered] = useState<{ withRoute: boolean; picture: Picture | null }>();
  const [saved, setSaved] = useState(false);
  const picture = rendered?.withRoute === withRoute ? rendered.picture : null;
  const card: ShareCard = {
    title,
    date: prettyDate(run.date),
    color,
    distance: run.distanceKm.toFixed(2),
    stats: [
      { label: 'Time', value: formatDuration(movingSec(run)) },
      { label: 'Pace per km', value: formatDuration(movingSec(run) / run.distanceKm) },
      ...(run.elevationGainM === undefined ? [] : [{ label: 'Climb', value: `${run.elevationGainM} m` }]),
    ],
    pace: paceCurve(run, route),
    route: withRoute ? route?.lines : undefined,
  };
  useEffect(() => {
    let stale = false;
    let url: string | undefined;
    drawCard(card).then((p) => {
      url = p?.url;
      if (stale) {
        if (WEB && url) URL.revokeObjectURL(url);
      } else setRendered({ withRoute, picture: p });
    }).catch(() => {});
    return () => {
      stale = true;
      if (WEB && url) URL.revokeObjectURL(url);
    };
    // The run can't change while the sheet is open; only the switch can.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [withRoute]);
  return (
    <Sheet visible onClose={onClose} title="Share your run">
      <View style={{ gap: S.md }}>
        {WEB && (
          <View style={{ alignSelf: 'center', width: 256, height: 320, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.night }}>
            {picture && <Image accessibilityLabel="Your run as a picture" source={{ uri: picture.url }} style={{ width: 256, height: 320 }} />}
          </View>
        )}
        {WEB && route && route.lines.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
            <View style={{ flex: 1 }}>
              <Txt v="h3">Show my route</Txt>
              <Txt v="small" color={C.muted}>The line can give away where you live, so it’s off unless you turn it on.</Txt>
            </View>
            <Switch accessibilityLabel="Show my route" value={withRoute} onValueChange={(value) => { setSaved(false); setWithRoute(value); }} trackColor={{ true: C.success, false: C.line }} />
          </View>
        )}
        <Button title="Share" icon="share-social" color={C.xp} disabled={WEB && !picture} onPress={() => { shareCard(card, picture).then((o) => setSaved(o === 'downloaded')).catch(() => {}); }} />
        {saved && <Txt v="small" color={C.successDark} center>Saved to your downloads.</Txt>}
      </View>
    </Sheet>
  );
}
