import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';

/** A link into RunnX. Phones without the app need the web address, set in EXPO_PUBLIC_WEB_URL. */
export function appLink(path: string): string {
  if (Platform.OS === 'web') return window.location.origin + path;
  const site = process.env.EXPO_PUBLIC_WEB_URL;
  return site ? site.replace(/\/$/, '') + path : Linking.createURL(path);
}

/** Opens the share sheet, or copies the text where there isn't one. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (Platform.OS !== 'web') return (await Share.share({ message: text })).action === Share.dismissedAction ? 'cancelled' : 'shared';
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
