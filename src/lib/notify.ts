/**
 * "למי להודיע" — who to notify/update when labor starts, at the hospital, and after the birth.
 *
 * Contacts are stored as ordinary `items` with kind 'task' and one of the notify categories
 * below (title = name, phone, assignee = who updates them, notes = how/what to say,
 * done = already updated). That shape is already allowed by the deployed Firestore rules and
 * the MCP worker, so the feature needs no rules change; a new records kind would. See
 * docs/DATA-MODEL.md. Every task list/count selector excludes these items (progress.ts,
 * TasksPage, LaborPage) so they never pollute the real tasks.
 */
import type { Item, PhaseKey } from './types';

export type NotifyCategory = 'notify-start' | 'notify-hospital' | 'notify-after';

export interface NotifyGroup {
  category: NotifyCategory;
  label: string;
  hint: string;
  /** Phase stored on the item, so phase-based views stay sensible. */
  phase: PhaseKey;
}

/** Timing groups, in the order they happen. Labels match TASK_CATEGORIES in labels.ts. */
export const NOTIFY_GROUPS: NotifyGroup[] = [
  {
    category: 'notify-start',
    label: 'מיד כשהלידה מתחילה',
    hint: 'מי ששומר/ת על הילדים או על הבית, ומי שצריך לצאת לדרך',
    phase: 'labor',
  },
  {
    category: 'notify-hospital',
    label: 'כשהגענו לבית החולים',
    hint: 'מי שמחכה לעדכון שהגעתם והכול בסדר',
    phase: 'labor',
  },
  {
    category: 'notify-after',
    label: 'אחרי הלידה',
    hint: 'משפחה וחברים שמעדכנים כשהתינוק/ת כאן',
    phase: 'hospital',
  },
];

const GROUP_INDEX: Record<string, number> = Object.fromEntries(NOTIFY_GROUPS.map((g, i) => [g.category, i]));

export function notifyGroup(category: string): NotifyGroup | null {
  return NOTIFY_GROUPS.find((g) => g.category === category) ?? null;
}

export function isNotifyItem(item: Pick<Item, 'kind' | 'category'>): boolean {
  return item.kind === 'task' && item.category in GROUP_INDEX;
}

/** All notify contacts, grouped by timing, then by their order inside the group. */
export function notifyItems(items: Item[]): Item[] {
  return items
    .filter(isNotifyItem)
    .sort(
      (a, b) =>
        GROUP_INDEX[a.category] - GROUP_INDEX[b.category] || a.order - b.order || a.title.localeCompare(b.title, 'he'),
    );
}

/**
 * Contacts seeded by an agent through an older MCP worker (which stripped `phone` for
 * tasks) carry the number as a leading notes line: "טלפון: 050-1234567". The page reads
 * it from there, and the first edit in the app migrates it into the real phone field.
 */
const PHONE_LINE = /^טלפון:\s*(\+?[\d][\d\-() ]*?)\s*(?:\r?\n|$)/;

export function effectivePhone(item: Pick<Item, 'phone' | 'notes'>): string | null {
  if (item.phone) return item.phone;
  const m = PHONE_LINE.exec(item.notes ?? '');
  if (!m) return null;
  const digits = m[1].replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15 ? m[1].trim() : null;
}

/** Notes with the leading "טלפון: …" line removed (the rest is kept as-is). */
export function notesWithoutPhoneLine(notes: string): string {
  return notes.replace(PHONE_LINE, '');
}

export interface NotifyCounts {
  total: number;
  /** Not yet updated. */
  remaining: number;
  done: number;
}

export function notifyCounts(items: Item[], category?: NotifyCategory): NotifyCounts {
  const list = notifyItems(items).filter((i) => !category || i.category === category);
  const done = list.filter((i) => i.done).length;
  return { total: list.length, remaining: list.length - done, done };
}

/**
 * WhatsApp deep link for a phone number, or null when the number can't be one.
 * Israeli numbers are normalized to international form: 050-1234567, +972-50-1234567
 * and 972501234567 all become https://wa.me/972501234567. Other international
 * numbers (with a leading +) pass through as digits.
 */
export function whatsappHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const raw = phone.trim();
  if (!raw || /[^\d+\-() ]/.test(raw)) return null; // letters, *, #… — not a dialable person
  const international = raw.startsWith('+') || raw.startsWith('00');
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);

  if (digits.startsWith('972')) {
    // Israel: 972 + 8 (landline) or 9 (mobile) digits, subscriber part never starts with 0.
    if (digits.length < 11 || digits.length > 12 || digits[3] === '0') return null;
  } else if (digits.startsWith('0')) {
    // Local Israeli form: 0 + 8–9 digits.
    if (digits.length < 9 || digits.length > 10) return null;
    digits = `972${digits.slice(1)}`;
  } else if (digits.length === 9 && digits.startsWith('5')) {
    // Israeli mobile without the leading 0.
    digits = `972${digits}`;
  } else if (!international || digits.length < 10 || digits.length > 15) {
    return null;
  }
  return `https://wa.me/${digits}`;
}
