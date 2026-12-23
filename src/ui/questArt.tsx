/**
 * Pictures for the quest tutorials, one per step, drawn from the same pieces the app uses.
 */
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { CATALOG } from '@/domain/catalog';
import { DAY_LETTER } from '@/domain/dates';
import type { WorkoutType } from '@/domain/types';

import { Flame, PopBadge, Shield, TypeBadge } from './graphics';
import { Icon, Pill, Rise, Txt } from './kit';
import { C, F, R, S, shade } from './theme';

const LOAD_COLORS = ['#22C55E', '#3B82F6', '#F59E0B', '#F97316', '#E11D48'];
const FACES = [
  { icon: 'happy', color: C.success },
  { icon: 'happy-outline', color: '#84CC16' },
  { icon: 'remove-circle-outline', color: C.warn },
  { icon: 'sad-outline', color: '#F97316' },
  { icon: 'skull-outline', color: C.danger },
];

/** The picture for a tutorial step, built from the same pieces the app uses. */
export function QuestArt({ id, step, icon, color }: { id: string; step: number; icon: string; color: string }) {
  switch (`${id}-${step}`) {
    case 'streaks-0':
      return (
        <View style={{ gap: S.md, width: '100%' }}>
          {[[1, 3, 6], [0, 2, 5], [1, 4, 5]].map((days, w) => (
            <Rise key={w} delay={w * 180} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              {DAY_LETTER.map((_, d) => (
                <Round key={d} size={30} color={days.includes(d) ? C.flame : '#fff'} icon={days.includes(d) ? 'checkmark' : 'moon'} fg={days.includes(d) ? '#fff' : C.lineDark} />
              ))}
              <View style={{ marginLeft: S.sm }}><Flame size={36} /></View>
            </Rise>
          ))}
        </View>
      );
    case 'streaks-1':
      return (
        <View style={{ alignItems: 'center', gap: S.xl }}>
          <Rise><Shield size={120} /></Rise>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            {['flame', 'flame', 'shield-checkmark', 'flame', 'flame'].map((n, k) => (
              <Rise key={k} delay={200 + k * 120}><Round size={44} square color={n === 'flame' ? C.flame : C.shield} icon={n} /></Rise>
            ))}
          </View>
        </View>
      );
    case 'streaks-2':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: S.sm }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Rise key={n} delay={n * 120} style={{ alignItems: 'center', gap: 4 }}>
              <Txt v="h3" color={C.flameDeep}>×1.{n}</Txt>
              <View style={{ width: 46, height: 28 + n * 26, borderRadius: 12, backgroundColor: C.flame, borderBottomWidth: 4, borderBottomColor: C.flameDeep }} />
              <Txt v="tiny" color={C.inkSoft}>{n * 4} wks</Txt>
            </Rise>
          ))}
        </View>
      );
    case 'schedule-0':
      return <DayRow picked={[1, 3, 6]} color={color} />;
    case 'schedule-1':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          <SlotRow day="Tue" icon="sunny" label="Morning" tint={C.warn} />
          <SlotRow day="Thu" icon="moon" label="Evening" tint={C.xp} delay={160} />
          <SlotRow day="Sun" icon="partly-sunny" label="Lunch" tint={C.shield} delay={320} />
        </View>
      );
    case 'plan-0':
      return (
        <View style={{ flexDirection: 'row', gap: S.md }}>
          <DaySlot day="Tue" type="easy" />
          <DaySlot day="Thu" delay={150} />
          <DaySlot day="Sun" type="long" delay={300} />
        </View>
      );
    case 'plan-1':
      return (
        <View style={{ alignItems: 'center', gap: S.md, alignSelf: 'stretch' }}>
          <RunRow type="long" text="14 km" badge="alert-circle" badgeColor={C.warn} />
          <Rise delay={250}><Icon name="arrow-down" size={28} color={C.muted} /></Rise>
          <RunRow type="long" text="10 km" badge="checkmark-circle" badgeColor={C.success} delay={450} />
        </View>
      );
    case 'plan-2':
    case 'move-0':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <DaySlot day="Tue" ghost />
          <Rise delay={200}><Icon name="arrow-forward" size={32} color={color} /></Rise>
          <DaySlot day="Wed" type="easy" delay={400} />
        </View>
      );
    case 'move-1':
      return <DayRow picked={[3]} blocked={[4, 5]} color={color} />;
    case 'catalog-0':
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: S.lg, maxWidth: 280 }}>
          {(['easy', 'long', 'tempo', 'threshold', 'intervals', 'strides'] as WorkoutType[]).map((t, k) => (
            <Rise key={t} delay={k * 90} style={{ alignItems: 'center', gap: 6, width: 76 }}>
              <TypeBadge type={t} size={56} />
              <Txt v="tiny" color={C.inkSoft}>{CATALOG[t].short}</Txt>
            </Rise>
          ))}
        </View>
      );
    case 'catalog-1':
      return <Bars heights={[40, 70, 100, 135, 170]} colors={LOAD_COLORS} />;
    case 'custom-0':
      return (
        <View style={{ alignItems: 'center', gap: S.xl }}>
          <Bars heights={[40, 110, 50, 110, 50, 110, 40]} colors={['#CBD5E1', C.xp, '#CBD5E1', C.xp, '#CBD5E1', C.xp, '#CBD5E1']} width={26} />
          <Rise delay={700}><Round size={44} color={C.success} icon="add" /></Rise>
        </View>
      );
    case 'run-1':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          <RunRow type="showup" text="10 min" badge="checkmark-circle" badgeColor={C.success} />
          <RunRow type="easy" text="30 min" badge="checkmark-circle" badgeColor={C.success} delay={180} />
          <RunRow type="long" text="1 hour" badge="checkmark-circle" badgeColor={C.success} delay={360} />
        </View>
      );
    case 'effort-0':
      return (
        <View style={{ flexDirection: 'row', gap: S.xs }}>
          {FACES.map((f, k) => (
            <Rise key={f.icon} delay={k * 110}><Icon name={f.icon} size={k === 1 ? 72 : 46} color={f.color} style={{ alignSelf: 'center' }} /></Rise>
          ))}
        </View>
      );
    case 'watch-0':
      return (
        <View style={{ alignItems: 'center' }}>
          <View style={{ width: 70, height: 36, backgroundColor: C.lineDark, borderTopLeftRadius: 14, borderTopRightRadius: 14 }} />
          <View style={{ width: 130, height: 150, borderRadius: 36, backgroundColor: C.night, borderWidth: 5, borderColor: '#4B4870', alignItems: 'center', justifyContent: 'center', gap: S.sm }}>
            <Icon name="unlink" size={36} color="#A5A3C8" />
            <Txt v="small" color="#fff">Not connected</Txt>
          </View>
          <View style={{ width: 70, height: 36, backgroundColor: C.lineDark, borderBottomLeftRadius: 14, borderBottomRightRadius: 14 }} />
        </View>
      );
    case 'week-0':
      return (
        <View style={{ alignItems: 'center', gap: S.xl }}>
          <Flame size={110} />
          <View style={{ flexDirection: 'row', gap: S.md }}>
            {[0, 1, 2].map((n) => (
              <Rise key={n} delay={200 + n * 200}><Round size={52} color={C.flame} icon="checkmark" /></Rise>
            ))}
          </View>
        </View>
      );
    case 'ability-0':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          {[['5K', '28:10', C.flame], ['10K', '58:40', '#3B82F6'], ['Half', '2:09', C.xp]].map(([label, time, tint], k) => (
            <Row key={label} delay={k * 160}>
              <Pill icon="flag" text={label} color={tint} tint={tint + '1F'} style={{ alignSelf: 'center' }} />
              <Txt v="h2" style={{ flex: 1, textAlign: 'right', fontFamily: F.black }}>{time}</Txt>
            </Row>
          ))}
        </View>
      );
    case 'ability-1':
      return (
        <View style={{ alignItems: 'center', gap: S.lg }}>
          <Bars heights={[50, 66, 58, 84, 98, 90, 122, 146]} colors={['#C9C1FF', '#C9C1FF', '#C9C1FF', '#C9C1FF', '#A89CF7', '#A89CF7', '#8B7CF6', C.xp]} width={26} />
          <Rise delay={800}><Pill icon="trending-up" text="Getting fitter" color={C.xp} tint="#fff" /></Rise>
        </View>
      );
    case 'manual-0':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          <FieldRow icon="map" label="Distance" value="5 km" tint={C.brand} />
          <FieldRow icon="time" label="Time" value="32 min" tint="#3B82F6" delay={160} />
          <Rise delay={420} style={{ alignItems: 'center', marginTop: S.sm }}><Round size={52} color={C.success} icon="checkmark" /></Rise>
        </View>
      );
    case 'review-0':
      return (
        <Rise style={{ alignSelf: 'stretch' }}>
          <View style={{ backgroundColor: '#fff', borderRadius: R.lg, padding: S.lg, gap: S.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <Round size={48} color={C.flame} icon="ribbon" />
              <View style={{ flex: 1 }}>
                <Txt v="h3">My first 10K</Txt>
                <Txt v="small" color={C.inkSoft}>58:12, and I smiled at the end</Txt>
              </View>
            </View>
            <Lines widths={['100%', '92%', '60%']} />
          </View>
        </Rise>
      );
    case 'review-1':
      return (
        <View style={{ alignItems: 'center', gap: S.md, alignSelf: 'stretch' }}>
          <Phases />
          <Rise delay={500}><Icon name="arrow-down" size={28} color={C.muted} /></Rise>
          <Rise delay={700}><Round size={76} color={C.flame} icon="ribbon" /></Rise>
        </View>
      );
    case 'catalog-add-0':
    case 'custom-1':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          <WorkoutTile type="tempo" title={id === 'custom' ? 'My Tuesday tempo' : 'Classic tempo'} bars={[16, 34, 34, 34, 16]} badge={id === 'custom' ? 'bookmark' : 'heart'} />
          <WorkoutTile type="intervals" title={id === 'custom' ? 'Park loops' : 'Short and quick'} bars={[14, 42, 16, 42, 16, 42, 14]} badge={id === 'custom' ? 'bookmark' : 'heart-outline'} delay={180} />
        </View>
      );
    case 'catalog-add-1':
      return (
        <View style={{ alignItems: 'center', gap: S.md }}>
          <Rise><TypeBadge type="tempo" size={56} /></Rise>
          <Rise delay={200}><Icon name="arrow-down" size={28} color={color} /></Rise>
          <View style={{ flexDirection: 'row', gap: S.md }}>
            <DaySlot day="Wed" ghost />
            <DaySlot day="Thu" type="tempo" delay={420} />
            <DaySlot day="Fri" ghost />
          </View>
        </View>
      );
    case 'customize-0':
      return (
        <View style={{ alignItems: 'center', gap: S.md, alignSelf: 'stretch' }}>
          <RunRow type="easy" text="6 km" badge="options" badgeColor={color} />
          <Rise delay={250}><Icon name="arrow-down" size={28} color={C.muted} /></Rise>
          <RunRow type="easy" text="5 km" badge="checkmark-circle" badgeColor={C.success} delay={450} />
        </View>
      );
    case 'calendar-0':
      return <Month />;
    case 'challenge-0':
      return (
        <View style={{ flexDirection: 'row', gap: S.md }}>
          {[['flag', 'A race', C.brand], ['stopwatch', 'A time', C.xp]].map(([name, label, tint], k) => (
            <Rise key={label} delay={k * 180}>
              <View style={{ width: 126, paddingVertical: S.xl, borderRadius: R.lg, backgroundColor: '#fff', alignItems: 'center', gap: S.md }}>
                <Round size={64} color={tint} icon={name} />
                <Txt v="h3">{label}</Txt>
              </View>
            </Rise>
          ))}
        </View>
      );
    case 'challenge-1':
      return (
        <View style={{ alignItems: 'center', gap: S.xl, alignSelf: 'stretch' }}>
          <Rise delay={600}><Round size={72} color={C.flame} icon="trophy" /></Rise>
          <Phases />
        </View>
      );
    case 'block-0':
      return <Phases tall />;
    case 'block-1':
      return (
        <View style={{ alignItems: 'center', gap: S.md }}>
          <Bars heights={[70, 88, 104, 62, 112, 130, 146, 84]} colors={[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (n % 4 === 3 ? C.success : '#93C5FD'))} width={28} />
          <Rise delay={800}><Pill icon="leaf" text="Lighter weeks" color={C.successDark} tint="#fff" /></Rise>
        </View>
      );
    case 'friend-0':
      return (
        <View style={{ alignItems: 'center', gap: S.xl }}>
          <Flame size={104} />
          <View style={{ flexDirection: 'row' }}>
            <Rise><Face letter="Y" color={C.brand} /></Rise>
            <Rise delay={200} style={{ marginLeft: -14 }}><Face letter="M" color={C.shield} /></Rise>
          </View>
        </View>
      );
    case 'friend-1':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          <GoalRow letter="Y" name="You" color={C.brand} goal={2} />
          <GoalRow letter="M" name="Mia" color={C.shield} goal={5} delay={250} />
        </View>
      );
    case 'contacts-0':
      return (
        <View style={{ gap: S.sm, alignSelf: 'stretch' }}>
          {[['Mia', C.shield, true], ['Jon', C.success, false], ['Priya', '#EC4899', false]].map(([name, tint, added], k) => (
            <Row key={String(name)} delay={k * 150}>
              <Face letter={String(name)[0]} color={String(tint)} size={40} />
              <Txt v="h3" style={{ flex: 1 }}>{name}</Txt>
              <Icon name={added ? 'checkmark-circle' : 'add-circle-outline'} size={30} color={added ? C.success : color} />
            </Row>
          ))}
        </View>
      );
    case 'league-0':
      return (
        <View style={{ gap: S.sm, alignSelf: 'stretch' }}>
          {[['You', '3 of 3', C.brand], ['Mia', '4 of 5', C.shield], ['Jon', '5 of 7', C.success]].map(([name, runs, tint], k) => (
            <Row key={name} delay={k * 150}>
              <Txt v="h3" color={k ? C.muted : C.flameDeep}>{k + 1}</Txt>
              <Face letter={name[0]} color={tint} size={38} />
              <Txt v="h3" style={{ flex: 1 }}>{name}</Txt>
              <Txt v="h3" color={C.inkSoft}>{runs}</Txt>
            </Row>
          ))}
        </View>
      );
    case 'league-1':
      return (
        <View style={{ alignItems: 'center', gap: S.xl }}>
          <Rise delay={700}><Round size={92} color={color} icon="lock-open" /></Rise>
          <View style={{ flexDirection: 'row', gap: S.md }}>
            {[0, 1, 2].map((n) => (
              <Rise key={n} delay={n * 200}><Round size={48} color={C.flame} icon="checkmark" /></Rise>
            ))}
          </View>
        </View>
      );
    case 'reminders-0':
      return (
        <View style={{ alignItems: 'center', gap: S.xl, alignSelf: 'stretch' }}>
          <Row>
            <Round size={42} square color={C.brand} icon="notifications" />
            <View style={{ flex: 1 }}>
              <Txt v="h3">Run day!</Txt>
              <Txt v="small" color={C.inkSoft}>Easy run, 5 km. Whenever you’re ready.</Txt>
            </View>
          </Row>
          <DayRow picked={[1, 3, 6]} color={color} />
        </View>
      );
    case 'photo-0':
      return (
        <View>
          <Rise><Face letter="Y" color={C.brand} size={150} /></Rise>
          <Rise delay={300} style={{ position: 'absolute', right: -6, bottom: -2 }}><Round size={56} color={color} icon="camera" /></Rise>
        </View>
      );
    case 'profile-0':
      return (
        <View style={{ gap: S.md, alignSelf: 'stretch' }}>
          {[['flame', 'Streak', true], ['trophy', 'Level', true], ['map', 'Where I run', false]].map(([name, label, on], k) => (
            <Row key={String(label)} delay={k * 160}>
              <Icon name={String(name)} size={24} color={on ? C.flame : C.muted} />
              <Txt v="h3" color={on ? C.ink : C.muted} style={{ flex: 1 }}>{label}</Txt>
              <Icon name={on ? 'eye' : 'eye-off'} size={26} color={on ? color : C.lineDark} />
            </Row>
          ))}
        </View>
      );
    case 'install-0':
      return (
        <Rise>
          <View style={{ width: 158, padding: S.lg, paddingVertical: S.xl, borderRadius: 30, backgroundColor: C.night, borderWidth: 5, borderColor: '#4B4870', flexDirection: 'row', flexWrap: 'wrap', gap: S.md, justifyContent: 'center' }}>
            {Array.from({ length: 9 }, (_, k) =>
              k === 4 ? (
                <PopBadge key={k} icon="flame" color={C.brand} size={34} delay={500} />
              ) : (
                <View key={k} style={{ width: 28, height: 34, borderRadius: 9, backgroundColor: '#34315A' }} />
              ),
            )}
          </View>
        </Rise>
      );
    case 'install-1':
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.lg }}>
          <Rise><Round size={76} color={C.shield} icon="cloud-done" /></Rise>
          <Rise delay={200}><Icon name="arrow-forward" size={32} color={C.muted} /></Rise>
          <Rise delay={400}><Round size={76} square color={C.brand} icon="flame" /></Rise>
        </View>
      );
    default:
      return <PopBadge icon={icon} color={color} size={140} />;
  }
}

function Round({ size, color, icon, fg = '#fff', square }: { size: number; color: string; icon: string; fg?: string; square?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: square ? size * 0.3 : size / 2, backgroundColor: color, borderBottomWidth: 3, borderBottomColor: color === '#fff' ? C.line : shade(color, 0.2), alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.55} color={fg} />
    </View>
  );
}

function DayRow({ picked, blocked = [], color }: { picked: number[]; blocked?: number[]; color: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {DAY_LETTER.map((l, d) => {
        const on = picked.includes(d);
        const off = blocked.includes(d);
        return (
          <Rise key={d} delay={d * 70}>
            <View style={{ width: 36, height: 62, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: on ? color : off ? C.line : '#fff', borderBottomWidth: 4, borderBottomColor: on ? shade(color, 0.2) : C.lineDark }}>
              <Txt v="h3" color={on ? '#fff' : off ? C.muted : C.inkSoft}>{l}</Txt>
              <Icon name={on ? 'checkmark' : off ? 'lock-closed' : 'ellipse-outline'} size={14} color={on ? '#fff' : off ? C.muted : C.lineDark} />
            </View>
          </Rise>
        );
      })}
    </View>
  );
}

function SlotRow({ day, icon, label, tint, delay = 0 }: { day: string; icon: string; label: string; tint: string; delay?: number }) {
  return (
    <Rise delay={delay}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: '#fff', borderRadius: R.md, padding: S.md }}>
        <Txt v="h3" style={{ width: 44 }}>{day}</Txt>
        <Round size={36} color={tint} icon={icon} />
        <Txt v="h3" color={C.inkSoft}>{label}</Txt>
      </View>
    </Rise>
  );
}

function DaySlot({ day, type, ghost, delay = 0 }: { day: string; type?: WorkoutType; ghost?: boolean; delay?: number }) {
  const empty = !type;
  return (
    <Rise delay={delay}>
      <View style={{ width: 88, height: 130, borderRadius: R.md, alignItems: 'center', justifyContent: 'center', gap: S.sm, backgroundColor: empty ? 'transparent' : '#fff', borderWidth: 3, borderStyle: empty ? 'dashed' : 'solid', borderColor: empty ? C.lineDark : CATALOG[type].color }}>
        <Txt v="label" color={C.inkSoft}>{day}</Txt>
        {type ? <TypeBadge type={type} size={46} /> : <Icon name={ghost ? 'ellipsis-horizontal' : 'add-circle'} size={46} color={ghost ? C.lineDark : C.success} />}
        <Txt v="tiny" color={C.muted}>{type ? CATALOG[type].short : ghost ? 'Free' : 'Add'}</Txt>
      </View>
    </Rise>
  );
}

function RunRow({ type, text, badge, badgeColor, delay = 0 }: { type: WorkoutType; text: string; badge: string; badgeColor: string; delay?: number }) {
  return (
    <Rise delay={delay} style={{ alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: '#fff', borderRadius: R.md, padding: S.md }}>
        <TypeBadge type={type} size={40} />
        <Txt v="h2" style={{ flex: 1, fontFamily: F.black }}>{text}</Txt>
        <Icon name={badge} size={32} color={badgeColor} />
      </View>
    </Rise>
  );
}

function Bars({ heights, colors, width = 44 }: { heights: number[]; colors: string[]; width?: number }): ReactNode {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
      {heights.map((h, k) => (
        <Rise key={k} delay={k * 90}>
          <View style={{ width, height: h, borderRadius: 10, backgroundColor: colors[k], borderBottomWidth: 4, borderBottomColor: shade(colors[k], 0.18) }} />
        </Rise>
      ))}
    </View>
  );
}

/** A white row that slides in, the way lists look in the app. */
function Row({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <Rise delay={delay} style={{ alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md, backgroundColor: '#fff', borderRadius: R.md, padding: S.md }}>{children}</View>
    </Rise>
  );
}

function FieldRow({ icon, label, value, tint, delay }: { icon: string; label: string; value: string; tint: string; delay?: number }) {
  return (
    <Row delay={delay}>
      <Round size={36} color={tint} icon={icon} />
      <Txt v="h3" color={C.inkSoft} style={{ flex: 1 }}>{label}</Txt>
      <Txt v="h2">{value}</Txt>
    </Row>
  );
}

function Face({ letter, color, size = 72 }: { letter: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
      <Txt v="h2" color="#fff" style={{ fontFamily: F.black, fontSize: size * 0.42, lineHeight: size * 0.52 }}>{letter}</Txt>
    </View>
  );
}

function GoalRow({ letter, name, color, goal, delay }: { letter: string; name: string; color: string; goal: number; delay?: number }) {
  return (
    <Row delay={delay}>
      <Face letter={letter} color={color} size={44} />
      <View style={{ flex: 1, gap: 6 }}>
        <Txt v="h3">{name} · {goal} of {goal}</Txt>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {Array.from({ length: goal }, (_, k) => <View key={k} style={{ flex: 1, height: 10, borderRadius: 5, backgroundColor: color }} />)}
        </View>
      </View>
      <Icon name="checkmark-circle" size={30} color={C.success} />
    </Row>
  );
}

function WorkoutTile({ type, title, bars, badge, delay }: { type: WorkoutType; title: string; bars: number[]; badge: string; delay?: number }) {
  return (
    <Row delay={delay}>
      <TypeBadge type={type} size={44} />
      <View style={{ flex: 1, gap: 6 }}>
        <Txt v="h3">{title}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 44 }}>
          {bars.map((h, k) => <View key={k} style={{ flex: 1, height: h, borderRadius: 4, backgroundColor: h > 30 ? CATALOG[type].color : '#CBD5E1' }} />)}
        </View>
      </View>
      <Icon name={badge} size={26} color={CATALOG[type].color} />
    </Row>
  );
}

const PHASES = [
  { label: 'Base', color: '#22C55E', weeks: 4, height: 74 },
  { label: 'Build', color: '#3B82F6', weeks: 4, height: 116 },
  { label: 'Peak', color: '#F97316', weeks: 3, height: 156 },
  { label: 'Taper', color: '#A855F7', weeks: 2, height: 62 },
];

function Phases({ tall }: { tall?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, alignSelf: 'stretch' }}>
      {PHASES.map((p, k) => (
        <Rise key={p.label} delay={k * 150} style={{ flex: p.weeks }}>
          <View style={{ height: tall ? p.height : 44, borderRadius: 12, backgroundColor: p.color, borderBottomWidth: 4, borderBottomColor: shade(p.color, 0.2), alignItems: 'center', justifyContent: 'center' }}>
            <Txt v="tiny" color="#fff" numberOfLines={1} style={{ fontSize: 12 }}>{p.label}</Txt>
          </View>
        </Rise>
      ))}
    </View>
  );
}

const RAN = [1, 3, 6, 8, 10, 13, 15];
const PLANNED = [17, 20, 22, 24, 27];

function Month() {
  return (
    <Rise>
      <View style={{ backgroundColor: '#fff', borderRadius: R.lg, padding: S.md, gap: 6 }}>
        {[0, 1, 2, 3].map((w) => (
          <View key={w} style={{ flexDirection: 'row', gap: 6 }}>
            {DAY_LETTER.map((_, d) => {
              const n = w * 7 + d;
              const ran = RAN.includes(n);
              const planned = PLANNED.includes(n);
              return (
                <View key={d} style={{ width: 32, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: ran ? C.flame : planned ? '#DBEAFE' : C.bg }}>
                  {ran ? <Icon name="checkmark" size={18} color="#fff" /> : <Txt v="tiny" color={planned ? '#3B82F6' : C.muted}>{n + 1}</Txt>}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </Rise>
  );
}

function Lines({ widths }: { widths: `${number}%`[] }) {
  return (
    <View style={{ gap: 8 }}>
      {widths.map((w, k) => <View key={k} style={{ height: 9, borderRadius: 5, width: w, backgroundColor: C.line }} />)}
    </View>
  );
}
