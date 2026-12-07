import { Fragment, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { api, useApi } from '../../lib/api';
import { LINK_ICONS, LINK_SECTIONS, byGroup, host, isKanoon, linkIcon } from '../../config/legalLinks';
import { AppHead, Async, Drawer, useConfirm, useToast } from '../../components/ui';

/** Admin → Legal Links: the links on the public Legal Resources page (backend: /api/legal-links). */
export default function LegalLinks() {
  const toast = useToast();
  const confirm = useConfirm();
  const q = useApi('/legal-links?all=1');
  const [form, setForm] = useState(null); // {} = a new link, or the link being edited
  const [busy, setBusy] = useState(null); // a link id, or `order-<section>`

  /** A new order for one section: shown at once, then saved (put back if saving fails). */
  const saveOrder = async (section, ids) => {
    const before = q.data;
    q.setData((list) => list.map((l) => (l.section === section ? { ...l, sortOrder: ids.indexOf(l.id) } : l)));
    setBusy(`order-${section}`);
    try {
      const saved = await api.put('/legal-links/order', { section, ids });
      q.setData((list) => [...list.filter((l) => l.section !== section), ...saved]);
    } catch (err) {
      q.setData(before);
      toast.error(err);
      if (err.status === 409) q.reload();
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (l) => {
    setBusy(l.id);
    try {
      const saved = await api.patch(`/legal-links/${l.id}`, { active: !l.active });
      q.setData((list) => list.map((x) => (x.id === l.id ? saved : x)));
      toast(saved.active ? `“${saved.label}” is shown on the website again.` : `“${saved.label}” is hidden from the website.`);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (l) => {
    if (!(await confirm({ message: `Delete “${l.label}”? It will be removed from the Legal Resources page. To take it off the page for now, hide it instead.`, confirmLabel: 'Delete', danger: true }))) return;
    setBusy(l.id);
    try {
      await api.del(`/legal-links/${l.id}`);
      q.setData((list) => list.filter((x) => x.id !== l.id));
      toast('Link deleted.');
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  };

  const groups = [...new Set((q.data ?? []).filter((l) => l.section === 'quick').map((l) => l.group))];

  return (
    <>
      <AppHead title="Legal Links" sub="The links on the public Legal Resources page: judgment search, court portals, court fee and the quick links."
        actions={<><a className="btn" href="/resources" target="_blank" rel="noreferrer"><ExternalLink /> View page</a><button className="btn btn--primary" onClick={() => setForm({})}><Plus /> Add link</button></>} />
      <Async state={q}>
        {(list) => (
          <div className="grid">
            {LINK_SECTIONS.map((s) => (
              <SectionCard key={s.key} section={s} busy={busy}
                links={list.filter((l) => l.section === s.key).sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)}
                onOrder={saveOrder} onAdd={() => setForm({ section: s.key })} onEdit={setForm} onToggle={toggle} onRemove={remove} />
            ))}
          </div>
        )}
      </Async>

      {form && <LinkDrawer link={form} groups={groups} onClose={() => setForm(null)} onSaved={() => { setForm(null); q.reload(); }} />}
    </>
  );
}

function SectionCard({ section: s, links, busy, onOrder, onAdd, onEdit, onToggle, onRemove }) {
  const hidden = links.filter((l) => !l.active).length;
  const ordering = busy === `order-${s.key}`;
  // Cards: one list. Quick links: each group under its heading, groups where their first link is.
  const groups = s.cards ? [{ title: null, items: links }] : byGroup(links);
  const save = (next) => onOrder(s.key, next.flatMap((g) => g.items).map((l) => l.id));
  const moveLink = (gi, i, by) => save(groups.map((g, j) => {
    if (j !== gi) return g;
    const items = [...g.items];
    [items[i], items[i + by]] = [items[i + by], items[i]];
    return { ...g, items };
  }));
  const moveGroup = (gi, by) => {
    const next = [...groups];
    [next[gi], next[gi + by]] = [next[gi + by], next[gi]];
    save(next);
  };
  const cols = s.cards ? 4 : 3;

  return (
    <div className="card">
      <div className="card__head">
        <div>
          <h3>{s.name}</h3>
          <span className="muted">
            {links.length} {links.length === 1 ? 'link' : 'links'}{hidden ? ` · ${hidden} hidden` : ''}
            {(links.length === 0 || hidden === links.length) && ' · not shown on the website'}
          </span>
        </div>
        <button className="btn btn--sm" onClick={onAdd}><Plus /> Add here</button>
      </div>
      {links.length === 0 ? (
        <div className="empty"><p>No links in this section, so the website leaves it out.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="table table--stack legal-links">
            <thead><tr><th>Link</th>{s.cards && <th>Line under the name</th>}<th>Status</th><th /></tr></thead>
            <tbody>
              {groups.map((g, gi) => (
                <Fragment key={g.title ?? '-'}>
                  {!s.cards && (
                    <tr className="legal-links__group">
                      <td colSpan={cols - 1}><strong>{g.title}</strong> <span className="muted">· {g.items.length}</span></td>
                      <td className="right">
                        <span className="legal-links__tools">
                          <button className="btn btn--ghost btn--icon btn--sm" aria-label={`Move the group ${g.title} up`} title="Move the group up" disabled={gi === 0 || ordering} onClick={() => moveGroup(gi, -1)}><ArrowUp /></button>
                          <button className="btn btn--ghost btn--icon btn--sm" aria-label={`Move the group ${g.title} down`} title="Move the group down" disabled={gi === groups.length - 1 || ordering} onClick={() => moveGroup(gi, 1)}><ArrowDown /></button>
                        </span>
                      </td>
                    </tr>
                  )}
                  {g.items.map((l, i) => {
                    const Icon = linkIcon(l.icon);
                    return (
                      <tr key={l.id} className={l.active ? undefined : 'is-hidden'}>
                        <td data-label="">
                          <div className="member-cell">
                            {s.cards && <span className="legal-links__icon"><Icon /></span>}
                            <span><a className="row-link" href={l.url} target="_blank" rel="noreferrer">{l.label}</a><span className="sub mono">{host(l.url)}</span></span>
                          </div>
                        </td>
                        {s.cards && (
                          <td data-label="Line under the name">
                            <span>{l.note || <span className="muted">—</span>}{s.key === 'search' && isKanoon(l.url) && <span className="sub">Shown with the Indian Kanoon search box</span>}</span>
                          </td>
                        )}
                        <td data-label="Status">{l.active ? <span className="badge badge--ok">Shown</span> : <span className="badge badge--ink">Hidden</span>}</td>
                        <td data-label="" className="right">
                          <span className="legal-links__tools">
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label={`Move ${l.label} up`} title="Move up" disabled={i === 0 || ordering} onClick={() => moveLink(gi, i, -1)}><ArrowUp /></button>
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label={`Move ${l.label} down`} title="Move down" disabled={i === g.items.length - 1 || ordering} onClick={() => moveLink(gi, i, 1)}><ArrowDown /></button>
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label={l.active ? `Hide ${l.label}` : `Show ${l.label}`} title={l.active ? 'Hide from the website' : 'Show on the website'} disabled={busy === l.id} onClick={() => onToggle(l)}>{l.active ? <EyeOff /> : <Eye />}</button>
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label={`Edit ${l.label}`} title="Edit" onClick={() => onEdit(l)}><Pencil /></button>
                            <button className="btn btn--ghost btn--icon btn--sm" aria-label={`Delete ${l.label}`} title="Delete" disabled={busy === l.id} onClick={() => onRemove(l)}><Trash2 /></button>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const FIELD_IDS = { section: 'll-s', group: 'll-g', label: 'll-n', url: 'll-u', note: 'll-note', icon: 'll-icon' };

function LinkDrawer({ link, groups, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(link.id);
  const [section, setSection] = useState(link.section || 'quick');
  const [icon, setIcon] = useState(link.icon || 'Globe');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const cards = LINK_SECTIONS.find((s) => s.key === section)?.cards;
  const req = <span className="req" aria-hidden="true">*</span>;
  const err = (field) => errors[field] && <span id={`${FIELD_IDS[field]}-err`} className="field__error">{errors[field]}</span>;
  const aria = (field) => (errors[field] ? { 'aria-invalid': true, 'aria-describedby': `${FIELD_IDS[field]}-err` } : {});
  const clear = (field) => errors[field] && setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== field)));

  const submit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const body = { section, label: f.get('label'), url: f.get('url'), active: f.get('active') === 'on' };
    if (cards) Object.assign(body, { note: f.get('note'), icon });
    else body.group = f.get('group');
    setBusy(true);
    setErrors({});
    try {
      const saved = editing ? await api.patch(`/legal-links/${link.id}`, body) : await api.post('/legal-links', body);
      toast(editing ? 'Link saved.' : saved.active ? 'Link added to the Legal Resources page.' : 'Link added (hidden from the website).');
      onSaved(saved);
    } catch (error) {
      const fields = Object.fromEntries((Array.isArray(error.details) ? error.details : []).filter((d) => FIELD_IDS[d.field]).map((d) => [d.field, d.message]));
      if (Object.keys(fields).length) {
        setErrors(fields);
        document.getElementById(FIELD_IDS[Object.keys(fields)[0]])?.focus();
      } else toast.error(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer title={editing ? 'Edit link' : 'Add link'} subtitle="Legal Resources page" onClose={onClose}
      footer={<><button className="btn" type="button" onClick={onClose}>Cancel</button><button className="btn btn--primary" type="submit" form="ll-form" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save' : 'Add link'}</button></>}>
      <form id="ll-form" className="form-grid" onSubmit={submit} noValidate>
        <div className="field span-2">
          <label htmlFor="ll-s">Shown under{req}</label>
          <select id="ll-s" className="select" value={section} onChange={(e) => { setSection(e.target.value); setErrors({}); }} {...aria('section')}>
            {LINK_SECTIONS.map((s) => <option key={s.key} value={s.key}>{s.name}{s.cards ? ' (cards)' : ' (list)'}</option>)}
          </select>
          {err('section')}
        </div>

        {!cards && (
          <div className="field span-2">
            <label htmlFor="ll-g">Group heading{req}</label>
            <input id="ll-g" name="group" className="input" list="ll-groups" maxLength={80} defaultValue={link.group ?? ''} placeholder="e.g. Legal services" onChange={() => clear('group')} {...aria('group')} />
            <datalist id="ll-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
            {err('group') || <span className="field__hint">Pick a heading already on the page, or type a new one to start a new group.</span>}
          </div>
        )}

        <div className="field span-2">
          <label htmlFor="ll-n">Name{req}</label>
          <input id="ll-n" name="label" className="input" maxLength={120} defaultValue={link.label} placeholder="e.g. Punjab & Haryana High Court" onChange={() => clear('label')} {...aria('label')} />
          {err('label')}
        </div>

        <div className="field span-2">
          <label htmlFor="ll-u">Web address{req}</label>
          <input id="ll-u" name="url" className="input" inputMode="url" autoComplete="off" spellCheck={false} maxLength={500} defaultValue={link.url} placeholder="https://" onChange={() => clear('url')} {...aria('url')} />
          {err('url') || <span className="field__hint">{section === 'search' ? 'A link to indiankanoon.org is shown with the Indian Kanoon search box. ' : ''}“https://” is added if you leave it out.</span>}
        </div>

        {cards && (
          <>
            <div className="field span-2">
              <label htmlFor="ll-note">Line under the name</label>
              <textarea id="ll-note" name="note" className="textarea" rows={2} maxLength={200} defaultValue={link.note ?? ''} placeholder="e.g. Cause lists, case status and orders" onChange={() => clear('note')} {...aria('note')} />
              {err('note') || <span className="field__hint">One short line about what members use the site for.</span>}
            </div>
            <fieldset className="field span-2 icon-pick" id="ll-icon" tabIndex={-1} {...aria('icon')}>
              <legend className="field__label">Icon</legend>
              <div className="icon-pick__list">
                {Object.entries(LINK_ICONS).map(([name, I]) => (
                  <label key={name} className="icon-pick__opt" title={name}>
                    <input type="radio" name="icon" value={name} className="sr-only" checked={icon === name} onChange={() => { setIcon(name); clear('icon'); }} />
                    <I aria-hidden="true" /><span className="sr-only">{name}</span>
                  </label>
                ))}
              </div>
              {err('icon')}
            </fieldset>
          </>
        )}

        <label className="check span-2"><input type="checkbox" name="active" defaultChecked={link.active ?? true} /> Show on the website</label>
      </form>
    </Drawer>
  );
}
