'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const KEY = 'vl-onboarding';

/** The welcome page marks setup as in progress; other pages then return to it after an onboarding action. */
export const onboarding = {
  start: () => { try { sessionStorage.setItem(KEY, '1'); } catch {} },
  end: () => { try { sessionStorage.removeItem(KEY); } catch {} },
  active: () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } },
};

/** "Back to setup" bar shown on every page while the onboarding checklist is unfinished. */
export default function OnboardingReturnBar() {
  const pathname = usePathname();
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(pathname !== '/welcome' && onboarding.active()); }, [pathname]);
  if (!show) return null;
  return (
    <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-orange/40 bg-brand-orange/10 px-4 py-2.5 text-sm text-brand-cream">
      <span>You&apos;re setting up your workspace.</span>
      <span className="flex items-center gap-3">
        <Link href="/welcome" className="font-semibold text-white underline">Back to setup →</Link>
        <button onClick={() => { onboarding.end(); setShow(false); }} className="text-xs text-brand-cream/70 hover:text-white">Hide</button>
      </span>
    </div>
  );
}
