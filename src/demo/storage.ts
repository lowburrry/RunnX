/**
 * Storage for the demo build. Every key gets its own prefix, so the demo never
 * sees or touches data from the real app, and the sample is laid out before
 * anything reads it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { todayISO } from '@/domain/dates';
import { DEFAULT_REMINDERS } from '@/domain/reminders';

import { ACCOUNTS_KEY, emptyAccounts, sampleAccounts } from './accounts';
import { INVITE, SAMPLE_ME } from './people';
import { buildSample } from './sample';

const PREFIX = 'runnx-demo/';
const START_KEY = `${PREFIX}start`;

/** sample: the sample runner, built again each new day. new: someone starting from zero, who stays. */
type Start = { as: 'sample'; day: string } | { as: 'new' };

async function clear() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
}

async function layOut(start: Start) {
  await clear();
  const entries: Record<string, unknown> = {};
  if (start.as === 'sample') {
    const { state, reviews, routes } = buildSample(start.day);
    entries['runnx/state/v1'] = state;
    entries['runnx/raceReviews/v1'] = reviews;
    entries['runnx/reminders/v1'] = { wanted: true, settings: DEFAULT_REMINDERS };
    entries['runnx/social/v1'] = { invite: INVITE.code };
    entries[ACCOUNTS_KEY] = sampleAccounts(state, start.day);
    for (const [id, route] of Object.entries(routes)) entries[`runnx/route/v1/${id}`] = route;
  } else {
    entries[ACCOUNTS_KEY] = emptyAccounts();
  }
  const pairs = Object.entries(entries).map(([key, value]): [string, string] => [PREFIX + key, JSON.stringify(value)]);
  if (start.as === 'sample') pairs.push([`${PREFIX}runnx/state/v1/owner`, SAMPLE_ME], [`${PREFIX}runnx/state/v1/changedAt`, new Date().toISOString()]);
  await AsyncStorage.multiSet([...pairs, [START_KEY, JSON.stringify(start)]]);
}

async function prepare() {
  const saved = await AsyncStorage.getItem(START_KEY).catch(() => null);
  const start = saved ? (JSON.parse(saved) as Start) : null;
  if (start?.as === 'new' || (start && start.day === todayISO())) return;
  await layOut({ as: 'sample', day: todayISO() });
}

let ready: Promise<void> | undefined;
/** Set while starting again, so late saves from the old runner are dropped. */
let closed = false;

const open = () => (ready ??= prepare());

const storage = {
  getItem: async (key: string) => {
    await open();
    return AsyncStorage.getItem(PREFIX + key);
  },
  setItem: async (key: string, value: string) => {
    await open();
    if (!closed) await AsyncStorage.setItem(PREFIX + key, value);
  },
  removeItem: async (key: string) => {
    await open();
    if (!closed) await AsyncStorage.removeItem(PREFIX + key);
  },
  getAllKeys: async () => {
    await open();
    return (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length));
  },
  multiRemove: async (keys: readonly string[]) => {
    await open();
    if (!closed) await AsyncStorage.multiRemove(keys.map((k) => PREFIX + k));
  },
};

export default storage;

/** Clears the demo and opens it again as the sample runner or as someone new. */
export async function startDemo(as: Start['as']) {
  await open();
  closed = true;
  await layOut(as === 'sample' ? { as, day: todayISO() } : { as });
  window.location.replace('/');
}
