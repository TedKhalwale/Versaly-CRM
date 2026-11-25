import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { blockIfFeatureMissing, blockIfReadOnly } from '@/lib/subscription';
import { getOrgContext, unauthorized } from '@/lib/tenant';
import { newShareToken } from '@/lib/documents';
import { publicBaseUrl } from '@/lib/payments';

/** Client portal link for this customer (creates it once). { reset: true } issues a new link and disables the old one. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const gate = await blockIfFeatureMissing('client_portal');
  if (gate) return gate;
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  const lead = await prisma.lead.findFirst({ where: { id: params.id, organizationId: ctx.orgId }, select: { id: true, portalToken: true } });
  if (!lead) return NextResponse.json({ error: 'Contact not found.' }, { status: 404 });
  const b = await req.json().catch(() => ({}));
  let token = lead.portalToken;
  if (!token || b.reset) {
    token = newShareToken();
    await prisma.lead.update({ where: { id: lead.id }, data: { portalToken: token } });
  }
  return NextResponse.json({ url: `${publicBaseUrl()}/portal/${token}` });
}
