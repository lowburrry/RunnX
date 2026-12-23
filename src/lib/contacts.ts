import { Contact, ContactField, requestPermissionsAsync } from 'expo-contacts';

export const canReadContacts = true;

/** Email addresses from the phone's contacts, or null if the runner said no. */
export async function contactEmails(): Promise<string[] | null> {
  const { granted } = await requestPermissionsAsync();
  if (!granted) return null;
  const contacts = await Contact.getAllDetails([ContactField.EMAILS]);
  return contacts.flatMap((c) => c.emails.flatMap((e) => (e.address ? [e.address] : [])));
}
