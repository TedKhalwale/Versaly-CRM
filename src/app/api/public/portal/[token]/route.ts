import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { planHasFeature } from '@/lib/plans';
import { balanceDue, invoiceStatus } from '@/lib/quotes';

export const dynamic = 'force-dynamic';

/** Public client portal: the customer's quotes, invoices and M-Pesa payments with this business. */
export async function GET(_req: NextRequest, { params }: { params: { token: string } }) {
  const lead = await prisma.lead.findUnique({
    where: { portalToken: params.token },
    include: {
      organization: { select: { name: true, legalName: true, plan: true } },
      proposals: { where: { status: { not: 'draft' }, shareToken: { not: null } }, orderBy: { createdAt: 'desc' }, select: { number: true, title: true, value: true, status: true, shareToken: true, createdAt: true } },
      salesInvoices: { where: { status: { not: 'DRAFT' } }, orderBy: { issueDate: 'desc' } },
      payments: { where: { status: 'PAID' }, orderBy: { paidAt: 'desc' }, select: { amount: true, mpesaReceipt: true, paidAt: true, description: true } },
    },
  });
  if (!lead?.organization || !planHasFeature(lead.organization.plan, 'client_portal')) return NextResponse.json({ error: 'This link is not valid.' }, { status: 404 });
  return NextResponse.json({
    business: lead.organization.legalName || lead.organization.name,
    customer: lead.companyName || lead.contactName,
    quotes: lead.proposals,
    invoices: lead.salesInvoices.map((i) => ({ number: i.number, kind: i.kind, total: i.total, balance: balanceDue(i), status: invoiceStatus(i), issueDate: i.issueDate, dueDate: i.dueDate, shareToken: i.shareToken })),
    payments: lead.payments,
  });
}
