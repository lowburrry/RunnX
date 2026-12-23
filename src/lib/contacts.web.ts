interface ContactsManager {
  select: (properties: string[], options: { multiple: boolean }) => Promise<{ email?: string[] }[]>;
}

const manager = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { contacts?: ContactsManager }).contacts;

/** Browsers only offer a picker, and so far that means Chrome on Android. */
export const canReadContacts = !!manager?.select;

/** Email addresses of the people the runner picked, or null if they closed the picker. */
export async function contactEmails(): Promise<string[] | null> {
  if (!manager) return null;
  const picked = await manager.select(['email'], { multiple: true });
  return picked.length ? picked.flatMap((c) => c.email ?? []) : null;
}
