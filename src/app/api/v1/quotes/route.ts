import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { apiAuth } from '@/lib/integrations';
import { publicBaseUrl } from '@/lib/payments';

/** Quotes, newest first. ?leadId=…&status=sent (max 100, ?cursor=<last id> for more). */
export async function GET(req: NextRequest) {
  const { auth, error } = await apiAuth(req);
  if (error) return error;
  const q = req.nextUrl.searchParams;
  const rows = await prisma.proposal.findMany({
    where: { organizationId: auth.organizationId, ...(q.get('leadId') ? { leadId: q.get('leadId')! } : {}), ...(q.get('status') ? { status: q.get('status')!.toLowerCase() } : {}) },
    select: { id: true, leadId: true, number: true, title: true, status: true, items: true, subtotal: true, vatTotal: true, value: true, validUntil: true, acceptedName: true, acceptedAt: true, shareToken: true, createdAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 100,
    ...(q.get('cursor') ? { cursor: { id: q.get('cursor')! }, skip: 1 } : {}),
  });
  const base = publicBaseUrl();
  const data = rows.map(({ shareToken, ...r }) => ({ ...r, total: r.value, url: shareToken ? `${base}/q/${shareToken}` : null }));
  return NextResponse.json({ data, nextCursor: rows.length === 100 ? rows[99].id : null });
}
