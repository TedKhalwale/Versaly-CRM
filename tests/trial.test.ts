import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deadlineAfterDay } from '../lib/trial';
import { getSubscriptionAccess } from '../lib/subscription';
import { PUT } from '../src/app/api/platform/organizations/[id]/trial/route';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(), updateMany: vi.fn(), audit: vi.fn(), admin: vi.fn(),
}));
vi.mock('../lib/auth', () => ({ authOptions: {} }));
vi.mock('../lib/platformAdmin', () => ({ requirePlatformAdmin: mocks.admin }));
vi.mock('../lib/prisma', () => ({ default: {
  organization: { findUnique: mocks.findUnique },
  $transaction: (work: Function) => work({ organization: { updateMany: mocks.updateMany }, platformAuditLog: { create: mocks.audit } }),
} }));

const trial = { planStatus: 'trialing', createdAt: new Date('2025-01-01'), trialEndsAt: null, trialOpenEnded: false };
beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue({ authorized: true, session: { user: { id: 'admin', email: 'admin@example.com' } } });
  mocks.updateMany.mockResolvedValue({ count: 1 });
});

describe('trial access', () => {
  it('allows 14 days by default and restores expired trials with either override', async () => {
    mocks.findUnique.mockResolvedValueOnce({ ...trial, createdAt: new Date() })
      .mockResolvedValueOnce(trial)
      .mockResolvedValueOnce({ ...trial, trialOpenEnded: true })
      .mockResolvedValueOnce({ ...trial, trialEndsAt: new Date(Date.now() + 86_400_000) });
    expect(await getSubscriptionAccess('org')).toMatchObject({ allowed: true, trialDaysRemaining: 14 });
    expect(await getSubscriptionAccess('org')).toMatchObject({ allowed: false, status: 'expired' });
    expect(await getSubscriptionAccess('org')).toMatchObject({ allowed: true, trialDaysRemaining: null });
    expect(await getSubscriptionAccess('org')).toMatchObject({ allowed: true, trialDaysRemaining: 1 });
  });
  it('honors the deadline and suspension for overridden trials', async () => {
    mocks.findUnique.mockResolvedValueOnce({ ...trial, trialEndsAt: new Date(Date.now()) })
      .mockResolvedValueOnce({ ...trial, trialOpenEnded: true, suspendedAt: new Date() });
    expect(await getSubscriptionAccess('org')).toMatchObject({ readOnly: true, status: 'expired' });
    expect(await getSubscriptionAccess('org')).toMatchObject({ readOnly: true, status: 'suspended' });
  });
});

function update(payload: unknown) {
  return PUT(new Request('http://localhost/', { method: 'PUT', body: JSON.stringify(payload) }), { params: { id: 'workspace' } });
}

describe('platform trial controls', () => {
  it('requires a platform administrator', async () => {
    mocks.admin.mockResolvedValue({ authorized: false });
    expect((await update({ lastDay: null })).status).toBe(403);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
  it('validates dates and requires an explicit choice', async () => {
    for (const payload of [{}, { lastDay: '' }, { lastDay: '2026-02-29' }]) {
      expect((await update(payload)).status).toBe(400);
    }
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(deadlineAfterDay('2028-02-29')?.toISOString()).toBe('2028-03-01T00:00:00.000Z');
  });
  it.each([null, '2026-12-31'])('saves and audits the trial setting %s', async (lastDay) => {
    const response = await update({ lastDay });
    expect(response.status).toBe(200);
    const deadline = lastDay ? new Date('2027-01-01T00:00:00Z') : null;
    expect(await response.json()).toEqual({ trialDeadline: deadline?.toISOString() ?? null });
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 'workspace', planStatus: 'trialing' }, data: { trialEndsAt: deadline, trialOpenEnded: !lastDay },
    });
    expect(mocks.audit).toHaveBeenCalledOnce();
  });
  it('rejects workspaces that have moved onto paid billing', async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    expect((await update({ lastDay: null })).status).toBe(409);
    expect(mocks.audit).not.toHaveBeenCalled();
  });
});
