/** A month calendar for picking the day of a challenge, tinted by how much time each date leaves. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { DAY_LETTER, addDays, fromISO, mondayOf, prettyDate, toISO } from '@/domain/dates';

import { Icon, Txt, tap } from './kit';
import { C, F, R, S } from './theme';

export function BlockDate({ value, onChange, today, safeFrom }: { value: string | null; onChange: (date: string) => void; today: string; safeFrom: string }) {
  const start = fromISO(value ?? safeFrom);
  const [cursor, setCursor] = useState({ y: start.getFullYear(), m: start.getMonth() });
  const [shown, setShown] = useState(value);
  // A date picked from outside the calendar brings its month into view.
  if (value !== shown) {
    setShown(value);
    if (value) setCursor({ y: start.getFullYear(), m: start.getMonth() });
  }
  const first = toISO(new Date(cursor.y, cursor.m, 1));
  const month = first.slice(0, 7);
  const gridStart = mondayOf(first);
  const rows = Array.from({ length: 6 }, (_, r) => Array.from({ length: 7 }, (_, d) => addDays(gridStart, r * 7 + d))).filter((week) => week.some((date) => date.startsWith(month)));
  const isFirst = month <= today.slice(0, 7);
  const shift = (n: number) => {
    tap();
    const to = new Date(cursor.y, cursor.m + n, 1);
    setCursor({ y: to.getFullYear(), m: to.getMonth() });
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: S.sm }}>
        <Pressable hitSlop={10} disabled={isFirst} onPress={() => shift(-1)} accessibilityRole="button" accessibilityLabel="Earlier month">
          <Icon name="chevron-back-circle" size={32} color={isFirst ? C.line : C.ink} />
        </Pressable>
        <Txt v="h3">{fromISO(first).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Txt>
        <Pressable hitSlop={10} onPress={() => shift(1)} accessibilityRole="button" accessibilityLabel="Later month">
          <Icon name="chevron-forward-circle" size={32} color={C.ink} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {DAY_LETTER.map((l, i) => <View key={i} style={{ flex: 1 }}><Txt v="tiny" color={C.muted} center>{l}</Txt></View>)}
      </View>
      {rows.map((week) => (
        <View key={week[0]} style={{ flexDirection: 'row' }}>
          {week.map((date) => {
            if (!date.startsWith(month)) return <View key={date} style={{ flex: 1 }} />;
            const off = date <= today;
            const on = date === value;
            const safe = date >= safeFrom;
            return (
              <Pressable key={date} disabled={off} style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }} onPress={() => { tap(); onChange(date); }} accessibilityRole="radio" accessibilityLabel={`${prettyDate(date)} ${date.slice(0, 4)}`} accessibilityState={{ checked: on, disabled: off }}>
                <View style={{ width: '88%', height: 40, borderRadius: R.chip, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.flameDeep : off ? 'transparent' : safe ? C.successTint : C.warnTint }}>
                  <Txt v="small" color={on ? '#fff' : off ? C.lineDark : C.ink} style={{ fontFamily: on ? F.black : F.bold }}>{Number(date.slice(8))}</Txt>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: S.lg, marginTop: S.sm }}>
        <Key color={C.warn} text="Short on time" />
        <Key color={C.success} text="Suggested runway" />
      </View>
    </View>
  );
}

function Key({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
      <Txt v="tiny" color={C.inkSoft}>{text}</Txt>
    </View>
  );
}
