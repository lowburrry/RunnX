/**
 * Rule explanations, placed where they matter: a small info icon opens a
 * sheet that says what the rule asks, why it exists and how to follow it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { ruleById, type Evidence, type Tier } from '@/domain/guardrails';

import { Sheet } from './chrome';
import { Button, Icon, Pill, Txt, tap } from './kit';
import { C, F, R, S } from './theme';

export const TIER_STYLE: Record<Tier, { icon: string; color: string; bg: string; border: string; label: string; note: string }> = {
  absolute: { icon: 'shield', color: '#B91C1C', bg: '#FEECEC', border: '#FBC4C4', label: 'Always applies', note: 'RunnX won’t save a week that breaks this, and offers a fix instead.' },
  guideline: { icon: 'information-circle', color: '#B45309', bg: C.warnTint, border: '#FCD9A0', label: 'Guideline', note: 'RunnX warns you, but the choice is yours.' },
  tip: { icon: 'bulb', color: C.successDark, bg: C.successTint, border: '#BBF0CF', label: 'Tip', note: 'A short lesson, shown when it’s useful.' },
};

const EVIDENCE_NOTE: Record<Evidence, string> = {
  Strong: 'Strong evidence: backed by meta-analyses or expert consensus.',
  Moderate: 'Moderate evidence: large studies or clear physiology.',
  Limited: 'Limited evidence: small or mixed studies, so treat it as a sensible default.',
  'Coaching practice': 'Coaching practice: how proven coaches and top runners train.',
};

/** Small info icon that explains one rule. */
export function RuleInfo({ id, color = C.muted, size = 18, label }: { id: string; color?: string; size?: number; label?: string }) {
  const [open, setOpen] = useState(false);
  if (!ruleById(id)) return null;
  return (
    <>
      <Pressable hitSlop={10} onPress={() => { tap(); setOpen(true); }} accessibilityRole="button" accessibilityLabel="Why this rule">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="information-circle-outline" size={size} color={color} />
          {label && <Txt v="tiny" color={color}>{label}</Txt>}
        </View>
      </Pressable>
      <RuleSheet id={open ? id : null} onClose={() => setOpen(false)} />
    </>
  );
}

/** The full explanation of a rule: what, why, how, and how sure we are. */
export function RuleSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const rule = id ? ruleById(id) : undefined;
  if (!rule) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;
  const t = TIER_STYLE[rule.tier];
  return (
    <Sheet visible onClose={onClose}>
      <ScrollView style={{ maxHeight: 520 }} contentContainerStyle={{ gap: S.lg }}>
        <View style={{ gap: S.sm }}>
          <Pill icon={t.icon} text={t.label} color={t.color} tint={t.bg} />
          <Txt v="h2">{rule.title}</Txt>
          <Txt v="small" color={C.inkSoft}>{t.note}</Txt>
        </View>
        <Section icon="help-circle" title="Why it matters" color="#3B82F6" text={rule.why} />
        {rule.how && <Section icon="footsteps" title="How to follow it" color={C.success} text={rule.how} />}
        <View style={{ backgroundColor: C.bg, borderRadius: R.md, padding: S.md, gap: 4 }}>
          <Txt v="tiny" color={C.muted}>HOW SURE ARE WE</Txt>
          <Txt v="small" color={C.inkSoft}>{EVIDENCE_NOTE[rule.evidence]}</Txt>
          {rule.source && <Txt v="tiny" color={C.muted}>Source: {rule.source}</Txt>}
        </View>
        <Button
          title="All training principles"
          icon="school"
          variant="ghost"
          color={C.xp}
          onPress={() => { onClose(); setTimeout(() => router.push('/principles'), 220); }}
        />
      </ScrollView>
    </Sheet>
  );
}

function Section({ icon, title, color, text }: { icon: string; title: string; color: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: S.md }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: color + '1A', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={18} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt v="h3" style={{ fontSize: 15 }}>{title}</Txt>
        <Txt v="small" color={C.inkSoft} style={{ fontFamily: F.regular }}>{text}</Txt>
      </View>
    </View>
  );
}
