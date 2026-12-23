import AsyncStorage from '@react-native-async-storage/async-storage';

/** Where the app keeps things on this device. The demo build has its own drawer. */
const storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem' | 'getAllKeys' | 'multiRemove'> =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  process.env.EXPO_PUBLIC_DEMO === '1' ? (require('@/demo/storage') as typeof import('@/demo/storage')).default : AsyncStorage;

export default storage;
