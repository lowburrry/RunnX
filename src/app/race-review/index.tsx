/**
 * Race reviews: the runner's race reports, each with the training block that
 * led up to it attached. Modelled on r/AdvancedRunning race reports.
 */
import { router } from 'expo-router';
import { View } from 'react-native';

import { todayISO, prettyDate } from '@/domain/dates';
import { distanceLabel, emptyReview, formatDuration, goalsHit, paceFor, RACE_KM, summariseBlock } from '@/domain/raceReview';
import { newReviewId, useRaceReviews } from '@/state/raceReviews';
import { useStore } from '@/state/store';
import { CloseButton, Screen } from '@/ui/chrome';
import { Button, Card, Icon, Pill, Rise, SectionTitle, Txt } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';

export default function RaceReviews() {
  const { state } = useStore();
  const { ready, reviews, upsert } = useRaceReviews();

  const write = () => {
    const race = state.goal.race;
    const today = todayISO();
    const date = race && race.date <= today ? race.date : today;
    const id = newReviewId();
    upsert(
      emptyReview({
        id,
        date,
        distanceKm: race ? RACE_KM[race.distance] : 10,
        blockSummary: state.plan ? summariseBlock(state.plan, state.runs, date) : undefined,
      }),
    );
    router.push(`/race-review/${id}?edit=1`);
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: S.md }}>
        <CloseButton icon="chevron-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/progress'))} />
      </View>
      <Txt v="h1">Race reviews</Txt>
      <Txt v="body" color={C.inkSoft} style={{ marginTop: S.xs }}>
        Write up how it went, with your training block attached. Share it so others can see how you built it.
      </Txt>

      <Rise delay={60} style={{ marginTop: S.lg }}>
        <Card color={C.xpTint} border="#D9D3FF" style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
          <Icon name="document-text" size={28} color={C.xp} />
          <Txt v="small" color={C.xp} style={{ flex: 1, fontFamily: F.bold }}>
            Goals, splits, training, pre-race, race, post-race. The same shape runners use on r/AdvancedRunning.
          </Txt>
        </Card>
      </Rise>

      <Button title="Write a race review" icon="create" onPress={write} style={{ marginTop: S.lg }} />

      <SectionTitle>Your reviews</SectionTitle>
      {ready && reviews.length === 0 && (
        <Card style={{ alignItems: 'center', paddingVertical: S.xl }}>
          <Icon name="ribbon" size={40} color={C.lineDark} />
          <Txt v="h3" color={C.muted} style={{ marginTop: S.sm }}>No reviews yet</Txt>
          <Txt v="small" color={C.muted} center style={{ maxWidth: 260 }}>After your next race, write it up while it is fresh.</Txt>
        </Card>
      )}
      <View style={{ gap: S.md }}>
        {reviews.map((r, i) => {
          const g = goalsHit(r);
          return (
            <Rise key={r.id} delay={i * 50}>
              <Card onPress={() => router.push(`/race-review/${r.id}`)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
                  <View style={{ width: 48, height: 48, borderRadius: R.tile, backgroundColor: C.brandTint, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="trophy" size={24} color={C.brand} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt v="h3" numberOfLines={1}>{r.race.name.trim() || 'Untitled race'}</Txt>
                    <Txt v="small" color={C.muted}>
                      {prettyDate(r.race.date)} {r.race.date.slice(0, 4)} · {distanceLabel(r.race.distanceKm)}
                    </Txt>
                  </View>
                  {r.race.resultSec ? (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Txt v="h3" color={C.brand}>{formatDuration(r.race.resultSec)}</Txt>
                      <Txt v="tiny" color={C.muted}>{paceFor(r.race.resultSec, r.race.distanceKm)}</Txt>
                    </View>
                  ) : null}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.md }}>
                  {g.total > 0 && <Pill icon="flag" text={`${g.hit} of ${g.total} goals`} color={C.successDark} tint={C.successTint} />}
                  {r.blockSummary && r.blockSummary.weeks > 0 && (
                    <Pill icon="bar-chart" text={`${r.blockSummary.weeks} wk block · ${r.blockSummary.totalKm} km`} color={C.xp} tint={C.xpTint} />
                  )}
                  {r.rating && <Pill icon="star" text={`${r.rating}/5`} color={C.flame} tint={C.brandTint} />}
                </View>
              </Card>
            </Rise>
          );
        })}
      </View>
    </Screen>
  );
}
