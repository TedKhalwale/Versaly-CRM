'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

type Portal = {
  business: string; customer: string;
  quotes: Array<{ number: string | null; title: string; value: number | null; status: string; shareToken: string; createdAt: string }>;
  invoices: Array<{ number: string; kind: string; total: number; balance: number; status: string; issueDate: string; dueDate: string | null; shareToken: string }>;
  payments: Array<{ amount: number; mpesaReceipt: string | null; paidAt: string | null; description: string | null }>;
};

const kes = (n: number | null | undefined) => `KES ${(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const day = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Public client portal: a customer's quotes, invoices and M-Pesa receipts with one business. */
export default function ClientPortal() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<Portal | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch(`/api/public/portal/${token}`, { cache: 'no-store' })
      .then(async (r) => { const d = await r.json().catch(() => ({})); r.ok ? setData(d) : setError(d.error || 'This link is not valid.'); })
      .catch(() => setError('Could not load your account. Check your connection and try again.'));
  }, [token]);

  const owed = data?.invoices.filter((i) => i.kind === 'INVOICE' && i.status !== 'VOID').reduce((n, i) => n + i.balance, 0) || 0;

  return (
    <main className="min-h-screen bg-ink-950 px-4 py-8 text-brand-cream">
      <div className="mx-auto max-w-3xl space-y-6">
        {error && <p className="rounded-lg bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        {!data && !error && <p className="text-center text-sm text-brand-cream/70">Loading…</p>}
        {data && (
          <>
            <header>
              <p className="text-sm text-brand-cream/60">{data.business}</p>
              <h1 className="text-2xl font-semibold text-white">{data.customer}</h1>
              <p className="mt-2 text-sm">Balance due: <span className="font-semibold text-white">{kes(owed)}</span></p>
            </header>

            <Section title="Invoices" empty="No invoices yet.">
              {data.invoices.map((i) => (
                <Row key={i.shareToken} href={`/i/${i.shareToken}`} left={`${i.kind === 'CREDIT_NOTE' ? 'Credit note' : 'Invoice'} ${i.number}`} sub={`Issued ${day(i.issueDate)}${i.dueDate ? ` · due ${day(i.dueDate)}` : ''}`}
                  right={kes(i.total)} badge={i.balance > 0 && i.kind === 'INVOICE' && i.status !== 'VOID' ? `${kes(i.balance)} due` : i.status.replace('_', ' ').toLowerCase()} />
              ))}
            </Section>

            <Section title="Quotes" empty="No quotes yet.">
              {data.quotes.map((q) => (
                <Row key={q.shareToken} href={`/q/${q.shareToken}`} left={`${q.number ? `${q.number} · ` : ''}${q.title}`} sub={day(q.createdAt)} right={kes(q.value)} badge={q.status} />
              ))}
            </Section>

            <Section title="M-Pesa payments" empty="No payments yet.">
              {data.payments.map((p, n) => (
                <Row key={p.mpesaReceipt || n} left={p.mpesaReceipt || 'Payment'} sub={`${day(p.paidAt)}${p.description ? ` · ${p.description}` : ''}`} right={kes(p.amount)} />
              ))}
            </Section>
          </>
        )}
      </div>
    </main>
  );
}

function Section({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="rounded-xl border border-ink-700 bg-ink-900 p-4">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-brand-cream/70">{title}</h2>
      {children.length ? <ul className="divide-y divide-ink-700">{children}</ul> : <p className="text-sm text-brand-cream/60">{empty}</p>}
    </section>
  );
}

function Row({ href, left, sub, right, badge }: { href?: string; left: string; sub: string; right: string; badge?: string }) {
  const body = (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0"><p className="truncate text-sm text-white">{left}</p><p className="text-xs text-brand-cream/60">{sub}</p></div>
      <div className="text-right"><p className="text-sm text-white">{right}</p>{badge && <p className="text-xs capitalize text-brand-orange">{badge}</p>}</div>
    </div>
  );
  return <li>{href ? <a href={href} className="block hover:opacity-80">{body}</a> : body}</li>;
}
