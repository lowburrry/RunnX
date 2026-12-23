/**
 * Phone GPS on iOS and Android. Recording goes through a background task, so it
 * can keep going with the screen locked: a foreground service on Android, the
 * location background mode on iOS. Both need a development or store build.
 */
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { Linking } from 'react-native';

import type { Fix } from '@/domain/runMath';

export type GpsPermission = 'granted' | 'ask' | 'denied' | 'unavailable';
export type GpsError = 'denied' | 'unavailable' | 'lost';
export interface GpsHandlers {
  onFix: (fix: Fix) => void;
  onError: (e: GpsError) => void;
}

const TASK = 'runnx-record';
let background: GpsHandlers | null = null;
let taskQueue: Promise<void> = Promise.resolve();

const toFix = ({ coords, timestamp }: Location.LocationObject): Fix =>
  ({ t: timestamp, lat: coords.latitude, lon: coords.longitude, acc: coords.accuracy, alt: coords.altitude, altAcc: coords.altitudeAccuracy });

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error) background?.onError('lost');
  else data?.locations.forEach((location) => background?.onFix(toFix(location)));
});

export async function gpsPermission(): Promise<GpsPermission> {
  if (!(await Location.hasServicesEnabledAsync())) return 'unavailable';
  const p = await Location.getForegroundPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'ask' : 'denied';
}

/** Asks for permission when needed, then starts watching. */
export function startGps(handlers: GpsHandlers, recording: boolean): () => void {
  let stopped = false;
  let watch: Location.LocationSubscription | undefined;
  const onFix = (location: Location.LocationObject) => { if (!stopped) handlers.onFix(toFix(location)); };
  const onError = (error: GpsError) => { if (!stopped) handlers.onError(error); };
  const quality = { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 };
  (async () => {
    if (!(await Location.requestForegroundPermissionsAsync()).granted) return onError('denied');
    if (stopped) return;
    if (recording) {
      const start = taskQueue.then(async () => {
        if (stopped) return;
        background = handlers;
        await Location.startLocationUpdatesAsync(TASK, {
          ...quality,
          activityType: Location.ActivityType.Fitness,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          foregroundService: { notificationTitle: 'RunnX is recording your run', notificationBody: 'Open RunnX to pause or finish.', notificationColor: '#FF6B2C', killServiceOnDestroy: true },
        });
      });
      taskQueue = start.catch(() => {});
      try {
        await start;
        return;
      } catch {
        if (background === handlers) background = null;
      }
    }
    if (stopped) return;
    const sub = await Location.watchPositionAsync(quality, onFix, () => onError('lost'));
    if (stopped) sub.remove();
    else watch = sub;
  })().catch(() => onError('unavailable'));
  return () => {
    stopped = true;
    watch?.remove();
    if (recording) {
      if (background === handlers) background = null;
      taskQueue = taskQueue.then(async () => {
        if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
      }).catch(() => {});
    }
  };
}

export const openGpsSettings: (() => void) | null = () => {
  Linking.openSettings().catch(() => {});
};
