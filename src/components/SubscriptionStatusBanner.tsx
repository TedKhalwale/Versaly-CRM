'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import type { SubscriptionAccess } from '@/lib/subscription';
import { trialTimeLabel } from '@/lib/trial';
import { useSession } from 'next-auth/react';

type Status = SubscriptionAccess & { isPlatformAdmin?: boolean };

function useNotice(key: string, version: string | undefined) {
  const [visible, setVisible] = useState<string | null>(null);
  const identity = JSON.stringify([key, version]);
  useEffect(() => {
    if (!version) return;
    try {
      setVisible(localStorage.getItem(key) === version ? null : identity);
    } catch {
      setVisible(identity);
    }
  }, [key, version, identity]);

  function dismiss() {
    setVisible(null);
    try {
      if (version) localStorage.setItem(key, version);
    } catch {
      // Still allow dismissal when browser storage is unavailable.
    }
  }
  return { visible: Boolean(version) && visible === identity, dismiss };
}

function CloseNotice({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg hover:bg-black/15 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4">
      <X size={18} aria-hidden="true" />
    </button>
  );
}

/** Top-of-app banners: subscription state (trial / read-only) and unconfirmed email. */
export default function SubscriptionStatusBanner() {
  const { data: session } = useSession();
  const user = session?.user;
  const account = `crm:notice:${user?.id}:${user?.organizationId}`;
  const [status, setStatus] = useState<Status | null>(null);
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');

  useEffect(() => {
    setStatus(null);
    if (!user?.id) return;
    const controller = new AbortController();
    fetch('/api/subscription/status', { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then(data => { if (!controller.signal.aborted) setStatus(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [user?.id, user?.organizationId]);

  async function resendVerification() {
    setResend('sending');
    const res = await fetch('/api/auth/verify-email', { method: 'PUT' }).catch(() => null);
    setResend(res?.ok ? 'sent' : 'failed');
  }

  const isPlatformAdmin = session?.user?.isPlatformAdmin || status?.isPlatformAdmin;
  const trial = useNotice(`${account}:trial`, status?.status === 'trialing' ? status.trialEndsAt ?? 'open' : undefined);
  const verification = useNotice(`${account}:verify`, user?.emailVerified === false ? user.email ?? 'unverified' : undefined);
  const rows: React.ReactNode[] = [];

  if (!isPlatformAdmin && status?.status === 'trialing' && trial.visible) {
    rows.push(
      <div key="trial" className="relative min-h-10 bg-amber-500 px-11 py-2 text-center text-sm font-semibold text-black">
        Free trial · {trialTimeLabel(status.trialDaysRemaining)}.{' '}
        <Link className="underline" href="/settings/billing">Choose a plan</Link>
        <CloseNotice label="Dismiss free trial notice" onClick={trial.dismiss} />
      </div>
    );
  } else if (!isPlatformAdmin && status?.readOnly) {
    rows.push(
      <div key="readonly" className="bg-red-600 px-4 py-2 text-center text-sm font-semibold text-white">
        {status.reason || 'Subscription action required.'}{' '}
        <Link className="underline" href="/settings/billing">Manage subscription</Link>
      </div>
    );
  }

  if (user && verification.visible) {
    rows.push(
      <div key="verify" className="relative min-h-10 break-words bg-ink-700 px-11 py-2 text-center text-sm text-brand-cream">
        Please confirm your email address ({user.email}).{' '}
        {resend === 'sent' ? (
          <span role="status">Email sent. Check your inbox.</span>
        ) : (
          <button type="button" onClick={resendVerification} disabled={resend === 'sending'} className="font-semibold underline disabled:opacity-60">
            {resend === 'sending' ? 'Sending…' : resend === 'failed' ? 'Could not send. Try again' : 'Resend email'}
          </button>
        )}
        <CloseNotice label="Dismiss email verification notice" onClick={verification.dismiss} />
      </div>
    );
  }

  if (!rows.length) return null;
  // In the page flow (not fixed), so it never covers page content.
  return <div className="mb-4 overflow-hidden rounded-xl lg:mr-24">{rows}</div>;
}
