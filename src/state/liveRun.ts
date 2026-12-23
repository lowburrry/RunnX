/**
 * The run in progress, kept outside React so it survives moving between
 * screens. It is saved every few seconds, so a crash or a reload can pick it up.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

import { buildRoute, type RouteData } from '@/data/routes';
import { advance, autoPauses, skipStep, summarise, type LiveRun, type RunSetup, type RunSummary } from '@/domain/recorder';
import { WEAK_ACCURACY_M, activeAt, addFix, fullTrack, newTracker, pauseTracker, resumeTracker, type Fix } from '@/domain/runMath';
import { startGps, type GpsError } from '@/lib/location';

const KEY = 'runnx/liveRun/v1';
const SAVE_EVERY_MS = 4000;
/** After a longer break we ask before counting on, instead of assuming the run went on. */
const ASK_AFTER_MS = 10 * 60000;

export interface Gps {
  on: boolean;
  error?: GpsError;
  /** Accuracy in metres and time of the last position, good or not. */
  acc?: number;
  at?: number;
}

interface Snapshot {
  loaded: boolean;
  run: LiveRun | null;
  gps: Gps;
  /** False when this phone or browser won't let RunnX keep the screen on. */
  screenStaysOn: boolean;
}

let snap: Snapshot = { loaded: false, run: null, gps: { on: false }, screenStaysOn: true };
let loading: Promise<void> | null = null;
let warm = newTracker(false);
let stopGps: (() => void) | null = null;
let ticker: ReturnType<typeof setInterval> | null = null;
let savedAt = 0;
const listeners = new Set<() => void>();

const isRunning = () => snap.run?.tracker.runningSince !== undefined;

function emit(next: Partial<Snapshot>) {
  snap = { ...snap, ...next };
  listeners.forEach((l) => l());
}

function changed(save: boolean) {
  if (!snap.run) return;
  const now = Date.now();
  const run = { ...snap.run };
  if (save || now - savedAt > SAVE_EVERY_MS) {
    savedAt = run.savedAt = now;
    AsyncStorage.setItem(KEY, JSON.stringify(run)).catch(() => {});
  }
  emit({ run });
}

/** Browsers let go of this whenever the page is hidden, so it is asked for again on return. */
function keepScreenOn() {
  activateKeepAwakeAsync('run').then(
    () => emit({ screenStaysOn: true }),
    () => emit({ screenStaysOn: false }),
  );
}

function onFix(fix: Fix) {
  emit({ gps: { on: true, acc: fix.acc ?? undefined, at: fix.t } });
  if (!snap.run) return addFix(warm, fix);
  if (!isRunning()) return;
  addFix(snap.run.tracker, fix);
  changed(advance(snap.run, fix.t));
}

function tick() {
  if (snap.run && isRunning()) {
    if (advance(snap.run, Date.now())) changed(true);
    else if (Date.now() - savedAt > SAVE_EVERY_MS) changed(true);
  }
}

/** Starts looking for GPS. The first time this makes the phone ask for permission. */
export function turnOnGps() {
  stopGps?.();
  emit({ gps: { on: true } });
  let failed = false;
  const stop = startGps({
    onFix,
    onError: (error) => {
      if (error !== 'lost') {
        failed = true;
        stopGps?.();
        stopGps = null;
      }
      emit({ gps: { ...snap.gps, on: error === 'lost', error } });
    },
  }, !!snap.run);
  if (failed) stop();
  else stopGps = stop;
}

/** For leaving the start screen. A run in progress keeps its GPS. */
export function turnOffGps() {
  if (snap.run) return;
  stopGps?.();
  stopGps = null;
  warm = newTracker(false);
  emit({ gps: { on: false } });
}

function load() {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      const run = raw && !snap.run ? (JSON.parse(raw) as LiveRun) : null;
      if (!run) return emit({ loaded: true });
      if (run.tracker.runningSince !== undefined && Date.now() - run.savedAt > ASK_AFTER_MS) {
        pauseTracker(run.tracker, run.savedAt);
        run.recovered = true;
      }
      emit({ loaded: true, run });
      ticker ??= setInterval(tick, 500);
      keepScreenOn();
      if (run.gps) turnOnGps();
    })
    .catch(() => emit({ loaded: true }));
  return loading;
}

export function startRun(setup: RunSetup, gps: boolean) {
  if (snap.run) return;
  const now = Date.now();
  const tracker = { ...warm, autoPause: gps && autoPauses(setup) };
  warm = newTracker(false);
  resumeTracker(tracker, now);
  emit({ run: { ...setup, id: `run-${now}`, startedAt: now, gps, tracker, marks: [0], savedAt: now } });
  if (gps) {
    if (Platform.OS !== 'web' || !stopGps) turnOnGps();
  } else {
    stopGps?.();
    stopGps = null;
    emit({ gps: { on: false } });
  }
  ticker ??= setInterval(tick, 500);
  keepScreenOn();
  changed(true);
}

export function pauseRun() {
  if (!snap.run || !isRunning()) return;
  pauseTracker(snap.run.tracker, Date.now());
  changed(true);
}

export function resumeRun() {
  if (!snap.run) return;
  snap.run.recovered = false;
  resumeTracker(snap.run.tracker, Date.now());
  changed(true);
}

export function nextStep() {
  if (!snap.run) return;
  skipStep(snap.run, Date.now());
  changed(true);
}

/** Ends the recording and hands back what to save. */
export function wrapUp(): { run: LiveRun; summary: RunSummary; route: RouteData | null } | null {
  const run = snap.run;
  if (!run) return null;
  const now = Date.now();
  pauseTracker(run.tracker, now);
  changed(true);
  const summary = summarise(run, now);
  return { run, summary, route: buildRoute(fullTrack(run.tracker, now), run.tracker.gapM, summary.elevationGainM !== undefined) };
}

/** Forgets the run in progress, once it is saved or thrown away. */
export function clearRun() {
  AsyncStorage.removeItem(KEY).catch(() => {});
  if (ticker) clearInterval(ticker);
  ticker = null;
  deactivateKeepAwake('run').catch(() => {});
  emit({ run: null });
  turnOffGps();
}

export type Signal = 'off' | 'denied' | 'unavailable' | 'searching' | 'weak' | 'good';

/** How good GPS is right now, in one word. */
export function signalOf(gps: Gps, now: number): Signal {
  if (gps.error === 'denied' || gps.error === 'unavailable') return gps.error;
  if (!gps.on) return 'off';
  if (!gps.at || now - gps.at > 15000) return 'searching';
  return gps.acc === undefined || gps.acc > WEAK_ACCURACY_M ? 'weak' : 'good';
}

export const elapsedMs = (run: LiveRun, now: number) => activeAt(run.tracker, now);

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getSnapshot = () => snap;

AppState.addEventListener('change', (s) => {
  if (!snap.run) return;
  if (s === 'active') {
    tick();
    keepScreenOn();
  } else changed(true);
});

export function useLiveRun(): Snapshot {
  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    load();
  }, []);
  return value;
}
