import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { apiAuth } from '@/lib/integrations';

/** M-Pesa payments, newest first. ?status=PAID&leadId=…&since=ISO-date (max 100, use ?cursor=<last id> for more). */
export async function GET(req: NextRequest) {
  const { auth, error } = await apiAuth(req);
  if (error) return error;
  const q = req.nextUrl.searchParams;
  const since = q.get('since') ? new Date(q.get('since')!) : null;
  const payments = await prisma.payment.findMany({
    where: {
      organizationId: auth.organizationId,
      ...(q.get('status') ? { status: q.get('status')!.toUpperCase() } : {}),
      ...(q.get('leadId') ? { leadId: q.get('leadId')! } : {}),
      ...(since && !isNaN(+since) ? { createdAt: { gte: since } } : {}),
    },
    select: { id: true, leadId: true, salesInvoiceId: true, source: true, status: true, amount: true, phone: true, payerName: true, accountRef: true, mpesaReceipt: true, paidAt: true, createdAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 100,
    ...(q.get('cursor') ? { cursor: { id: q.get('cursor')! }, skip: 1 } : {}),
  });
  return NextResponse.json({ data: payments, nextCursor: payments.length === 100 ? payments[99].id : null });
}
