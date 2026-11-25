import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { blockIfReadOnly } from '@/lib/subscription';
import { getOrgContext, unauthorized } from '@/lib/tenant';
import { planHasFeature } from '@/lib/plans';

/** Data-retention and scheduled-report settings. */
export async function GET() {
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  const org = await prisma.organization.findUnique({ where: { id: ctx.orgId }, select: { retentionMonths: true, reportFrequency: true, lastReportAt: true } });
  return NextResponse.json(org);
}

/** { retentionMonths: number | null, reportFrequency: 'WEEKLY' | 'MONTHLY' | null } — admins only. */
export async function PATCH(req: NextRequest) {
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (ctx.role !== 'ADMIN') return NextResponse.json({ error: 'Only workspace admins can change these settings.' }, { status: 403 });
  const org = await prisma.organization.findUnique({ where: { id: ctx.orgId }, select: { plan: true } });
  const b = await req.json().catch(() => ({}));
  const data: any = {};
  if (b.retentionMonths !== undefined) {
    if (!planHasFeature(org?.plan, 'data_retention')) return NextResponse.json({ error: 'Data-retention rules are included in Enterprise.', upgradeRequired: true }, { status: 403 });
    const m = b.retentionMonths === null || b.retentionMonths === '' ? null : Math.round(Number(b.retentionMonths));
    if (m !== null && (!Number.isFinite(m) || m < 6 || m > 120)) return NextResponse.json({ error: 'Keep lost deals for between 6 and 120 months.' }, { status: 400 });
    data.retentionMonths = m;
  }
  if (b.reportFrequency !== undefined) {
    if (!planHasFeature(org?.plan, 'scheduled_reports')) return NextResponse.json({ error: 'Scheduled reports are included in Enterprise.', upgradeRequired: true }, { status: 403 });
    data.reportFrequency = ['WEEKLY', 'MONTHLY'].includes(String(b.reportFrequency).toUpperCase()) ? String(b.reportFrequency).toUpperCase() : null;
  }
  await prisma.organization.update({ where: { id: ctx.orgId }, data });
  return NextResponse.json({ success: true });
}
