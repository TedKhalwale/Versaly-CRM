'use client';

import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import SettingsTabs from '@/components/SettingsTabs';
import PlanGate from '@/components/PlanGate';
import { ACTIONS, MODULES, type Module, type Permissions } from '@/lib/permissions';

const input = 'rounded-lg border border-gray-600 bg-transparent px-3 py-2 text-sm text-white';
const button = 'rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';

type Role = { id: string; name: string; permissions: Permissions; _count: { users: number } };
type Branch = { id: string; name: string; _count: { users: number; leads: number; mpesaAccounts: number } };

/** Enterprise controls: branches, custom roles, data retention and scheduled reports. */
export default function EnterpriseSettingsPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === 'ADMIN';
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [settings, setSettings] = useState<{ retentionMonths: number | null; reportFrequency: string | null; lastReportAt: string | null } | null>(null);
  const [newBranch, setNewBranch] = useState('');
  const [editing, setEditing] = useState<{ id?: string; name: string; permissions: Permissions } | null>(null);

  const load = () => {
    fetch('/api/branches').then((r) => r.json()).then((d) => setBranches(d.branches || []));
    fetch('/api/roles').then((r) => r.json()).then((d) => setRoles(d.roles || []));
    fetch('/api/enterprise').then((r) => r.json()).then(setSettings);
  };
  useEffect(() => { load(); }, []);

  async function call(url: string, method: string, body: unknown, ok: string) {
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setMsg({ ok: r.ok, text: r.ok ? ok : d.error || 'Something went wrong.' });
    if (r.ok) load();
    return r.ok;
  }

  const toggle = (m: Module, a: (typeof ACTIONS)[number]) => {
    if (!editing) return;
    const cur = editing.permissions[m] || {};
    const next = { ...cur, [a]: !cur[a] };
    if (a === 'view' && !next.view) { next.edit = false; next.delete = false; next.export = false; }
    if (a !== 'view' && next[a]) next.view = true;
    setEditing({ ...editing, permissions: { ...editing.permissions, [m]: next } });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <SettingsTabs />
      <div>
        <h1 className="text-2xl font-bold text-white">Enterprise</h1>
        <p className="mt-1 text-sm text-gray-400">Branches, custom roles, data retention and scheduled reports. Every change here is recorded in the audit trail.</p>
      </div>
      {msg && <p role="status" className={`rounded-lg p-3 text-sm ${msg.ok ? 'bg-emerald-500/10 text-emerald-200' : 'bg-red-500/10 text-red-200'}`}>{msg.text}</p>}
      {!isAdmin && <p className="rounded-lg bg-white/5 p-3 text-sm text-gray-300">Only workspace admins can change these settings.</p>}

      <PlanGate feature="branches">
        <section className="space-y-3 rounded-2xl border border-gray-700 p-5">
          <h2 className="text-base font-bold text-white">Branches</h2>
          <p className="text-sm text-gray-400">A user assigned to a branch only sees that branch&apos;s leads, quotes, invoices and payments. Assign users in Team. Each branch can have its own M-Pesa till (Payments → Accounts) and WhatsApp number.</p>
          <ul className="divide-y divide-gray-700">
            {branches.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="text-white">{b.name}</span>
                <span className="text-gray-400">{b._count.users} users · {b._count.leads} leads · {b._count.mpesaAccounts} tills</span>
                {isAdmin && (
                  <span className="flex gap-3">
                    <button className="text-gray-300 hover:text-white" onClick={() => { const name = prompt('New branch name', b.name); if (name) call('/api/branches', 'POST', { id: b.id, name }, 'Branch renamed.'); }}>Rename</button>
                    <button className="text-red-300 hover:text-red-200" onClick={() => { if (confirm(`Delete ${b.name}? Its users and leads stay, without a branch.`)) call(`/api/branches?id=${b.id}`, 'DELETE', {}, 'Branch deleted.'); }}>Delete</button>
                  </span>
                )}
              </li>
            ))}
            {!branches.length && <li className="py-2 text-sm text-gray-400">No branches yet. Everyone sees every lead.</li>}
          </ul>
          {isAdmin && (
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await call('/api/branches', 'POST', { name: newBranch }, 'Branch added.')) setNewBranch(''); }}>
              <input aria-label="Branch name" value={newBranch} onChange={(e) => setNewBranch(e.target.value)} placeholder="e.g. Mombasa" className={`flex-1 ${input}`} />
              <button className={button} disabled={!newBranch.trim()}>Add branch</button>
            </form>
          )}
        </section>
      </PlanGate>

      <PlanGate feature="custom_roles">
        <section className="space-y-3 rounded-2xl border border-gray-700 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Custom roles</h2>
            {isAdmin && !editing && <button className={button} onClick={() => setEditing({ name: '', permissions: {} })}>New role</button>}
          </div>
          <p className="text-sm text-gray-400">A custom role narrows what a manager or agent can do in each part of the CRM. Admins always have full access. Changes apply within a few minutes.</p>
          <ul className="divide-y divide-gray-700">
            {roles.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <span className="text-white">{r.name} <span className="text-gray-400">· {r._count.users} users</span></span>
                {isAdmin && (
                  <span className="flex gap-3">
                    <button className="text-gray-300 hover:text-white" onClick={() => setEditing({ id: r.id, name: r.name, permissions: r.permissions || {} })}>Edit</button>
                    <button className="text-red-300 hover:text-red-200" onClick={() => { if (confirm(`Delete the ${r.name} role? Its users go back to their standard role.`)) call(`/api/roles?id=${r.id}`, 'DELETE', {}, 'Role deleted.'); }}>Delete</button>
                  </span>
                )}
              </li>
            ))}
            {!roles.length && <li className="py-2 text-sm text-gray-400">No custom roles yet.</li>}
          </ul>
          {editing && (
            <form className="space-y-3 rounded-xl bg-white/5 p-4" onSubmit={async (e) => { e.preventDefault(); if (await call('/api/roles', 'POST', editing, editing.id ? 'Role updated.' : 'Role created.')) setEditing(null); }}>
              <label className="block text-sm text-gray-300">Role name<input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Collections agent" className={`mt-1 w-full ${input}`} /></label>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-gray-400"><th className="py-1 font-medium">Area</th>{ACTIONS.map((a) => <th key={a} className="py-1 text-center font-medium capitalize">{a}</th>)}</tr></thead>
                  <tbody>
                    {(Object.keys(MODULES) as Module[]).map((m) => (
                      <tr key={m} className="border-t border-gray-700">
                        <td className="py-2 text-white">{MODULES[m].label}</td>
                        {ACTIONS.map((a) => (
                          <td key={a} className="text-center"><input type="checkbox" aria-label={`${MODULES[m].label}: ${a}`} checked={Boolean(editing.permissions[m]?.[a])} onChange={() => toggle(m, a)} className="h-4 w-4 accent-brand-orange" /></td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex gap-2"><button className={button}>Save role</button><button type="button" className="rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-300" onClick={() => setEditing(null)}>Cancel</button></div>
            </form>
          )}
        </section>
      </PlanGate>

      <PlanGate feature="data_retention">
        {settings && (
          <section className="space-y-3 rounded-2xl border border-gray-700 p-5">
            <h2 className="text-base font-bold text-white">Data retention</h2>
            <p className="text-sm text-gray-400">Kenya&apos;s Data Protection Act asks you not to keep personal data longer than needed. Lost deals untouched for this long are erased automatically each night. Contacts with invoices keep the invoices (KRA requires 5 years) but lose their personal details.</p>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); call('/api/enterprise', 'PATCH', { retentionMonths: settings.retentionMonths }, 'Retention saved.'); }}>
              <label className="text-sm text-gray-300">Erase lost deals after
                <select disabled={!isAdmin} value={settings.retentionMonths ?? ''} onChange={(e) => setSettings({ ...settings, retentionMonths: e.target.value ? Number(e.target.value) : null })} className={`ml-2 ${input} bg-ink-900`}>
                  <option value="">Never</option>
                  {[6, 12, 24, 36, 60].map((m) => <option key={m} value={m}>{m} months</option>)}
                </select>
              </label>
              {isAdmin && <button className={button}>Save</button>}
            </form>
          </section>
        )}
      </PlanGate>

      <PlanGate feature="scheduled_reports">
        {settings && (
          <section className="space-y-3 rounded-2xl border border-gray-700 p-5">
            <h2 className="text-base font-bold text-white">Scheduled reports</h2>
            <p className="text-sm text-gray-400">Admins and managers get an email summary: new leads, deals won, M-Pesa received and unpaid invoices.{settings.lastReportAt ? ` Last sent ${new Date(settings.lastReportAt).toLocaleDateString('en-GB')}.` : ''}</p>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); call('/api/enterprise', 'PATCH', { reportFrequency: settings.reportFrequency }, 'Report schedule saved.'); }}>
              <label className="text-sm text-gray-300">Send
                <select disabled={!isAdmin} value={settings.reportFrequency ?? ''} onChange={(e) => setSettings({ ...settings, reportFrequency: e.target.value || null })} className={`ml-2 ${input} bg-ink-900`}>
                  <option value="">Never</option>
                  <option value="WEEKLY">Every Monday</option>
                  <option value="MONTHLY">On the 1st of each month</option>
                </select>
              </label>
              {isAdmin && <button className={button}>Save</button>}
            </form>
          </section>
        )}
      </PlanGate>
    </div>
  );
}
