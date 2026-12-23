/** The body of a profile: what a runner has chosen to show. */
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { CATALOG } from '@/domain/catalog';
import { rankOf } from '@/domain/league';
import { badges, distanceName, type Audience, type Badge, type ProfileItems, type ShareItem, type Sharing } from '@/domain/profile';

import { Sheet } from './chrome';
import { Flame } from './graphics';
import { RankBib } from './league';
import { Button, Card, Icon, SectionTitle, Txt, tap } from './kit';
import { C, F, R, S, shade } from './theme';

export const AUDIENCE: Record<Audience, { label: string; icon: string; color: string }> = {
  everyone: { label: 'Everyone', icon: 'earth', color: '#0EA5A4' },
  friends: { label: 'Friends', icon: 'people', color: C.xp },
  me: { label: 'Only me', icon: 'lock-closed', color: C.inkSoft },
};

const clock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(Math.round(sec % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};
const RACE_NAME: Record<string, string> = { '5k': '5K', '10k': '10K', half: 'Half marathon', marathon: 'Marathon' };
const monthName = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
};

/** With "sharing", each part carries a tag for who can see it: the runner's own view. */
export function ProfileItemsView({ items, sharing, onTag, onRank }: { items: ProfileItems; sharing?: Sharing; onTag?: () => void; onRank?: () => void }) {
  const tag = (id: ShareItem) => (sharing ? <AudienceTag audience={sharing[id]} onPress={onTag} /> : null);
  const rank = items.rank === undefined ? null : rankOf(items.rank);
  const tiles = [
    items.streak !== undefined && <Tile key="streak" art={<Flame size={30} lit={items.streak > 0} />} value={`${items.streak}`} label="week streak" />,
    items.level !== undefined && <Tile key="level" art={<Icon name="star" size={28} color={C.xp} />} value={`${items.level}`} label="level" />,
    items.kept !== undefined && <Tile key="kept" art={<Icon name="checkmark-circle" size={28} color={C.success} />} value={`${items.kept}`} label={items.kept === 1 ? 'week kept' : 'weeks kept'} />,
    rank && <Tile key="rank" art={<RankBib rank={items.rank!} size={34} />} value={rank.name} label="league rank" small onPress={onRank} />,
    !rank && onRank && <Tile key="rank" art={<Icon name="ribbon" size={28} color={C.lineDark} />} value="Not yet" label="league rank" small onPress={onRank} />,
  ].filter(Boolean);
  return (
    <>
      {tiles.length > 0 && (
        <>
          <SectionTitle>Overview</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>{tiles}</View>
        </>
      )}
      {items.achievements && (
        <>
          <SectionTitle right={tag('achievements')}>Achievements</SectionTitle>
          <Badges list={badges(items.achievements)} own={!!sharing} />
        </>
      )}
      {items.plan && (items.plan.runs.length > 0 || items.plan.race || sharing) && (
        <>
          <SectionTitle right={tag('plan')}>Training plan</SectionTitle>
          <PlanCard plan={items.plan} />
        </>
      )}
      {(items.totalKm !== undefined || items.weeklyKm !== undefined) && (
        <>
          <SectionTitle>Distance</SectionTitle>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            {items.totalKm !== undefined && <Big value={`${items.totalKm}`} label="km in total" tag={tag('totalKm')} />}
            {(items.weeklyKm !== undefined || sharing) && <Big value={items.weeklyKm === undefined ? '–' : `${items.weeklyKm}`} label="km in a usual week" tag={tag('weeklyKm')} />}
          </View>
        </>
      )}
      {items.pbs && (items.pbs.length > 0 || sharing) && (
        <>
          <SectionTitle right={tag('pbs')}>Personal bests</SectionTitle>
          <Card style={{ paddingVertical: S.sm }}>
            {items.pbs.length === 0 && <Empty>Your best times show up here once you’ve run a mile, 5K or more.</Empty>}
            {items.pbs.map((p, i) => <Line key={p.km} first={!i} left={distanceName(p.km)} right={clock(p.sec)} />)}
          </Card>
        </>
      )}
      {items.races && (items.races.length > 0 || sharing) && (
        <>
          <SectionTitle right={tag('races')}>Races done</SectionTitle>
          <Card style={{ paddingVertical: S.sm }}>
            {items.races.length === 0 && <Empty>Finish a race and it gets a place here.</Empty>}
            {items.races.map((r, i) => <Line key={i} first={!i} left={distanceName(r.km)} sub={monthName(r.month)} right={clock(r.sec)} />)}
          </Card>
        </>
      )}
    </>
  );
}

function AudienceTag({ audience, onPress }: { audience: Audience; onPress?: () => void }) {
  const a = AUDIENCE[audience];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Seen by: ${a.label}. Change`} hitSlop={10} onPress={() => { tap(); onPress?.(); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon name={a.icon} size={14} color={a.color} />
      <Txt v="tiny" color={a.color} style={{ fontSize: 12 }}>{a.label}</Txt>
    </Pressable>
  );
}

function Tile({ art, value, label, small, onPress }: { art: ReactNode; value: string; label: string; small?: boolean; onPress?: () => void }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1 }}>
      <Card onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: S.md, minHeight: 74 }}>
        <View style={{ width: 36, alignItems: 'center' }}>{art}</View>
        <View style={{ flex: 1 }}>
          <Txt v="h2" numberOfLines={1} style={{ fontFamily: F.black, ...(small && { fontSize: 16, lineHeight: 21 }) }}>{value}</Txt>
          <Txt v="tiny" color={C.muted} style={{ fontSize: 12 }}>{label}</Txt>
        </View>
      </Card>
    </View>
  );
}

function Big({ value, label, tag }: { value: string; label: string; tag: ReactNode }) {
  return (
    <Card style={{ flex: 1, gap: 2 }}>
      <Txt v="h1" color="#3B82F6">{value}</Txt>
      <Txt v="small" color={C.inkSoft}>{label}</Txt>
      {tag && <View style={{ marginTop: 4, flexDirection: 'row' }}>{tag}</View>}
    </Card>
  );
}

function Line({ left, sub, right, first }: { left: string; sub?: string; right: string; first: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: first ? 0 : 1, borderTopColor: C.line }}>
      <View style={{ flex: 1 }}>
        <Txt v="h3" style={{ fontSize: 16 }}>{left}</Txt>
        {sub && <Txt v="small" color={C.muted}>{sub}</Txt>}
      </View>
      <Txt v="h3">{right}</Txt>
    </View>
  );
}

const Empty = ({ children }: { children: string }) => <Txt v="small" color={C.muted} style={{ paddingVertical: S.sm }}>{children}</Txt>;

function PlanCard({ plan }: { plan: NonNullable<ProfileItems['plan']> }) {
  return (
    <Card style={{ gap: S.md }}>
      <View>
        <Txt v="h3">{plan.race ? `Training for a ${RACE_NAME[plan.race].toLowerCase().replace(/k$/, 'K')}` : 'This week'}</Txt>
        {plan.race && <Txt v="small" color={C.muted}>Week {plan.week} of {plan.weeks}</Txt>}
      </View>
      {plan.runs.length === 0 && <Txt v="small" color={C.muted}>No runs planned this week.</Txt>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
        {plan.runs.map((r, i) => {
          const kind = CATALOG[r.type];
          if (!kind) return null;
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: kind.tint, borderRadius: R.md, paddingVertical: 8, paddingHorizontal: 12 }}>
              <Icon name={kind.icon} size={18} color={kind.color} />
              <View>
                <Txt v="h3" color={shade(kind.color, 0.35)} style={{ fontSize: 14, lineHeight: 18 }}>{kind.short}</Txt>
                <Txt v="tiny" color={C.inkSoft}>{r.min === r.max ? r.min : `${r.min}–${r.max}`} {r.unit}</Txt>
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function Badges({ list, own }: { list: Badge[]; own: boolean }) {
  const [open, setOpen] = useState<Badge | null>(null);
  const shown = own ? list : list.filter((b) => b.earned);
  if (!shown.length) return <Card><Empty>No badges yet. The first one comes with the first run.</Empty></Card>;
  return (
    <>
      <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: S.lg, paddingHorizontal: S.sm }}>
        {shown.map((b) => (
          <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`${b.title}, ${b.earned ? 'earned' : 'not earned yet'}`} onPress={() => { tap(); setOpen(b); }} style={{ width: '25%', alignItems: 'center', gap: 6 }}>
            <BadgeArt badge={b} size={52} />
            <Txt v="tiny" center color={b.earned ? C.ink : C.muted}>{b.title}</Txt>
          </Pressable>
        ))}
      </Card>
      <Sheet visible={!!open} onClose={() => setOpen(null)}>
        {open && (
          <View style={{ alignItems: 'center', gap: S.md }}>
            <BadgeArt badge={open} size={96} />
            <Txt v="h1" center>{open.title}</Txt>
            <Txt v="body" center color={C.inkSoft}>{open.how}.</Txt>
            {own && <Txt v="small" center color={open.earned ? C.successDark : C.muted} style={{ fontFamily: F.bold }}>{open.earned ? 'You’ve earned this one' : 'Still to come, no rush'}</Txt>}
            <Button title="Nice" color={C.success} onPress={() => setOpen(null)} style={{ alignSelf: 'stretch' }} />
          </View>
        )}
      </Sheet>
    </>
  );
}

/** Shaped like a finisher's medal: a ribbon and a disc. */
function BadgeArt({ badge, size }: { badge: Badge; size: number }) {
  const color = badge.earned ? badge.color : C.lineDark;
  const strap = { position: 'absolute' as const, top: 0, width: size * 0.2, height: size * 0.42, backgroundColor: shade(color, 0.22) };
  return (
    <View style={{ width: size, height: size * 1.12, alignItems: 'center', justifyContent: 'flex-end' }}>
      <View style={[strap, { left: size * 0.24, transform: [{ rotate: '-18deg' }] }]} />
      <View style={[strap, { right: size * 0.24, transform: [{ rotate: '18deg' }] }]} />
      <View style={{ width: size * 0.82, height: size * 0.82, borderRadius: size, backgroundColor: color, borderWidth: size * 0.05, borderColor: shade(color, 0.14), alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={badge.earned ? badge.icon : 'lock-closed'} size={size * 0.38} color="#fff" />
      </View>
    </View>
  );
}
