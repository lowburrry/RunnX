/**
 * Push notifications on this device. The web version (push.web.ts) does the
 * work; the native app will schedule reminders on the phone itself.
 */
import type { ReminderSettings } from '@/domain/reminders';

export type PushSupport = 'ready' | 'needs-install' | 'unsupported' | 'blocked' | 'not-connected';

export interface PushServer {
  /** Something is really sending reminders right now. */
  connected: boolean;
  settings: ReminderSettings | null;
}

export const onIPhoneTab = () => false;
export const pushSupport = (): PushSupport => 'unsupported';
export const pushAllowed = () => false;
export const askPermission = async (): Promise<'granted' | 'denied' | 'default'> => 'denied';
export const checkServer = async (): Promise<PushServer> => ({ connected: false, settings: null });
export const connectDevice = async (_settings: ReminderSettings) => {};
export const disconnectDevice = async () => {};
export const sendTestPush = async () => false;
