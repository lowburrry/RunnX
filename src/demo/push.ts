/** Reminders in the demo: the switches work, but no permission is asked and nothing is ever sent. */
import type { PushServer, PushSupport } from '@/lib/push';

export const pushSupport = (): PushSupport => 'ready';
export const pushAllowed = () => true;
export const askPermission = async () => 'granted' as const;
export const checkServer = async (): Promise<PushServer> => ({ connected: true, settings: null });
export const connectDevice = async () => {};
export const disconnectDevice = async () => {};
