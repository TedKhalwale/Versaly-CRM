const DAY_MS = 86_400_000;

type WorkspaceTrial = { createdAt: Date; trialEndsAt: Date | null; trialOpenEnded: boolean };

export function trialDeadline(org: WorkspaceTrial): Date | null {
  if (org.trialOpenEnded) return null;
  return org.trialEndsAt ?? new Date(org.createdAt.getTime() + 14 * DAY_MS);
}

export function trialDaysLeft(org: WorkspaceTrial, now = new Date()) {
  const end = trialDeadline(org);
  return end ? Math.max(0, Math.ceil((end.getTime() - now.getTime()) / DAY_MS)) : null;
}

/** A chosen final day includes the whole calendar day in UTC. */
export function deadlineAfterDay(day: unknown): Date | null {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith('0000')) return null;
  const start = new Date(day + 'T00:00:00Z');
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== day) return null;
  return new Date(start.getTime() + DAY_MS);
}

export function trialTimeLabel(days: number | null | undefined) {
  if (days == null) return 'No end date';
  if (days === 0) return 'Trial ended';
  return `${days} day${days === 1 ? '' : 's'} remaining`;
}
