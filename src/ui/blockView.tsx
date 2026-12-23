/**
 * The full block: every week from its start to the big day, how much is
 * planned and how hard, and what each phase is for. Tap a week or a phase.
 */
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { DAY_SHORT, addDays, prettyDate, weekday } from '@/domain/dates';
import { PHASES, dayAndDate, distanceName, weekFocus, weekLoad, type Block, type TypicalWeek, type WeekLoad } from '@/domain/blockEngine';
import { checkWeek, weekStatus } from '@/domain/guardrails';
import { minPerKm } from '@/domain/mileage';
import type { PhaseName, Week } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';

import { BlockIdeas, FASTER_STAGE, PhaseTrack, useBlock, useBlockWeeks } from './blockIdeas';
import { Sheet } from './chrome';
import { InfoRow } from './compass';
import { TypeBadge } from './graphics';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt, tap } from './kit';
import { C, F, R, S, shade } from './theme';

export const clockTime = (minutes: number) => {
  const m = Math.round(minutes / 5) * 5;
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`;
};
const weekDates = (w: Week) => `${prettyDate(w.startDate)} – ${prettyDate(addDays(w.startDate, 6))}`;
const hardColor = (phase: PhaseName) => shade(PHASES[phase].color, 0.42);

export function BlockView({ onOpenWeek }: { onOpenWeek: (weekIndex: number) => void }) {
  const { block } = useBlock();
  return block ? <Timeline key={`${block.start}-${block.end}`} block={block} onOpenWeek={onOpenWeek} /> : <NoBlock />;
}

const SAMPLE: { h: number; phase: PhaseName }[] = [
  ...[34, 42, 50, 38].map((h) => ({ h, phase: 'base' as const })),
  ...[56, 64, 70, 52].map((h) => ({ h, phase: 'build' as const })),
  ...[78, 86].map((h) => ({ h, phase: 'peak' as const })),
  ...[48, 26].map((h) => ({ h, phase: 'taper' as const })),
];

/** Habit runners: what a block is, and a way in. */
function NoBlock() {
  return (
    <Rise style={{ marginTop: S.xl, gap: S.lg }}>
      <Card style={{ gap: S.lg, paddingVertical: S.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 5, height: 100, paddingHorizontal: S.sm }}>
          {SAMPLE.map(({ h, phase }, i) => (
            <Rise key={i} delay={i * 45} style={{ flex: 1 }}>
              <View style={{ height: h, borderRadius: 6, backgroundColor: PHASES[phase].color }} />
            </Rise>
          ))}
          <Rise delay={SAMPLE.length * 45} style={{ marginLeft: 2 }}><Icon name="trophy" size={30} color={C.flame} /></Rise>
        </View>
        <View style={{ gap: S.sm }}>
          <Txt v="h2" center>A block leads somewhere</Txt>
          <Txt v="body" color={C.inkSoft} center>It’s the run-up to a race, or a time you’d love to run. No challenge right now, so your weeks simply roll on. That’s a great way to run too.</Txt>
        </View>
        <Button title="Set a challenge" icon="flag" color={C.flame} onPress={() => router.push('/challenge')} />
      </Card>
      <Txt v="small" color={C.muted} center>Any distance, any level. You can change or end it whenever you like.</Txt>
    </Rise>
  );
}

function Timeline({ block, onOpenWeek }: { block: Block; onOpenWeek: (weekIndex: number) => void }) {
  const { state } = useStore();
  const { today, sizing } = useDerived();
  const [selected, setSelected] = useState(block.current);
  const [phase, setPhase] = useState<PhaseName | null>(null);
  const { ideas, typical } = useBlockWeeks(block);
  const loads = block.weeks.map((w) => weekLoad(state.plan!, state.runs, w, today, minPerKm(sizing)));
  const week = block.weeks[selected - block.start];
  return (
    <View style={{ marginTop: S.xl, gap: S.lg }}>
      <Hero block={block} today={today} />
      <Rise delay={60}>
        <Card style={{ paddingHorizontal: S.md, gap: S.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt v="h3" style={{ flex: 1 }}>Your {block.weeks.length} week{block.weeks.length > 1 ? 's' : ''}</Txt>
            <AboutChart />
          </View>
          <Chart block={block} loads={loads} typical={typical} selected={selected} onSelect={setSelected} onPhase={setPhase} />
          <Legend phase={week.phase} />
        </Card>
      </Rise>
      <WeekPanel block={block} week={week} load={loads[selected - block.start]} typical={typical.get(selected)} onPhase={setPhase} onOpen={() => onOpenWeek(selected)}>
        <BlockIdeas key={selected} block={block} weekIndex={selected} ideas={ideas.get(selected) ?? []} />
      </WeekPanel>
      <View>
        <SectionTitle>{block.phases.length > 1 ? `${block.phases.length} phases, one goal` : 'One phase, one goal'}</SectionTitle>
        <PhaseList block={block} onPress={setPhase} />
      </View>
      <PhaseSheet phase={phase} block={block} onClose={() => setPhase(null)} />
    </View>
  );
}

function Hero({ block, today }: { block: Block; today: string }) {
  const { race, status } = block;
  const line =
    status === 'after' ? (block.raceRun ? 'Done. What a journey.' : 'The big day has been.')
    : status === 'raceday' ? 'Today’s the day. Enjoy it!'
    : status === 'before' ? `Your block starts ${dayAndDate(block.weeks[0].startDate, today)}. Until then, keep your weekly runs going.`
    : 'Every week below leads here.';
  return (
    <Rise>
      <Card color={C.night} border={C.nightSoft} style={{ gap: S.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt v="label" color={C.flame}>{dayAndDate(race.date, today)}</Txt>
            <Txt v="h2" color="#fff">{block.name}</Txt>
            {race.targetTime && <Txt v="small" color="#C9C7E6">Aiming for {race.targetTime}</Txt>}
          </View>
          {status === 'running' || status === 'before' ? (
            <View style={{ alignItems: 'center' }}>
              <Txt v="display" color="#fff">{block.daysToGo}</Txt>
              <Txt v="label" color="#A5A3C8">{block.daysToGo === 1 ? 'day' : 'days'}</Txt>
            </View>
          ) : (
            <Icon name="trophy" size={44} color={C.flame} />
          )}
        </View>
        <PhaseTrack block={block} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <Txt v="small" color="#C9C7E6" style={{ flex: 1 }}>{line}</Txt>
          <Button title={status === 'after' ? 'Look back' : 'Edit'} icon={status === 'after' ? 'ribbon' : 'create-outline'} variant="ghost" color="#fff" onPress={() => router.push('/challenge')} />
        </View>
      </Card>
    </Rise>
  );
}

const BAR_AREA = 128;
const MIN_COLUMN = 20;
/** Screen and card padding around the chart. */
const CHART_INSET = 2 * S.lg + 2 * S.md + 4;

function Chart({ block, loads, typical, selected, onSelect, onPhase }: { block: Block; loads: WeekLoad[]; typical: Map<number, TypicalWeek>; selected: number; onSelect: (weekIndex: number) => void; onPhase: (phase: PhaseName) => void }) {
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const room = Math.min(560, width) - CHART_INSET;
  const column = Math.max(MIN_COLUMN, Math.min(64, room / block.weeks.length));
  const total = column * block.weeks.length;
  const scrolls = total > room + 1;
  const here = (block.current - block.start) * column;
  useEffect(() => {
    if (scrolls) scroll.current?.scrollTo({ x: Math.max(0, here - room / 3), animated: false });
  }, [scrolls, here, room]);
  const max = Math.max(60, ...loads.map((l) => l.easy + l.hard), ...[...typical.values()].map((t) => t.total));

  const chart = (
    <View style={{ width: total }}>
      <View style={{ flexDirection: 'row', height: 24, marginBottom: S.sm }}>
        {block.phases.map((p) => {
          const w = (p.endWeek - p.startWeek + 1) * column;
          return (
            <Pressable key={p.name} style={{ width: w, paddingHorizontal: 1.5 }} accessibilityRole="button" accessibilityLabel={`About ${PHASES[p.name].label}`} onPress={() => { tap(); onPhase(p.name); }}>
              <View style={{ flex: 1, borderRadius: 8, backgroundColor: PHASES[p.name].color, alignItems: 'center', justifyContent: 'center' }}>
                {w >= 48 ? <Txt v="tiny" color="#fff" numberOfLines={1} style={{ fontFamily: F.black }}>{PHASES[p.name].label}</Txt> : <Icon name={PHASES[p.name].icon} size={12} color="#fff" />}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row' }}>
        {block.weeks.map((w, i) => (
          <WeekColumn key={w.index} week={w} n={i + 1} width={column} load={loads[i]} typical={loads[i].ran ? 0 : typical.get(w.index)?.total ?? 0} max={max} now={block.status !== 'before' && w.index === block.current} selected={w.index === selected} race={w.index === block.end} onPress={() => { tap(); onSelect(w.index); }} />
        ))}
      </View>
    </View>
  );
  return scrolls ? (
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}>{chart}</ScrollView>
  ) : (
    <View style={{ alignItems: 'center' }}>{chart}</View>
  );
}

function WeekColumn({ week, n, width, load, typical, max, now, selected, race, onPress }: { week: Week; n: number; width: number; load: WeekLoad; typical: number; max: number; now: boolean; selected: boolean; race: boolean; onPress: () => void }) {
  const px = (minutes: number) => (minutes > 0 ? Math.max(4, (minutes / max) * BAR_AREA) : 0);
  const color = PHASES[week.phase].color;
  const easy = px(load.easy);
  const hard = px(load.hard);
  const label = `Week ${n}, ${PHASES[week.phase].label}${week.isRecovery ? ', lighter week' : ''}${now ? ', this week' : ''}, ${load.easy + load.hard} minutes ${load.ran ? 'run' : 'planned'}`;
  return (
    <Pressable style={{ width, alignItems: 'center' }} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}>
      <View style={{ width: '100%', borderRadius: 10, backgroundColor: selected ? color + '1F' : 'transparent', alignItems: 'center', paddingTop: 2, paddingBottom: 4 }}>
        <View style={{ height: 16, justifyContent: 'center' }}>
          {race ? <Icon name="trophy" size={14} color={C.flameDeep} /> : week.isRecovery ? <Icon name="leaf" size={12} color={C.success} /> : null}
        </View>
        <View style={{ height: BAR_AREA, width: '100%', paddingHorizontal: Math.min(6, width * 0.13), justifyContent: 'flex-end' }}>
          <View style={{ position: 'absolute', left: Math.min(6, width * 0.13), right: Math.min(6, width * 0.13), bottom: 0, height: px(typical), borderRadius: 6, backgroundColor: color + '33' }} />
          <Rise delay={Math.min(n, 16) * 30} style={{ width: '100%', borderRadius: 6, overflow: 'hidden' }}>
            <View style={{ height: hard, backgroundColor: hardColor(week.phase) }} />
            <View style={{ height: easy, backgroundColor: color }} />
          </Rise>
        </View>
        <View style={{ marginTop: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: now ? C.brand : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          <Txt v="tiny" color={now ? '#fff' : selected ? C.ink : C.muted} style={{ fontSize: 10, fontFamily: now || selected ? F.black : F.bold }}>{n}</Txt>
        </View>
      </View>
    </Pressable>
  );
}

function Legend({ phase }: { phase: PhaseName }) {
  const color = PHASES[phase].color;
  const items: [string, string][] = [[color, 'Easy'], [hardColor(phase), 'Hard'], [color + '33', 'Typical']];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: S.md, rowGap: 4 }}>
      {items.map(([bg, text]) => (
        <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: bg }} />
          <Txt v="tiny" color={C.inkSoft}>{text}</Txt>
        </View>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name="leaf" size={11} color={C.success} />
        <Txt v="tiny" color={C.inkSoft}>Lighter week</Txt>
      </View>
    </View>
  );
}

function AboutChart() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="How to read your block" onPress={() => { tap(); setOpen(true); }}>
        <Icon name="information-circle-outline" size={20} color={C.muted} />
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title="How to read your block">
        <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: S.lg }}>
          <InfoRow icon="bar-chart" color="#3B82F6" title="Solid bars are yours" text="See the time you ran or still have planned. The dark part estimates hard running from the workout steps; the race itself is separate." />
          <InfoRow icon="contrast" color="#3B82F6" title="Faded bars are typical" text="How a block like this often grows, starting from what you run now. It’s a picture, not a target." />
          <InfoRow icon="leaf" color={C.success} title="Lighter weeks" text="Every fourth week eases off. That’s when your body catches up, and it never costs your streak." />
          <InfoRow icon="trending-down" color="#A855F7" title="Why it drops at the end" text="Rested legs run faster. The training is already in them." />
        </ScrollView>
      </Sheet>
    </>
  );
}

function WeekPanel({ block, week, load, typical, onPhase, onOpen, children }: { block: Block; week: Week; load: WeekLoad; typical?: TypicalWeek; onPhase: (p: PhaseName) => void; onOpen: () => void; children: React.ReactNode }) {
  const { state } = useStore();
  const { today, canBuild, checkInput, current, stage } = useDerived();
  const phase = PHASES[week.phase];
  const n = week.index - block.start + 1;
  const total = load.easy + load.hard;
  const share = total ? Math.round((load.hard / total) * 100) : 0;
  const isNow = current?.week.index === week.index;
  const planned = state.plan!.workouts.filter((w) => w.weekIndex === week.index);
  const runs = state.runs.filter((r) => r.date >= week.startDate && r.date <= addDays(week.startDate, 6));
  const km = Math.round(runs.reduce((t, r) => t + r.distanceKm, 0) * 10) / 10;
  const look = canBuild && !load.ran && planned.length > 0 && weekStatus(checkWeek(checkInput, week.index)) === 'broken';
  return (
    <Card border={phase.color + '66'} style={{ gap: S.md }}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}>
          <Txt v="h2">Week {n}</Txt>
          <Txt v="small" color={C.muted}>{weekDates(week)}</Txt>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {isNow && <Pill text="This week" color={C.brand} tint={C.brandTint} />}
          <Pressable accessibilityRole="button" accessibilityLabel={`About the ${phase.label} phase`} onPress={() => { tap(); onPhase(week.phase); }}>
            <Pill icon={phase.icon} text={`${phase.label} · what’s this?`} color={shade(phase.color, 0.25)} tint={phase.color + '1F'} />
          </Pressable>
          {week.isRecovery && <Pill icon="leaf" text="Lighter week" color={C.successDark} tint={C.successTint} />}
        </View>
        <Txt v="body" color={C.inkSoft}>{weekFocus(block, week.index, stage < FASTER_STAGE)}</Txt>
      </View>

      <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: S.md, gap: S.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: S.sm }}>
          <Txt v="h3">{total ? clockTime(total) : load.ran ? 'No runs' : 'Nothing planned'}</Txt>
          <Txt v="small" color={C.muted}>{load.ran ? (runs.length ? `${runs.length} run${runs.length > 1 ? 's' : ''} · ${km} km` : '') : typical ? `typical: about ${clockTime(typical.total)}` : ''}</Txt>
        </View>
        {total > 0 && (
          <>
            <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden' }}>
              <View style={{ flex: load.easy, backgroundColor: phase.color }} />
              <View style={{ flex: load.hard, backgroundColor: hardColor(week.phase) }} />
            </View>
            <Txt v="tiny" color={C.inkSoft}>{100 - share}% easy, {share}% hard{share > 25 ? '. Add some easy running to balance it.' : ''}</Txt>
          </>
        )}
        {planned.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {planned.map((w) => (
              <Pressable key={w.id} accessibilityRole="button" accessibilityLabel={`${w.title}, ${DAY_SHORT[weekday(w.date)]}`} onPress={() => { tap(); router.push(`/workout/${w.id}`); }}>
                <View style={{ alignItems: 'center', gap: 2, opacity: w.date < today && !w.finishedRunId ? 0.4 : 1 }}>
                  <TypeBadge type={w.type} size={34} />
                  <Txt v="tiny" color={w.finishedRunId ? C.successDark : C.muted}>{DAY_SHORT[weekday(w.date)]}</Txt>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {look && (
        <View style={{ flexDirection: 'row', gap: S.sm, alignItems: 'center' }}>
          <Icon name="alert-circle" size={18} color={C.warn} />
          <Txt v="small" color="#B45309" style={{ flex: 1, fontFamily: F.bold }}>Something in this week could use a look. Open it to see why.</Txt>
        </View>
      )}
      {children}
      <Button title={load.ran ? 'See this week' : 'Open this week'} icon="calendar" size="md" color="#3B82F6" onPress={onOpen} />
    </Card>
  );
}

/** Each phase with its dates. Used in the block and as the preview before starting one. */
export function PhaseList({ block, onPress }: { block: Block; onPress: (p: PhaseName) => void }) {
  return (
    <View style={{ gap: S.sm }}>
      {block.phases.map((p, i) => {
        const info = PHASES[p.name];
        const weeks = p.endWeek - p.startWeek + 1;
        const now = block.status === 'running' && block.current >= p.startWeek && block.current <= p.endWeek;
        const first = block.weeks[p.startWeek - block.start];
        const last = block.weeks[p.endWeek - block.start];
        const until = p.endWeek === block.end ? block.race.date : addDays(last.startDate, 6);
        return (
          <Rise key={p.name} delay={i * 60}>
            <Card onPress={() => onPress(p.name)} border={now ? info.color : C.line} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, paddingVertical: S.md }}>
              <View style={{ width: 42, height: 42, borderRadius: R.tile, backgroundColor: info.color, borderBottomWidth: 3, borderBottomColor: shade(info.color, 0.2), alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={info.icon} size={21} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: S.sm }}>
                  <Txt v="h3">{info.label}</Txt>
                  <Txt v="tiny" color={C.muted}>{weeks} week{weeks > 1 ? 's' : ''} · {prettyDate(first.startDate)} – {prettyDate(until)}</Txt>
                </View>
                <Txt v="small" color={C.inkSoft}>{info.line}</Txt>
              </View>
              <Icon name="information-circle-outline" size={20} color={C.muted} />
            </Card>
          </Rise>
        );
      })}
    </View>
  );
}

/** What a phase is for, why it helps, and which runs fit. */
export function PhaseSheet({ phase, block, onClose }: { phase: PhaseName | null; block: Block; onClose: () => void }) {
  const { stage } = useDerived();
  if (!phase) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const info = PHASES[phase];
  const easyOnly = stage < FASTER_STAGE;
  return (
    <Sheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: S.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ width: 52, height: 52, borderRadius: R.md, backgroundColor: info.color, borderBottomWidth: 4, borderBottomColor: shade(info.color, 0.2), alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={info.icon} size={27} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="h2">{info.label}</Txt>
            <Txt v="body" color={C.inkSoft}>{info.line}</Txt>
          </View>
        </View>
        <InfoRow icon="help-circle" color="#3B82F6" title="What it’s for" text={info.why} />
        <InfoRow
          icon="footsteps"
          color={C.success}
          title={easyOnly ? 'What to run' : `Runs that fit a ${distanceName(block.race.distance)}`}
          text={easyOnly ? 'New to running? Keep every run easy, in every phase. The phases still shape how much you run.' : info.sessions[block.race.distance]}
        />
        <InfoRow icon="school" color={C.xp} title="How sure are we?" text={info.sure} />
      </ScrollView>
    </Sheet>
  );
}
