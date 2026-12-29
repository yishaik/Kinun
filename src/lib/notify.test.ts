import { describe, expect, it } from 'vitest';
import { effectivePhone, isNotifyItem, notesWithoutPhoneLine, notifyCounts, notifyItems, whatsappHref } from './notify';
import type { Item, NewItem } from './types';

let n = 0;
function item(fields: Partial<NewItem> & Pick<NewItem, 'kind' | 'category'>): Item {
  n += 1;
  return {
    title: `item ${n}`,
    notes: '',
    phase: 'labor',
    done: false,
    order: n * 10,
    links: [],
    ...fields,
    id: `id${n}`,
    createdAt: null,
    createdBy: 'u',
    updatedAt: null,
    updatedBy: 'u',
  };
}

describe('notify contacts', () => {
  it('recognizes only task items in a notify category', () => {
    expect(isNotifyItem(item({ kind: 'task', category: 'notify-start' }))).toBe(true);
    expect(isNotifyItem(item({ kind: 'task', category: 'notify-after' }))).toBe(true);
    expect(isNotifyItem(item({ kind: 'task', category: 'family' }))).toBe(false);
    expect(isNotifyItem(item({ kind: 'link', category: 'notify-start' }))).toBe(false);
  });

  it('sorts by timing group, then order, then title — done contacts keep their place', () => {
    const after = item({ kind: 'task', category: 'notify-after', title: 'סבתא', order: 10 });
    const startB = item({ kind: 'task', category: 'notify-start', title: 'ב', order: 20, done: true });
    const startA = item({ kind: 'task', category: 'notify-start', title: 'א', order: 20 });
    const hospital = item({ kind: 'task', category: 'notify-hospital', title: 'אמא', order: 10 });
    const regular = item({ kind: 'task', category: 'family', title: 'משימה רגילה' });
    const list = notifyItems([after, startB, regular, hospital, startA]);
    expect(list.map((i) => i.title)).toEqual(['א', 'ב', 'אמא', 'סבתא']);
  });

  it('counts remaining per group and overall', () => {
    const items = [
      item({ kind: 'task', category: 'notify-start', done: true }),
      item({ kind: 'task', category: 'notify-start' }),
      item({ kind: 'task', category: 'notify-after' }),
      item({ kind: 'task', category: 'family' }),
    ];
    expect(notifyCounts(items)).toEqual({ total: 3, remaining: 2, done: 1 });
    expect(notifyCounts(items, 'notify-start')).toEqual({ total: 2, remaining: 1, done: 1 });
    expect(notifyCounts(items, 'notify-hospital')).toEqual({ total: 0, remaining: 0, done: 0 });
  });
});

describe('effectivePhone (agent-seeded contacts)', () => {
  it('prefers the real phone field', () => {
    expect(effectivePhone({ phone: '050-1111111', notes: 'טלפון: 050-2222222' })).toBe('050-1111111');
  });

  it('parses a leading טלפון line from notes', () => {
    expect(effectivePhone({ phone: null, notes: 'טלפון: 050-1234567' })).toBe('050-1234567');
    expect(effectivePhone({ phone: null, notes: 'טלפון: +972 50-123-4567\nוואטסאפ בלבד' })).toBe('+972 50-123-4567');
    expect(effectivePhone({ phone: undefined, notes: '' })).toBeNull();
  });

  it('ignores a טלפון mention that is not a leading line, and implausible numbers', () => {
    expect(effectivePhone({ phone: null, notes: 'להתקשר לטלפון: 050-1234567' })).toBeNull();
    expect(effectivePhone({ phone: null, notes: 'וואטסאפ בלבד\nטלפון: 050-1234567' })).toBeNull();
    expect(effectivePhone({ phone: null, notes: 'טלפון: 123' })).toBeNull();
  });

  it('strips only the leading טלפון line, keeping the rest of the notes', () => {
    expect(notesWithoutPhoneLine('טלפון: 050-1234567')).toBe('');
    expect(notesWithoutPhoneLine('טלפון: 050-1234567\nוואטסאפ עם תמונה')).toBe('וואטסאפ עם תמונה');
    expect(notesWithoutPhoneLine('וואטסאפ עם תמונה')).toBe('וואטסאפ עם תמונה');
  });
});

describe('whatsappHref', () => {
  it('normalizes Israeli numbers in every common form', () => {
    for (const phone of [
      '050-1234567',
      '0501234567',
      '050 123 4567',
      '(050) 1234567',
      '+972501234567',
      '+972-50-123-4567',
      '972501234567',
      '00972501234567',
      '501234567',
    ]) {
      expect(whatsappHref(phone), phone).toBe('https://wa.me/972501234567');
    }
    expect(whatsappHref('03-6925633')).toBe('https://wa.me/97236925633');
  });

  it('keeps other international numbers', () => {
    expect(whatsappHref('+1 (555) 123-4567')).toBe('https://wa.me/15551234567');
  });

  it('returns null for empty or implausible numbers', () => {
    for (const phone of [null, undefined, '', '   ', '123', '050-123', '*5400', '050-abcdefg', '9720501234567']) {
      expect(whatsappHref(phone), String(phone)).toBeNull();
    }
  });
});
