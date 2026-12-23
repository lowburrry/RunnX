/**
 * Training principles: the running rules behind the plan builder, grouped by
 * area, each with how firm it is, how sure we are and why it exists.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AREAS, RULES, type Area, type Tier } from '@/domain/guardrails';
import { CloseButton } from '@/ui/chrome';
import { Card, Chip, Icon, Pill, Rise, Txt } from '@/ui/kit';
import { C, F, R, S } from '@/ui/theme';
import { TIER_STYLE as SEV } from '@/ui/ruleInfo';

const TIER_NOTE: Record<Tier, string> = {
  absolute: 'The few that protect you from getting hurt. If a week breaks one, RunnX shows why and offers a fix.',
  guideline: 'Good advice with the reason behind it. You decide.',
  tip: 'A short lesson when it’s useful.',
};

const COUNT_LABEL: Record<Tier, string> = { absolute: 'always apply', guideline: 'guidelines', tip: 'tips' };

export default function Principles() {
  const [tier, setTier] = useState<Tier | 'all'>('all');
  const rules = RULES.filter((r) => tier === 'all' || r.tier === tier);
  const count = (t: Tier) => RULES.filter((r) => r.tier === t).length;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 560, alignSelf: 'center', padding: S.lg, paddingBottom: 80 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <CloseButton icon="arrow-back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/plan'))} />
          <Txt v="h1">Training principles</Txt>
        </View>
        <Txt v="body" color={C.inkSoft} style={{ marginTop: S.sm }}>
          You build your own plan. These are the ideas RunnX checks it against, why each one matters, and how sure we are.
        </Txt>

        <View style={{ gap: S.sm, marginTop: S.lg }}>
          {(['absolute', 'guideline', 'tip'] as Tier[]).map((t) => (
            <View key={t} style={{ flexDirection: 'row', gap: S.md, alignItems: 'center' }}>
              <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: SEV[t].bg, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={SEV[t].icon} size={18} color={SEV[t].color} />
              </View>
              <Txt v="small" color={C.inkSoft} style={{ flex: 1 }}>
                <Txt v="small" color={SEV[t].color} style={{ fontFamily: F.black }}>{count(t)} {COUNT_LABEL[t]}. </Txt>
                {TIER_NOTE[t]}
              </Txt>
            </View>
          ))}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.lg }}>
          <Chip label="All" selected={tier === 'all'} onPress={() => setTier('all')} />
          {(['absolute', 'guideline', 'tip'] as Tier[]).map((t) => (
            <Chip key={t} label={SEV[t].label} selected={tier === t} onPress={() => setTier(t)} color={SEV[t].color} />
          ))}
        </View>

        {(Object.keys(AREAS) as Area[]).map((area) => {
          const inArea = rules.filter((r) => r.area === area);
          if (inArea.length === 0) return null;
          return (
            <View key={area} style={{ marginTop: S.xl }}>
              <Txt v="label" color={C.muted}>{AREAS[area]}</Txt>
              <View style={{ gap: S.md, marginTop: S.sm }}>
                {inArea.map((r, i) => {
                  const s = SEV[r.tier];
                  return (
                    <Rise key={r.id} delay={i * 40}>
                      <Card border={r.tier === 'absolute' ? s.border : C.line}>
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: S.md }}>
                          <View style={{ width: 40, height: 40, borderRadius: R.chip, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}>
                            <Icon name="shield-checkmark" size={20} color={s.color} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Txt v="h3" style={{ fontSize: 15 }}>{r.title}</Txt>
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                              <Pill text={s.label} color={s.color} tint={s.bg} />
                              <Pill text={`Evidence: ${r.evidence}`} color={C.inkSoft} tint={C.line} />
                              {r.beginnerSafe && <Pill text="From run one" color={C.xp} tint={C.xpTint} />}
                            </View>
                          </View>
                        </View>
                        <Txt v="small" color={C.inkSoft} style={{ marginTop: S.md }}>{r.why}</Txt>
                        {r.how && <Txt v="small" color={C.inkSoft} style={{ marginTop: 6 }}><Txt v="small" style={{ fontFamily: F.heavy }}>How: </Txt>{r.how}</Txt>}
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md, marginTop: 6 }}>
                          {r.source && <Txt v="tiny" color={C.muted}>Source: {r.source}</Txt>}
                          <Txt v="tiny" color={C.muted}>{r.check ? 'Checked live in your week' : r.appliedBy ? `Where: ${r.appliedBy}` : 'A lesson to keep in mind'}</Txt>
                        </View>
                      </Card>
                    </Rise>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
