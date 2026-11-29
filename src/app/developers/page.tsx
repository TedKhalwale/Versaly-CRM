import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'API documentation',
  description: 'VersalyLabs CRM REST API: leads, quotes, invoices and M-Pesa payments, plus signed webhooks.',
};

const BASE = 'https://versalylabs-crm.vercel.app/api/v1';

const ENDPOINTS: { method: string; path: string; about: string; example?: string }[] = [
  { method: 'GET', path: '/leads?search=', about: 'Your newest 100 leads, optionally filtered by name, email or company.' },
  { method: 'POST', path: '/leads', about: 'Create a lead. Duplicates (same email or phone) are merged, not doubled.', example: '{ "contactName": "Achieng Otieno", "phone": "0712345678", "email": "achieng@example.com", "companyName": "Otieno Traders", "leadSource": "WEBSITE" }' },
  { method: 'GET', path: '/leads/{id}', about: 'One lead with its stage, value, notes and custom fields.' },
  { method: 'PATCH', path: '/leads/{id}', about: 'Update contactName, companyName, jobTitle, email, phone, location, pipelineStage, notes or dealValue.', example: '{ "pipelineStage": "QUALIFIED", "dealValue": 85000 }' },
  { method: 'GET', path: '/quotes?leadId=&status=', about: 'Quotes with line items, totals, acceptance details and the client link.' },
  { method: 'GET', path: '/invoices?leadId=', about: 'Invoices and credit notes with balance, status, KRA eTIMS details and the client link.' },
  { method: 'GET', path: '/payments?status=PAID&leadId=&since=', about: 'M-Pesa payments with receipt numbers, newest first.' },
];

const EVENTS = ['lead', 'task', 'quote', 'invoice', 'payment', 'payment_plan', 'calendar_event'];

export default function DevelopersPage() {
  return (
    <div className="min-h-screen bg-ink-850 px-5 py-12 text-sky-100/90">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="text-sm font-semibold text-sky-300 hover:text-white">← Back to VersalyLabs</Link>
        <h1 className="mt-6 text-3xl font-extrabold text-white sm:text-4xl">API documentation</h1>
        <p className="mt-2">Connect VersalyLabs CRM to your website, ERP or accounting system. The API is available on the Growth Pro and Enterprise plans.</p>

        <h2 className="mt-10 text-xl font-bold text-white">Authentication</h2>
        <p className="mt-2">Create a key in <b>Settings → Developer</b> and send it on every request. Keys are shown once; revoke one there if it leaks.</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink-950 p-4 text-sm">{`curl ${BASE}/leads \\n  -H "Authorization: Bearer vl_live_…"`}</pre>
        <p className="mt-2 text-sm">Lists return at most 100 items and a <code>nextCursor</code>; pass it back as <code>?cursor=</code> for the next page. Errors come back as <code>{'{ "error": "…" }'}</code> with a 4xx status. Writes return 402 while the subscription is read-only.</p>

        <h2 className="mt-10 text-xl font-bold text-white">Endpoints</h2>
        <p className="mt-1 text-sm">Base URL: <code>{BASE}</code></p>
        <div className="mt-3 divide-y divide-white/10 rounded-2xl border border-white/10">
          {ENDPOINTS.map((e) => (
            <div key={e.method + e.path} className="p-4">
              <p className="font-mono text-sm"><span className="mr-2 rounded bg-brand-orange/20 px-1.5 py-0.5 text-brand-orange">{e.method}</span><span className="text-white">{e.path}</span></p>
              <p className="mt-1 text-sm">{e.about}</p>
              {e.example && <pre className="mt-2 overflow-x-auto rounded-lg bg-ink-950 p-3 text-xs">{e.example}</pre>}
            </div>
          ))}
        </div>

        <h2 className="mt-10 text-xl font-bold text-white">Webhooks</h2>
        <p className="mt-2">Add an HTTPS endpoint in <b>Settings → Developer</b> and pick the events you want. Each event is POSTed as JSON:</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink-950 p-4 text-sm">{`{ "id": "…", "event": "invoice.updated", "createdAt": "2026-11-25T08:00:00Z", "data": { … } }`}</pre>
        <p className="mt-3 text-sm">Events: {EVENTS.map((e) => <code key={e} className="mr-1">{e}.created/updated/deleted</code>)} and <code>payment.received</code>.</p>
        <p className="mt-3 text-sm">Verify each delivery: compute HMAC-SHA256 of the raw body with your endpoint secret and compare it to the <code>x-versaly-signature</code> header (<code>sha256=&lt;hex&gt;</code>). Reply with a 2xx within 5 seconds; failed deliveries are listed in Settings → Developer.</p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink-950 p-4 text-xs">{`const expected = 'sha256=' + crypto.createHmac('sha256', SECRET).update(rawBody).digest('hex');\nif (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(req.headers['x-versaly-signature']))) reject();`}</pre>
      </div>
    </div>
  );
}
