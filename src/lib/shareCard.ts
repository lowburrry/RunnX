/** Sharing a run on iOS and Android. The picture is only drawn on the web for now, so this shares text. */
import { Share } from 'react-native';

import type { CurvePoint } from '@/domain/runCharts';

export interface ShareCard {
  title: string;
  date: string;
  color: string;
  distance: string;
  stats: { label: string; value: string }[];
  pace: CurvePoint[];
  /** Left out unless the runner switches it on. */
  route?: [number, number][][];
}

export interface Picture {
  url: string;
  blob: Blob;
}

/** The picture, or null where it can't be drawn. */
export async function drawCard(_card: ShareCard): Promise<Picture | null> {
  return null;
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

export async function shareCard(card: ShareCard, _picture: Picture | null): Promise<ShareOutcome> {
  const stats = card.stats.map((s) => `${s.label} ${s.value}`).join(', ');
  const { action } = await Share.share({ message: `${card.title}: ${card.distance} km. ${stats}. Recorded with RunnX.` });
  return action === Share.sharedAction ? 'shared' : 'cancelled';
}
