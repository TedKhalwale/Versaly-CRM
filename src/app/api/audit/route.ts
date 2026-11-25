import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { blockIfFeatureMissing } from '@/lib/subscription';
import { getOrgContext, isManagerRole, unauthorized } from '@/lib/tenant';
import { toCsv } from '@/lib/csv';

/** Workspace audit trail. ?q= &type= &from= &to= &page= ; ?format=csv downloads up to 50,000 rows. */
export async function GET(req: NextRequest) {
  const gate = await blockIfFeatureMissing('audit_log');
  if (gate) return gate;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (!isManagerRole(ctx.role)) return NextResponse.json({ error: 'Only admins and managers can view the audit trail.' }, { status: 403 });

  const q = req.nextUrl.searchParams;
  const where: any = { organizationId: ctx.orgId };
  if (q.get('type')) where.entityType = q.get('type');
  const text = (q.get('q') || '').trim();
  if (text) where.OR = [{ summary: { contains: text, mode: 'insensitive' } }, { userEmail: { contains: text, mode: 'insensitive' } }, { entityId: text }];
  const from = q.get('from') ? new Date(q.get('from')!) : null;
  const to = q.get('to') ? new Date(`${q.get('to')}T23:59:59.999Z`) : null;
  if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) return NextResponse.json({ error: 'Invalid date.' }, { status: 400 });
  if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };

  if (q.get('format') === 'csv') {
    const rows = await prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50000 });
    const csv = toCsv(['Date (UTC)', 'User', 'Action', 'Record type', 'Record ID', 'Details'], rows.map((r) => [r.createdAt.toISOString(), r.userEmail || 'System', r.action, r.entityType, r.entityId, r.summary]));
    return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="audit-trail-${new Date().toISOString().slice(0, 10)}.csv"` } });
  }

  const page = Math.max(1, Number(q.get('page')) || 1);
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * 50, take: 50 }),
    prisma.auditLog.count({ where }),
  ]);
  return NextResponse.json({ rows, total, page, pages: Math.max(1, Math.ceil(total / 50)) });
}
