/**
 * One race review: view it, edit it section by section with guided prompts,
 * and share it as r/AdvancedRunning-style markdown with the block attached.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, Share, TextInput, View, type KeyboardTypeOptions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { CATALOG } from '@/domain/catalog';
import { prettyDate } from '@/domain/dates';
import {
  distanceLabel,
  formatDuration,
  paceFor,
  parseDuration,
  RACE_KM,
  REVIEW_PROMPTS,
  reviewToMarkdown,
  summariseBlock,
  typeLabel,
  type BlockSummary,
  type RaceReview,
  type ReviewSection,
} from '@/domain/raceReview';
import type { RaceDistance, WorkoutType } from '@/domain/types';
import { useRaceReviews } from '@/state/raceReviews';
import { useStore } from '@/state/store';
import { CloseButton, Screen } from '@/ui/chrome';
import { Stat } from '@/ui/graphics';
import { Button, Card, Chip, Icon, Pill, Rise, SectionTitle, Txt, tap } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

const SECTIONS: ReviewSection[] = ['training', 'preRace', 'raceStory', 'postRace'];
const DISTANCES: RaceDistance[] = ['5k', '10k', 'half', 'marathon'];
const DISTANCE_CHIP: Record<RaceDistance, string> = { '5k': '5K', '10k': '10K', half: 'Half', marathon: 'Full' };

type WebNavigator = { share?: (d: { title?: string; text?: string }) => Promise<void>; clipboard?: { writeText: (t: string) => Promise<void> } };

async function shareMarkdown(title: string, text: string) {
  if (Platform.OS !== 'web') {
    await Share.share({ title, message: text });
    return;
  }
  const nav = (globalThis as { navigator?: WebNavigator }).navigator;
  const notify = (msg: string) => (globalThis as { alert?: (m: string) => void }).alert?.(msg);
  if (nav?.share) {
    try {
      await nav.share({ title, text });
      return;
    } catch {}
  }
  if (nav?.clipboard) {
    await nav.clipboard.writeText(text);
    notify('Race review copied. Paste it anywhere, Reddit included.');
    return;
  }
  notify(text);
}

export default function RaceReviewScreen() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const { state } = useStore();
  const { ready, get, upsert, remove } = useRaceReviews();
  const [editing, setEditing] = useState(edit === '1');
  const review = get(id);

  if (!review) {
    return (
      <Screen contentStyle={{ alignItems: 'center', paddingTop: 120 }}>
        <Txt v="h2">{ready ? 'Review not found' : 'Loading…'}</Txt>
        {ready && <Button title="Back" onPress={() => router.back()} style={{ marginTop: S.lg }} />}
      </Screen>
    );
  }

  const set = (patch: Partial<RaceReview>) => upsert({ ...review, ...patch });
  const setRace = (patch: Partial<RaceReview['race']>) => set({ race: { ...review.race, ...patch } });
  const share = () => {
    tap('success');
    shareMarkdown(review.race.name || 'Race review', reviewToMarkdown(review)).catch(() => {});
  };
  const refreshBlock = () => {
    if (state.plan) set({ blockSummary: summariseBlock(state.plan, state.runs, review.race.date) });
  };
  const confirmDelete = () => {
    const go = () => {
      remove(review.id);
      router.back();
    };
    if (Platform.OS === 'web') {
      const ok = (globalThis as { confirm?: (m: string) => boolean }).confirm?.('Delete this race review?');
      if (ok) go();
      return;
    }
    Alert.alert('Delete this race review?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: S.md }}>
        <CloseButton icon="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/race-review'))} />
        <View style={{ flexDirection: 'row', gap: S.lg, alignItems: 'center' }}>
          <Button variant="ghost" title={editing ? 'Done' : 'Edit'} icon={editing ? 'checkmark' : 'create-outline'} color={C.xp} onPress={() => setEditing((e) => !e)} />
          <Button variant="ghost" title="Share" icon="share-outline" onPress={share} />
        </View>
      </View>

      <RaceHeader review={review} editing={editing} setRace={setRace} setRating={(rating) => set({ rating })} />

      <SectionTitle>Goals</SectionTitle>
      <Card style={{ gap: S.md }}>
        {review.goals.map((g, i) => {
          const update = (patch: Partial<typeof g>) => set({ goals: review.goals.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
          if (!editing && !g.description.trim()) return null;
          return (
            <View key={g.label} style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
              <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: C.brandTint, alignItems: 'center', justifyContent: 'center' }}>
                <Txt v="h3" color={C.brand}>{g.label}</Txt>
              </View>
              {editing ? (
                <Field value={g.description} onChange={(description) => update({ description })} placeholder={['e.g. Sub 1:45', 'e.g. A PB', 'e.g. Finish strong'][i]} style={{ flex: 1 }} />
              ) : (
                <Txt v="body" style={{ flex: 1 }}>{g.description}</Txt>
              )}
              <Pressable
                disabled={!editing}
                hitSlop={8}
                onPress={() => {
                  tap();
                  update({ achieved: g.achieved === null ? true : g.achieved ? false : null });
                }}>
                <Pill
                  icon={g.achieved === null ? 'help' : g.achieved ? 'checkmark' : 'close'}
                  text={g.achieved === null ? (editing ? 'Hit?' : '–') : g.achieved ? 'Yes' : 'No'}
                  color={g.achieved === null ? C.muted : g.achieved ? C.successDark : C.danger}
                  tint={g.achieved === null ? C.bg : g.achieved ? C.successTint : '#FDECEC'}
                />
              </Pressable>
            </View>
          );
        })}
        {!editing && !review.goals.some((g) => g.description.trim()) && <Txt v="small" color={C.muted}>No goals written.</Txt>}
        {editing && <Txt v="tiny" color={C.muted}>A is the dream, B the realistic target, C the one you’d still be happy with. Tap the pill to mark it.</Txt>}
      </Card>

      <SplitsCard review={review} editing={editing} setSplits={(splits) => set({ splits })} />

      <SectionTitle right={editing && state.plan ? <Button variant="ghost" title="Refresh" icon="refresh" color={C.xp} onPress={refreshBlock} /> : undefined}>
        Training block
      </SectionTitle>
      {review.blockSummary && review.blockSummary.weeks > 0 ? (
        <BlockCard block={review.blockSummary} />
      ) : (
        <Card style={{ alignItems: 'center', gap: S.sm }}>
          <Txt v="small" color={C.muted} center>No training block attached.</Txt>
          {state.plan && <Button title="Attach my plan" icon="attach" size="md" color={C.xp} onPress={refreshBlock} />}
        </Card>
      )}

      {SECTIONS.map((key) => {
        const p = REVIEW_PROMPTS[key];
        const text = review[key];
        if (!editing && !text.trim()) return null;
        return (
          <View key={key}>
            <SectionTitle>{p.title}</SectionTitle>
            {editing ? (
              <Card style={{ gap: S.sm }}>
                <Txt v="h3" style={{ fontSize: 15 }}>{p.prompt}</Txt>
                <View style={{ gap: 2 }}>
                  {p.hints.map((h) => (
                    <Txt key={h} v="small" color={C.muted}>• {h}</Txt>
                  ))}
                </View>
                <Field value={text} onChange={(v) => set({ [key]: v })} placeholder="Write it how you’d tell a friend…" multiline />
              </Card>
            ) : (
              <Card>
                <Txt v="body">{text.trim()}</Txt>
              </Card>
            )}
          </View>
        );
      })}

      <Button title="Share race review" icon="share-social" onPress={share} style={{ marginTop: S.xl }} />
      {editing && <Button variant="ghost" title="Delete review" icon="trash-outline" color={C.danger} onPress={confirmDelete} style={{ marginTop: S.sm }} />}
      <Txt v="tiny" color={C.muted} center style={{ marginTop: S.md }}>Shares as markdown, ready to paste into a Reddit race report.</Txt>
    </Screen>
  );
}

function RaceHeader({
  review,
  editing,
  setRace,
  setRating,
}: {
  review: RaceReview;
  editing: boolean;
  setRace: (patch: Partial<RaceReview['race']>) => void;
  setRating: (r: RaceReview['rating']) => void;
}) {
  const { race } = review;
  const named = DISTANCES.find((d) => Math.abs(RACE_KM[d] - race.distanceKm) < 0.05);

  if (!editing) {
    return (
      <Rise>
        <Card color={C.brandTint} border="#FFD2BD">
          <Txt v="label" color={C.brand}>{distanceLabel(race.distanceKm)} · {prettyDate(race.date)} {race.date.slice(0, 4)}</Txt>
          <Txt v="h1" style={{ marginTop: S.xs }}>{race.name.trim() || 'Untitled race'}</Txt>
          {race.location ? <Txt v="small" color={C.inkSoft}>{race.location}</Txt> : null}
          <View style={{ flexDirection: 'row', marginTop: S.lg }}>
            <Stat value={race.resultSec ? formatDuration(race.resultSec) : '–'} label="TIME" color={C.brand} />
            <Stat value={race.resultSec ? paceFor(race.resultSec, race.distanceKm).replace('/km', '') : '–'} label="PACE /KM" color={C.ink} />
            <Stat value={race.placing?.trim() || '–'} label="PLACE" color={C.xp} />
          </View>
          {review.rating && <Stars value={review.rating} style={{ marginTop: S.md }} />}
        </Card>
      </Rise>
    );
  }

  return (
    <Card style={{ gap: S.md }}>
      <Labelled label="Race name">
        <Field value={race.name} onChange={(name) => setRace({ name })} placeholder="e.g. Singapore Marathon" />
      </Labelled>
      <View style={{ flexDirection: 'row', gap: S.md }}>
        <Labelled label="Date" style={{ flex: 1 }}>
          <DraftField
            value={race.date}
            placeholder="yyyy-mm-dd"
            commit={(t) => {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
              setRace({ date: t });
              return true;
            }}
          />
        </Labelled>
        <Labelled label="Location" style={{ flex: 1 }}>
          <Field value={race.location ?? ''} onChange={(location) => setRace({ location })} placeholder="City" />
        </Labelled>
      </View>
      <Labelled label="Distance">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, alignItems: 'center' }}>
          {DISTANCES.map((d) => (
            <Chip key={d} label={DISTANCE_CHIP[d]} selected={named === d} onPress={() => setRace({ distanceKm: RACE_KM[d] })} />
          ))}
          <DraftField
            value={named ? '' : String(race.distanceKm)}
            placeholder="km"
            keyboardType="decimal-pad"
            style={{ width: 80 }}
            commit={(t) => {
              const km = Number(t.replace(',', '.'));
              if (!(km > 0)) return false;
              setRace({ distanceKm: km });
              return true;
            }}
          />
        </View>
      </Labelled>
      <View style={{ flexDirection: 'row', gap: S.md }}>
        <Labelled label="Finish time" style={{ flex: 1 }}>
          <DraftField
            value={race.resultSec ? formatDuration(race.resultSec) : ''}
            placeholder="h:mm:ss"
            keyboardType="numbers-and-punctuation"
            commit={(t) => {
              const sec = t ? parseDuration(t) : undefined;
              if (sec === null || sec === 0) return false;
              setRace({ resultSec: sec });
              return true;
            }}
          />
        </Labelled>
        <Labelled label="Placing" style={{ flex: 1 }}>
          <Field value={race.placing ?? ''} onChange={(placing) => setRace({ placing })} placeholder="e.g. 112 / 2400" />
        </Labelled>
      </View>
      <Labelled label="How did it feel overall?">
        <Stars value={review.rating ?? 0} onChange={setRating} />
      </Labelled>
    </Card>
  );
}

function SplitsCard({ review, editing, setSplits }: { review: RaceReview; editing: boolean; setSplits: (s: RaceReview['splits']) => void }) {
  const { splits } = review;
  if (!editing && splits.length === 0) return null;
  const totals = splits.reduce<number[]>((acc, s) => [...acc, (acc[acc.length - 1] ?? 0) + s.timeSec], []);
  const fastest = splits.length > 1 ? Math.min(...splits.map((s) => s.timeSec)) : -1;
  return (
    <>
      <SectionTitle>Splits</SectionTitle>
      <Card style={{ gap: S.sm }}>
        {splits.map((s, i) => {
          const update = (patch: Partial<typeof s>) => setSplits(splits.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
              {editing ? (
                <>
                  <Field value={s.label} onChange={(label) => update({ label })} placeholder="Split" style={{ flex: 1 }} />
                  <DraftField
                    value={formatDuration(s.timeSec)}
                    placeholder="m:ss"
                    keyboardType="numbers-and-punctuation"
                    style={{ width: 96 }}
                    commit={(t) => {
                      const sec = parseDuration(t);
                      if (sec === null) return false;
                      update({ timeSec: sec });
                      return true;
                    }}
                  />
                  <CloseButton icon="remove-circle-outline" color={C.danger} onPress={() => setSplits(splits.filter((_, j) => j !== i))} />
                </>
              ) : (
                <>
                  <Txt v="h3" style={{ flex: 1, fontSize: 15 }}>{s.label}</Txt>
                  <Txt v="h3" color={s.timeSec === fastest ? C.successDark : C.ink} style={{ width: 80, textAlign: 'right' }}>{formatDuration(s.timeSec)}</Txt>
                  <Txt v="small" color={C.muted} style={{ width: 80, textAlign: 'right' }}>{formatDuration(totals[i])}</Txt>
                </>
              )}
            </View>
          );
        })}
        {editing && (
          <Button
            title="Add split"
            icon="add"
            size="md"
            variant="outline"
            color={C.brand}
            onPress={() => {
              const last = splits[splits.length - 1];
              setSplits([...splits, { label: `${splits.length + 1} km`, timeSec: last?.timeSec ?? 300 }]);
            }}
          />
        )}
        {editing && <Txt v="tiny" color={C.muted}>Per km, per 5 km or per mile: whatever your watch gave you. Times are each split, not the running total.</Txt>}
      </Card>
    </>
  );
}

function BlockCard({ block }: { block: BlockSummary }) {
  const max = Math.max(1, ...block.weeksKm);
  const types = Object.entries(block.workoutsByType).sort((a, b) => b[1] - a[1]);
  return (
    <Card>
      <View style={{ flexDirection: 'row' }}>
        <Stat value={`${block.weeks}`} label="WEEKS" color={C.xp} />
        <Stat value={`${block.totalKm}`} label="TOTAL KM" color={C.brand} />
        <Stat value={`${block.runs}`} label="RUNS" color={C.flame} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 4, marginTop: S.lg }}>
        {block.weeksKm.map((km, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 110 }}>
            {km === block.peakWeekKm && km > 0 && <Txt v="tiny" color={C.brand}>{km}</Txt>}
            <View style={{ width: '80%', maxWidth: 18, height: Math.max(3, (km / max) * 88), borderRadius: 5, backgroundColor: km === block.peakWeekKm ? C.brand : C.brand + '66' }} />
            <Txt v="tiny" color={C.muted} style={{ marginTop: 2, fontSize: 9 }}>{i + 1}</Txt>
          </View>
        ))}
      </View>
      <Txt v="tiny" color={C.muted} center style={{ marginTop: 2 }}>KM PER WEEK</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.lg }}>
        <Pill icon="trending-up" text={`Peak ${block.peakWeekKm} km`} color={C.brand} tint={C.brandTint} />
        <Pill icon="trail-sign" text={`Longest ${block.longestRunKm} km`} color="#3B82F6" tint="#EAF2FF" />
        <Pill icon="flame" text={`${block.keptWeeks} of ${block.weeks} weeks kept`} color={C.flame} tint={C.warnTint} />
      </View>
      {types.length > 0 && (
        <View style={{ marginTop: S.lg, gap: S.sm }}>
          {types.map(([k, n]) => {
            const meta = k in CATALOG ? CATALOG[k as WorkoutType] : undefined;
            return (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
                <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: meta?.tint ?? C.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={meta?.icon ?? 'add'} size={16} color={meta?.color ?? C.muted} />
                </View>
                <Txt v="small" style={{ flex: 1, fontFamily: F.bold }}>{typeLabel(k)}</Txt>
                <Txt v="h3" color={C.inkSoft} style={{ fontSize: 15 }}>×{n}</Txt>
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}

function Stars({ value, onChange, style }: { value: number; onChange?: (r: RaceReview['rating']) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', gap: 6 }, style]}>
      {([1, 2, 3, 4, 5] as const).map((n) => (
        <Pressable
          key={n}
          disabled={!onChange}
          hitSlop={4}
          onPress={() => {
            tap();
            onChange?.(n === value ? undefined : n);
          }}>
          <Icon name={n <= value ? 'star' : 'star-outline'} size={onChange ? 30 : 20} color={n <= value ? C.flame : C.lineDark} />
        </Pressable>
      ))}
    </View>
  );
}

function Labelled({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Txt v="label" color={C.muted} style={{ fontSize: 11 }}>{label}</Txt>
      {children}
    </View>
  );
}

const inputStyle = {
  fontFamily: F.regular,
  fontSize: 16,
  color: C.ink,
  backgroundColor: C.bg,
  borderWidth: 2,
  borderColor: C.line,
  borderRadius: R.sm,
  paddingHorizontal: S.md,
  paddingVertical: 10,
} as const;

function Field({ value, onChange, placeholder, multiline, style }: { value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; style?: StyleProp<TextStyle> }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={C.muted}
      multiline={multiline}
      style={[inputStyle, multiline && { minHeight: 140, textAlignVertical: 'top' }, style]}
    />
  );
}

/** Text field that keeps its own draft and only saves valid input on blur. */
function DraftField({ value, commit, placeholder, keyboardType, style }: { value: string; commit: (t: string) => boolean; placeholder?: string; keyboardType?: KeyboardTypeOptions; style?: StyleProp<TextStyle> }) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [bad, setBad] = useState(false);
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  const done = () => {
    if (draft === value) return setBad(false);
    const ok = commit(draft.trim());
    setBad(!ok);
  };
  return (
    <TextInput
      value={draft}
      onChangeText={setDraft}
      onBlur={done}
      onSubmitEditing={done}
      placeholder={placeholder}
      placeholderTextColor={C.muted}
      keyboardType={keyboardType}
      style={[inputStyle, bad && { borderColor: C.danger }, style]}
    />
  );
}
