'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { planHasFeature } from '@/lib/plans';

type Props = {
  lead: { id: string; contactName: string; marketingOptOut?: boolean; consentAt?: string | null; consentSource?: string | null; portalToken?: string | null };
  onChange: () => void;
};

/** Data Protection Act tools on a contact: consent, marketing opt-out, data export, erasure and the client portal link. */
export default function LeadPrivacyCard({ lead, onChange }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const isManager = session?.user?.role === 'ADMIN' || session?.user?.role === 'MANAGER';
  const hasPortal = planHasFeature(session?.user?.plan, 'client_portal');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [portalUrl, setPortalUrl] = useState('');

  async function send(url: string, method: string, body: unknown) {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setMsg({ ok: false, text: d.error || 'Something went wrong.' });
    return r.ok ? d : null;
  }

  async function patch(body: Record<string, unknown>, text: string) {
    if (await send(`/api/leads/${lead.id}`, 'PATCH', body)) { setMsg({ ok: true, text }); onChange(); }
  }

  async function erase() {
    const typed = prompt(`This permanently erases ${lead.contactName}'s personal details and conversations. It cannot be undone.\n\nType ERASE to confirm.`);
    if (typed !== 'ERASE') return;
    const d = await send(`/api/leads/${lead.id}/erase`, 'POST', { confirm: 'ERASE' });
    if (!d) return;
    if (d.result === 'deleted') router.push('/leads');
    else { setMsg({ ok: true, text: d.message }); onChange(); }
  }

  async function portal(reset = false) {
    const d = await send(`/api/leads/${lead.id}/portal`, 'POST', { reset });
    if (!d) return;
    setPortalUrl(d.url);
    await navigator.clipboard?.writeText(d.url).catch(() => undefined);
    setMsg({ ok: true, text: reset ? 'New link created and copied. The old link no longer works.' : 'Portal link copied.' });
  }

  return (
    <section className="rounded-xl bg-white p-6 shadow-soft">
      <h2 className="mb-1 font-semibold text-gray-900">Privacy & portal</h2>
      <p className="mb-4 text-xs text-gray-500">Kenya Data Protection Act tools for this contact.</p>
      {msg && <p role="status" className={`mb-3 rounded-lg px-3 py-2 text-xs ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      <div className="space-y-3 text-sm">
        <p className="text-gray-700">
          Consent: {lead.consentAt ? <>given {new Date(lead.consentAt).toLocaleDateString('en-GB')}{lead.consentSource ? ` (${lead.consentSource})` : ''}</> : <>not recorded</>}
        </p>
        {!lead.consentAt && (
          <div className="flex flex-wrap gap-2">
            {['Verbal', 'WhatsApp', 'Signed form'].map((s) => (
              <button key={s} onClick={() => patch({ consentSource: s }, 'Consent recorded.')} className="rounded-lg border px-2.5 py-1 text-xs">Record: {s}</button>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 text-gray-700">
          <input type="checkbox" checked={Boolean(lead.marketingOptOut)} onChange={(e) => patch({ marketingOptOut: e.target.checked }, e.target.checked ? 'Opted out of bulk SMS and marketing.' : 'Marketing messages allowed again.')} className="h-4 w-4" />
          Opted out of marketing (bulk SMS skips them)
        </label>
        {hasPortal && (
          <div className="space-y-1">
            <button onClick={() => portal(false)} className="w-full rounded-lg border px-3 py-2 text-left">🔗 Copy client portal link</button>
            {portalUrl && <p className="break-all text-xs text-gray-500">{portalUrl}</p>}
            {lead.portalToken && <button onClick={() => { if (confirm('Create a new link? The current one will stop working.')) portal(true); }} className="text-xs text-gray-500 underline">Reset link</button>}
          </div>
        )}
        {isManager && (
          <div className="flex flex-wrap gap-2 border-t pt-3">
            <a href={`/api/leads/${lead.id}/export`} className="rounded-lg border px-3 py-2 text-xs">Download their data</a>
            <button onClick={erase} className="rounded-lg border border-red-200 px-3 py-2 text-xs text-red-600">Erase contact</button>
          </div>
        )}
      </div>
    </section>
  );
}
