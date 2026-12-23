/**
 * Streak: the current streak, protectors, and every week so far on a calendar,
 * month by month, with run days marked.
 */
import { View } from 'react-native';

import { DAY_LETTER, addDays, fromISO, mondayOf } from '@/domain/dates';
import type { WeekResult, WeekStatus } from '@/domain/types';
import { useDerived, useStore } from '@/state/store';
import { PageHeader, Screen, StreakCard, WEEK_STYLE } from '@/ui/chrome';
import { Stat } from '@/ui/graphics';
import { Card, Icon, Rise, SectionTitle, Txt } from '@/ui/kit';
import { C, F, R, S, shade } from '@/ui/theme';

/** A week belongs to the month most of its days are in, so it shows up once. */
const monthOf = (monday: string) => addDays(monday, 3).slice(0, 7);

export default function Streak() {
  const { state } = useStore();
  const d = useDerived();
  const thisMonth = monthOf(mondayOf(d.today));
  const shown = d.results.filter((r) => r.status !== 'upcoming' || monthOf(r.week.startDate) === thisMonth);
  const months = [...new Set(shown.map((r) => monthOf(r.week.startDate)))].reverse();
  const runDays = new Set(state.runs.map((r) => r.date));
  const count = (s: WeekStatus) => d.results.filter((r) => r.status === s).length;

  return (
    <Screen>
      <PageHeader title="Your streak" />
      <Rise>
        <StreakCard />
      </Rise>
      <Rise delay={60} style={{ marginTop: S.md }}>
        <Card style={{ flexDirection: 'row' }}>
          <Stat value={`${count('kept')}`} label="Weeks kept" color={C.flame} />
          <Stat value={`${count('protected')}`} label="Protected" color={C.shield} />
          <Stat value={`${runDays.size}`} label="Run days" color={C.brand} />
        </Card>
      </Rise>

      <SectionTitle>Every week</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: S.md, rowGap: 6, marginBottom: S.md }}>
        {(['kept', 'protected', 'missed', 'paused', 'in-progress'] as WeekStatus[]).map((s) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <WeekBadge status={s} size={18} />
            <Txt v="tiny" color={C.inkSoft}>{WEEK_STYLE[s].label}</Txt>
          </View>
        ))}
      </View>
      {months.length === 0 && <Txt v="body" color={C.muted}>Your weeks will show up here.</Txt>}
      <View style={{ gap: S.md }}>
        {months.map((m, i) => (
          <Rise key={m} delay={120 + Math.min(i, 5) * 60}>
            <Month month={m} weeks={shown.filter((r) => monthOf(r.week.startDate) === m)} runDays={runDays} today={d.today} />
          </Rise>
        ))}
      </View>
    </Screen>
  );
}

function Month({ month, weeks, runDays, today }: { month: string; weeks: WeekResult[]; runDays: Set<string>; today: string }) {
  return (
    <Card style={{ padding: S.md }}>
      <Txt v="h3" style={{ marginBottom: S.sm }}>{fromISO(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Txt>
      <View style={{ flexDirection: 'row', paddingLeft: 4 }}>
        {DAY_LETTER.map((l, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center' }}>
            <Txt v="tiny" color={C.muted}>{l}</Txt>
          </View>
        ))}
        <View style={{ width: 48 }} />
      </View>
      <View style={{ gap: 6, marginTop: 6 }}>
        {weeks.map((r) => (
          <WeekRow key={r.week.index} result={r} month={month} runDays={runDays} today={today} />
        ))}
      </View>
    </Card>
  );
}

function WeekRow({ result, month, runDays, today }: { result: WeekResult; month: string; runDays: Set<string>; today: string }) {
  const { status, week, done } = result;
  const st = WEEK_STYLE[status];
  const upcoming = status === 'upcoming';
  return (
    <View
      accessible
      accessibilityLabel={`Week ${week.index + 1}: ${st.label}, ${done} of ${week.targetRuns} runs`}
      style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: st.band, borderRadius: R.pill, paddingLeft: 4, paddingVertical: 4, borderWidth: 1, borderColor: status === 'in-progress' ? C.brandLine : 'transparent' }}>
      {Array.from({ length: 7 }, (_, i) => {
        const date = addDays(week.startDate, i);
        const ran = runDays.has(date);
        const isToday = date === today;
        return (
          <View key={date} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: ran ? C.brand : 'transparent', borderWidth: isToday ? 2 : 0, borderColor: ran ? C.brandDark : C.brand }}>
              <Txt v="small" color={ran ? '#fff' : isToday ? C.brand : upcoming || date.slice(0, 7) !== month ? C.muted : C.inkSoft} style={{ fontFamily: ran || isToday ? F.black : F.bold, fontSize: 13 }}>
                {Number(date.slice(8))}
              </Txt>
            </View>
          </View>
        );
      })}
      <View style={{ width: 48, alignItems: 'center', gap: 1 }}>
        {upcoming ? null : <WeekBadge status={status} size={22} />}
        <Txt v="tiny" color={upcoming ? C.lineDark : C.inkSoft} style={{ fontSize: 10, lineHeight: 12 }}>{upcoming ? `${week.targetRuns} runs` : `${done}/${week.targetRuns}`}</Txt>
      </View>
    </View>
  );
}

function WeekBadge({ status, size }: { status: WeekStatus; size: number }) {
  const st = WEEK_STYLE[status];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: st.bg, borderWidth: status === 'in-progress' ? 1 : 0, borderColor: shade(C.brandTint, 0.15), alignItems: 'center', justifyContent: 'center' }}>
      {st.icon && <Icon name={st.icon} size={size * 0.62} color={st.fg} />}
    </View>
  );
}
