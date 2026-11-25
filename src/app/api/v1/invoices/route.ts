import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { apiAuth } from '@/lib/integrations';
import { balanceDue, invoiceStatus } from '@/lib/quotes';
import { publicBaseUrl } from '@/lib/payments';

/** Invoices and credit notes, newest first. ?leadId=… (max 100, ?cursor=<last id> for more). */
export async function GET(req: NextRequest) {
  const { auth, error } = await apiAuth(req);
  if (error) return error;
  const q = req.nextUrl.searchParams;
  const rows = await prisma.salesInvoice.findMany({
    where: { organizationId: auth.organizationId, ...(q.get('leadId') ? { leadId: q.get('leadId')! } : {}) },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 100,
    ...(q.get('cursor') ? { cursor: { id: q.get('cursor')! }, skip: 1 } : {}),
  });
  const base = publicBaseUrl();
  const data = rows.map((i) => ({
    id: i.id, leadId: i.leadId, number: i.number, kind: i.kind, items: i.items, subtotal: i.subtotal, vatTotal: i.vatTotal, total: i.total,
    amountPaid: i.amountPaid, balance: balanceDue(i), status: invoiceStatus(i), issueDate: i.issueDate, dueDate: i.dueDate,
    etimsStatus: i.etimsStatus, etimsReceiptNo: i.etimsReceiptNo, url: i.status === 'DRAFT' ? null : `${base}/i/${i.shareToken}`, createdAt: i.createdAt,
  }));
  return NextResponse.json({ data, nextCursor: rows.length === 100 ? rows[99].id : null });
}
