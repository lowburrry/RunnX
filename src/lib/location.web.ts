/**
 * Browser GPS. Uses the browser's own geolocation: expo-location's web version
 * drops errors and doesn't ask for high accuracy.
 */
import type { Fix } from '@/domain/runMath';
import type { GpsHandlers, GpsPermission } from './location';

export async function gpsPermission(): Promise<GpsPermission> {
  if (!('geolocation' in navigator) || !window.isSecureContext) return 'unavailable';
  try {
    const { state } = await navigator.permissions.query({ name: 'geolocation' });
    return state === 'prompt' ? 'ask' : state;
  } catch {
    return 'ask';
  }
}

/** Starts watching. The browser shows its own permission question the first time. */
export function startGps({ onFix, onError }: GpsHandlers, _recording: boolean): () => void {
  if (!('geolocation' in navigator) || !window.isSecureContext) {
    onError('unavailable');
    return () => {};
  }
  const id = navigator.geolocation.watchPosition(
    ({ coords, timestamp }) => {
      const now = Date.now();
      const fix: Fix = {
        // Some browsers have reported times on a different clock.
        t: Math.abs(timestamp - now) < 60000 ? timestamp : now,
        lat: coords.latitude,
        lon: coords.longitude,
        acc: coords.accuracy,
        alt: coords.altitude,
        altAcc: coords.altitudeAccuracy,
      };
      onFix(fix);
    },
    (e) => onError(e.code === e.PERMISSION_DENIED ? 'denied' : 'lost'),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
  );
  return () => navigator.geolocation.clearWatch(id);
}

/** No web page can open the phone's settings. */
export const openGpsSettings: (() => void) | null = null;
