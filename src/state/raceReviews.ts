/**
 * Race reviews on the device, kept apart from the main store for now.
 * One shared in-memory copy so every screen sees the same list; writes to
 * AsyncStorage are batched shortly after changes.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import type { RaceReview } from '@/domain/raceReview';

const STORAGE_KEY = 'runnx/raceReviews/v1';
const SAVE_DELAY_MS = 400;

interface Snapshot {
  ready: boolean;
  reviews: RaceReview[];
}

let snapshot: Snapshot = { ready: false, reviews: [] };
let loading: Promise<void> | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const byRaceDate = (a: RaceReview, b: RaceReview) => b.race.date.localeCompare(a.race.date) || b.createdAt.localeCompare(a.createdAt);

function emit(next: Snapshot) {
  snapshot = next;
  listeners.forEach((l) => l());
}

function load() {
  if (!loading) {
    loading = AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const parsed = raw ? (JSON.parse(raw) as RaceReview[]) : [];
        const pending = new Map(snapshot.reviews.map((r) => [r.id, r]));
        const merged = [...parsed.filter((r) => !pending.has(r.id)), ...pending.values()];
        emit({ ready: true, reviews: merged.sort(byRaceDate) });
      })
      .catch(() => emit({ ready: true, reviews: snapshot.reviews }));
  }
  return loading;
}

function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    load().then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot.reviews))).catch(() => {});
  }, SAVE_DELAY_MS);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const getSnapshot = () => snapshot;

/** Keeps each runner's reviews apart: stashes the current list and loads the next runner's. */
export async function switchReviewOwner(from: string | null, to: string | null) {
  if (from === to) return;
  await load();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  const current = snapshot.reviews;
  emit({ ready: true, reviews: [] });
  if (from) await AsyncStorage.setItem(`${STORAGE_KEY}/${from}`, JSON.stringify(current));
  const raw = to ? await AsyncStorage.getItem(`${STORAGE_KEY}/${to}`) : null;
  const theirs = raw ? (JSON.parse(raw) as RaceReview[]) : [];
  // Reviews written before the runner had a cloud id join the ones already in their account.
  const unowned = from ? [] : current;
  const ids = new Set(unowned.map((r) => r.id));
  emit({ ready: true, reviews: [...theirs.filter((r) => !ids.has(r.id)), ...unowned].sort(byRaceDate) });
  persist();
}

/** Race reviews saved on this device: list, get, upsert, remove. */
export function useRaceReviews() {
  const { ready, reviews } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    load();
  }, []);

  const get = useCallback((id: string) => reviews.find((r) => r.id === id), [reviews]);

  const upsert = useCallback((review: RaceReview) => {
    const rest = snapshot.reviews.filter((r) => r.id !== review.id);
    emit({ ...snapshot, reviews: [...rest, review].sort(byRaceDate) });
    persist();
  }, []);

  const remove = useCallback((id: string) => {
    emit({ ...snapshot, reviews: snapshot.reviews.filter((r) => r.id !== id) });
    persist();
  }, []);

  return { ready, reviews, get, upsert, remove };
}

/** A short unique id for a new review. */
export function newReviewId(): string {
  return `rr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
