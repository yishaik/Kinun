/**
 * "למי להודיע" — the shared list of who to notify/update when labor starts, when we
 * reach the hospital, and after the birth. Filled in ahead of time; during labor each
 * person is ticked off as updated. Contacts are task items in the notify categories
 * (see src/lib/notify.ts) so no Firestore rules change is needed.
 */
import { MessageCircle, Pencil, Phone, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { AssigneeBadge } from '../components/itemMeta';
import { Sheet } from '../components/Sheet';
import { CheckCircle, EmptyState, PageTitle, Section } from '../components/ui';
import { useActions, useHousehold, useSession } from '../data/session';
import { telHref } from '../lib/format';
import { useMembers, type MemberEntry } from '../lib/hooks';
import {
  NOTIFY_GROUPS,
  effectivePhone,
  notesWithoutPhoneLine,
  notifyCounts,
  notifyGroup,
  notifyItems,
  whatsappHref,
  type NotifyCategory,
} from '../lib/notify';
import { nextOrder } from '../lib/seed';
import type { Item } from '../lib/types';

interface ContactValues {
  name: string;
  phone: string;
  category: NotifyCategory;
  /** '' = unassigned, 'both', or a member uid. */
  assignee: string;
  notes: string;
}

const EMPTY: ContactValues = { name: '', phone: '', category: 'notify-start', assignee: '', notes: '' };

export function NotifyPage() {
  const household = useHousehold();
  const { items } = useSession();
  const actions = useActions();
  const members = useMembers(household);
  const [editing, setEditing] = useState<Item | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const contacts = notifyItems(items);
  const counts = notifyCounts(items);

  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  const add = (v: ContactValues) => {
    const group = notifyGroup(v.category);
    if (!group) return;
    actions.addItem({
      kind: 'task',
      category: v.category,
      phase: group.phase,
      title: v.name,
      notes: v.notes,
      phone: v.phone || null,
      assignee: v.assignee || null,
      done: false,
      order: nextOrder(contacts.filter((c) => c.category === v.category)),
      links: [],
      source: null,
      seedId: null,
      dueWeek: null,
      dueDaysAfterBirth: null,
      priority: null,
    });
  };

  const saveEdit = (item: Item, v: ContactValues) => {
    const group = notifyGroup(v.category);
    if (!group) return;
    actions.updateItem(item.id, {
      title: v.name,
      notes: v.notes,
      phone: v.phone || null,
      assignee: v.assignee || null,
      category: v.category,
      phase: group.phase,
      // Moving to another timing group puts the contact at the end of that group.
      ...(v.category !== item.category
        ? { order: nextOrder(contacts.filter((c) => c.category === v.category && c.id !== item.id)) }
        : {}),
    });
    setEditing(null);
  };

  const reset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    for (const c of contacts.filter((c) => c.done)) actions.updateItem(c.id, { done: false });
    setConfirmReset(false);
  };

  return (
    <>
      <PageTitle>למי להודיע</PageTitle>
      <p className="mb-4 px-1 text-subhead text-twig-soft">
        רשימה משותפת — ממלאים מראש, ומסמנים כל אחד/ת כשהוא/היא עודכן/ה.
      </p>

      <ContactForm
        key="add"
        idPrefix="notify-add"
        initial={EMPTY}
        members={members}
        submitLabel="הוספה"
        ariaLabel="הוספת איש/אשת קשר"
        keepGroupAfterSubmit
        onSubmit={add}
      />

      {contacts.length === 0 ? (
        <EmptyState
          title="עוד אין כאן אף אחד"
          body="הוסיפו מראש את מי שצריך לעדכן בכל שלב: מיד כשהלידה מתחילה (מי ששומר/ת על הילדים או על הבית), כשהגעתם לבית החולים, ואחרי הלידה (משפחה וחברים). ככה בזמן אמת לא צריך לזכור כלום — רק לסמן."
        />
      ) : (
        <>
          {NOTIFY_GROUPS.map((group) => {
            const inGroup = contacts.filter((c) => c.category === group.category);
            if (inGroup.length === 0) return null;
            const remaining = inGroup.filter((c) => !c.done).length;
            return (
              <Section
                key={group.category}
                title={`${group.label} · ${remaining > 0 ? `נשארו ${remaining}` : 'כולם עודכנו'}`}
                footer={group.hint}
                collapsible={false}
                inset="3.25rem"
              >
                {inGroup.map((c) => (
                  <ContactRow key={c.id} item={c} members={members} onEdit={() => setEditing(c)} />
                ))}
              </Section>
            );
          })}

          {counts.done > 0 && (
            <button type="button" className="btn-outline mb-7 w-full" onClick={reset}>
              <RotateCcw className="size-5" aria-hidden />
              {confirmReset ? 'ללחוץ שוב לאיפוס כל הסימונים' : 'איפוס סימונים'}
            </button>
          )}
        </>
      )}

      <Sheet open={editing != null} title={editing ? `עריכה: ${editing.title}` : ''} onClose={() => setEditing(null)}>
        {editing && (
          <ContactForm
            key={editing.id}
            idPrefix="notify-edit"
            initial={{
              name: editing.title,
              // Agent-seeded contacts may carry the number in notes; saving migrates
              // it into the real phone field and drops the טלפון line from notes.
              phone: effectivePhone(editing) ?? '',
              category: editing.category as NotifyCategory,
              assignee: editing.assignee ?? '',
              notes: notesWithoutPhoneLine(editing.notes),
            }}
            members={members}
            submitLabel="שמירה"
            ariaLabel={`עריכת ${editing.title}`}
            bare
            onSubmit={(v) => saveEdit(editing, v)}
          />
        )}
      </Sheet>
    </>
  );
}

function ContactRow({ item, members, onEdit }: { item: Item; members: MemberEntry[]; onEdit: () => void }) {
  const actions = useActions();
  const [confirm, setConfirm] = useState(false);
  const phone = effectivePhone(item);
  const notes = notesWithoutPhoneLine(item.notes);
  const wa = whatsappHref(phone);

  useEffect(() => {
    if (!confirm) return;
    const t = window.setTimeout(() => setConfirm(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirm]);

  return (
    <div className="flex items-start gap-3 ps-4 pe-2 py-3">
      <span className="pt-0.5">
        <CheckCircle
          checked={item.done}
          onToggle={() => void actions.toggleDone(item)}
          label={item.done ? `סימון כלא עודכן/ה: ${item.title}` : `סימון כעודכן/ה: ${item.title}`}
        />
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`text-body leading-snug ${item.done ? 'text-twig-soft line-through decoration-twig-faint' : 'text-twig'}`}
        >
          {item.title}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
          {phone && (
            <span dir="ltr" className="text-subhead text-twig-soft tabular">
              {phone}
            </span>
          )}
          <AssigneeBadge assignee={item.assignee} members={members} />
        </div>
        {notes && <p className="mt-0.5 text-subhead text-twig-soft">{notes}</p>}
        {phone && (
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={telHref(phone)}
              className="press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-leaf-soft px-4 text-subhead font-semibold text-leaf-ink"
              aria-label={`חיוג ל${item.title}: ${phone}`}
            >
              <Phone className="size-4" fill="currentColor" strokeWidth={0} aria-hidden /> חיוג
            </a>
            {wa && (
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-robin-soft px-4 text-subhead font-semibold text-robin"
                aria-label={`וואטסאפ ל${item.title}`}
              >
                <MessageCircle className="size-4" aria-hidden /> וואטסאפ
              </a>
            )}
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col">
        <button
          type="button"
          className="press flex size-11 items-center justify-center text-twig-soft"
          aria-label={`עריכת ${item.title}`}
          onClick={onEdit}
        >
          <Pencil className="size-5" aria-hidden />
        </button>
        {confirm ? (
          <button
            type="button"
            className="btn-danger min-h-11 shrink-0 px-3 text-footnote"
            onClick={() => actions.deleteItem(item)}
          >
            מחיקה
          </button>
        ) : (
          <button
            type="button"
            className="press flex size-11 items-center justify-center text-twig-soft"
            aria-label={`מחיקת ${item.title}`}
            onClick={() => setConfirm(true)}
          >
            <Trash2 className="size-5" aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}

function ContactForm({
  idPrefix,
  initial,
  members,
  submitLabel,
  ariaLabel,
  bare = false,
  keepGroupAfterSubmit = false,
  onSubmit,
}: {
  idPrefix: string;
  initial: ContactValues;
  members: MemberEntry[];
  submitLabel: string;
  ariaLabel: string;
  /** Inside a Sheet the card chrome is already there. */
  bare?: boolean;
  /** Adding several people in a row: keep the timing group and assignee. */
  keepGroupAfterSubmit?: boolean;
  onSubmit: (v: ContactValues) => void;
}) {
  const [values, setValues] = useState<ContactValues>(initial);
  const set = <K extends keyof ContactValues>(key: K, value: ContactValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const name = values.name.trim();
    if (!name) return;
    onSubmit({ ...values, name, phone: values.phone.trim(), notes: values.notes.trim() });
    if (keepGroupAfterSubmit) setValues((v) => ({ ...v, name: '', phone: '', notes: '' }));
  };

  return (
    <form onSubmit={submit} className={bare ? 'space-y-3' : 'widget mb-7 space-y-3 p-4'} aria-label={ariaLabel}>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor={`${idPrefix}-name`}>
            שם
          </label>
          <input
            id={`${idPrefix}-name`}
            className="field"
            placeholder="מי מעדכנים?"
            autoComplete="off"
            maxLength={300}
            value={values.name}
            onChange={(e) => set('name', e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor={`${idPrefix}-phone`}>
            טלפון
          </label>
          <input
            id={`${idPrefix}-phone`}
            className="field"
            dir="ltr"
            inputMode="tel"
            autoComplete="off"
            placeholder="050-1234567"
            maxLength={30}
            value={values.phone}
            onChange={(e) => set('phone', e.target.value)}
          />
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor={`${idPrefix}-when`}>
            מתי מעדכנים
          </label>
          <select
            id={`${idPrefix}-when`}
            className="field"
            value={values.category}
            onChange={(e) => set('category', e.target.value as NotifyCategory)}
          >
            {NOTIFY_GROUPS.map((g) => (
              <option key={g.category} value={g.category}>
                {g.label}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor={`${idPrefix}-who`}>
            מי מעדכן
          </label>
          <select
            id={`${idPrefix}-who`}
            className="field"
            value={values.assignee}
            onChange={(e) => set('assignee', e.target.value)}
          >
            <option value="">לא שויך</option>
            <option value="both">שנינו</option>
            {members.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-notes`}>
          הערה
        </label>
        <input
          id={`${idPrefix}-notes`}
          className="field"
          placeholder="איך מעדכנים / מה להגיד"
          maxLength={500}
          value={values.notes}
          onChange={(e) => set('notes', e.target.value)}
        />
      </div>
      <button type="submit" className="btn-primary w-full" disabled={!values.name.trim()}>
        {!bare && <Plus className="size-5" aria-hidden />} {submitLabel}
      </button>
    </form>
  );
}
