'use client';

import { useState } from 'react';

type Props = { id: string; name: string; deadline: string | null; onSave: (value: string | null) => void };

export default function TrialControl({ id, name, deadline, onSave }: Props) {
  const [editing, setEditing] = useState(false);
  const [openEnded, setOpenEnded] = useState(!deadline);
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const end = deadline ? new Date(deadline) : null;
  const lastDay = end ? new Date(end.getTime() - 1).toISOString().slice(0, 10) : '';
  const expired = end && end.getTime() <= Date.now();
  const deadlineLabel = end?.toISOString().endsWith('T00:00:00.000Z')
    ? `${expired ? 'Last day' : 'Through'} ${lastDay} (UTC)`
    : end && `${expired ? 'Ended' : 'Ends'} ${end.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC`;
  const today = new Date().toISOString().slice(0, 10);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/platform/organizations/${id}/trial`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lastDay: openEnded ? null : day }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to save trial settings.');
      onSave(result.trialDeadline);
      setEditing(false);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save trial settings.');
    } finally {
      setBusy(false);
    }
  }

  if (!editing) return <div className="space-y-1">
    <div>{deadlineLabel || 'No end date'}</div>
    <button className="font-semibold text-sky-700 underline dark:text-sky-400" aria-label={`Edit trial for ${name}`} onClick={() => {
      setOpenEnded(!deadline);
      setDay(lastDay || today);
      setError('');
      setSaved(false);
      setEditing(true);
    }}>Edit trial</button>
    {saved && <p role="status" className="text-xs">Saved</p>}
  </div>;

  return <form onSubmit={save} aria-label={`Trial settings for ${name}`} className="min-w-48 space-y-2">
    <fieldset disabled={busy} className="space-y-2">
      <label className="flex items-center gap-2"><input type="checkbox" checked={openEnded} onChange={e => setOpenEnded(e.target.checked)} />No end date</label>
      {!openEnded && <label className="block text-xs">Last day of access (UTC)
        <input type="date" required value={day} onChange={e => setDay(e.target.value)} className="mt-1 block rounded border bg-transparent px-2 py-1 text-sm" />
      </label>}
      {!openEnded && day && day < today && <p className="text-xs">Saving a past date ends trial access immediately.</p>}
      <div className="flex gap-3">
        <button type="submit" className="rounded bg-sky-700 px-3 py-1 font-semibold text-white">{busy ? 'Saving…' : 'Save'}</button>
        <button type="button" onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </fieldset>
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
  </form>;
}
