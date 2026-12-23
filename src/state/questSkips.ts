/**
 * Optional quests the runner chose to skip, kept on this device. One shared
 * in-memory copy, so every screen agrees.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

import { supabase } from '@/lib/supabase';

const STORAGE_KEY = 'runnx/questSkips/v1';

interface Snapshot {
  ready: boolean;
  ids: string[];
}

let snapshot: Snapshot = { ready: false, ids: [] };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(ids: string[]) {
  snapshot = { ready: true, ids };
  listeners.forEach((l) => l());
}

function load() {
  loading ??= AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => emit(raw ? (JSON.parse(raw) as string[]) : []))
    .catch(() => emit([]));
  return loading;
}

async function save(change: (ids: string[]) => string[]) {
  await load();
  emit(change(snapshot.ids));
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot.ids)).catch(() => {});
}

export const skipQuest = (id: string) => save((ids) => [...ids.filter((x) => x !== id), id]);
export const restoreQuest = (id: string) => save((ids) => ids.filter((x) => x !== id));

// The next runner on this device decides for themselves.
supabase?.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') save(() => []);
});

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

const getSnapshot = () => snapshot;

export function useQuestSkips(): Snapshot {
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    load();
  }, []);
  return current;
}
