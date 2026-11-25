'use client';

import { useEffect, useState } from 'react';
import SettingsTabs from '@/components/SettingsTabs';
import PlanGate from '@/components/PlanGate';

const input = 'rounded-lg border border-gray-600 bg-transparent px-3 py-2 text-sm text-white';
const TYPES = ['Lead', 'Task', 'Proposal', 'SalesInvoice', 'Payment', 'PaymentPlan', 'CalendarEvent', 'User', 'AutomationWorkflow', 'MpesaAccount', 'CustomField', 'PipelineStageConfig', 'Branch', 'CustomRole', 'EmailTemplate', 'Conversation'];
type Row = { id: string; createdAt: string; userEmail: string | null; action: string; entityType: string; entityId: string | null; summary: string | null };

/** Who changed what, when: every create, update and delete in the workspace. */
export default function AuditLogPage() {
  const [filters, setFilters] = useState({ q: '', type: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: Row[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState('');

  const query = (extra: Record<string, string> = {}) =>
    new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), ...extra }).toString();
  const load = (p: number) => {
    setError('');
    fetch(`/api/audit?${query({ page: String(p) })}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (r.ok) setData(d); else setError(d.error || 'Could not load the audit trail.');
    });
  };
  useEffect(() => { load(page); }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <SettingsTabs />
      <div>
        <h1 className="text-2xl font-bold text-white">Audit trail</h1>
        <p className="mt-1 text-sm text-gray-400">Every change to leads, quotes, invoices, payments, users and settings, with who made it.</p>
      </div>
      <PlanGate feature="audit_log">
        <div className="space-y-4">
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (page === 1) load(1); else setPage(1); }}>
            <input aria-label="Search" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Search details or user email" className={`min-w-48 flex-1 ${input}`} />
            <select aria-label="Record type" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} className={`${input} bg-ink-900`}>
              <option value="">All records</option>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <input aria-label="From" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className={input} />
            <input aria-label="To" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className={input} />
            <button className="rounded-lg bg-brand-orange px-4 py-2 text-sm font-semibold text-white">Filter</button>
            <a href={`/api/audit?${query({ format: 'csv' })}`} className="rounded-lg border border-gray-600 px-4 py-2 text-sm text-gray-200">Download CSV</a>
          </form>
          {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          {!data && !error && <p className="text-sm text-gray-400">Loading…</p>}
          {data && (
            <div className="overflow-x-auto rounded-2xl border border-gray-700">
              <table className="w-full text-sm">
                <thead className="bg-white/5 text-left text-gray-400">
                  <tr><th className="px-3 py-2 font-medium">When</th><th className="px-3 py-2 font-medium">User</th><th className="px-3 py-2 font-medium">Action</th><th className="px-3 py-2 font-medium">Record</th><th className="px-3 py-2 font-medium">Details</th></tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.id} className="border-t border-gray-700 align-top">
                      <td className="whitespace-nowrap px-3 py-2 text-gray-300">{new Date(r.createdAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td className="px-3 py-2 text-gray-300">{r.userEmail || 'System'}</td>
                      <td className="px-3 py-2 capitalize text-white">{r.action.toLowerCase()}</td>
                      <td className="px-3 py-2 text-gray-300">{r.entityType}</td>
                      <td className="px-3 py-2 text-gray-300">{r.summary}</td>
                    </tr>
                  ))}
                  {!data.rows.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-400">Nothing recorded for these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          {data && data.pages > 1 && (
            <div className="flex items-center justify-between text-sm text-gray-400">
              <span>{data.total.toLocaleString()} entries</span>
              <span className="flex items-center gap-2">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded border border-gray-600 px-3 py-1 disabled:opacity-40">Previous</button>
                Page {page} of {data.pages}
                <button disabled={page >= data.pages} onClick={() => setPage(page + 1)} className="rounded border border-gray-600 px-3 py-1 disabled:opacity-40">Next</button>
              </span>
            </div>
          )}
        </div>
      </PlanGate>
    </div>
  );
}
