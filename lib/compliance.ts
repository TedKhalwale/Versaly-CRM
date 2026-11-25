import { Prisma } from '@prisma/client';
import prisma from './prisma';
import { getStageGroups } from './stages';
import { planHasFeature } from './plans';

/**
 * Kenya Data Protection Act tools: a contact's data export (access request), permanent erasure
 * (deletion request) and automatic retention for lost deals.
 */

/** Everything stored about one contact, as JSON for a data-access request. */
export async function exportContact(organizationId: string, leadId: string) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, organizationId },
    include: {
      tasks: true, proposals: true, outreachLogs: true, activityEvents: true, calendarEvents: true,
      payments: true, paymentPlans: { include: { installments: true } }, salesInvoices: true, channelIdentities: true,
      conversations: { include: { messages: { where: { isInternal: false } } } },
    },
  });
  if (!lead) return null;
  const { portalToken: _token, ...data } = lead;
  return { exportedAt: new Date().toISOString(), contact: data };
}

/**
 * Permanently removes a contact. Conversations are deleted too (they only link to the lead, so they would
 * otherwise keep the person's messages). Payments and invoices are financial records required by law
 * (KRA keeps them 5 years): they are kept, but the link to the person is removed and names are blanked.
 */
export async function eraseContact(organizationId: string, leadId: string): Promise<false | 'deleted' | 'anonymised'> {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId }, select: { id: true, _count: { select: { salesInvoices: true } } } });
  if (!lead) return false;
  const common = [
    prisma.conversation.deleteMany({ where: { organizationId, leadId } }),
    prisma.payment.updateMany({ where: { organizationId, leadId }, data: { payerName: null, phone: null } }),
  ];
  if (lead._count.salesInvoices) {
    // Invoices must be kept, and they belong to the contact record: keep the record but strip the person from it.
    await prisma.$transaction([
      ...common,
      prisma.activityEvent.deleteMany({ where: { leadId } }),
      prisma.lead.update({
        where: { id: leadId },
        data: {
          contactName: 'Erased contact', companyName: null, jobTitle: null, email: null, phone: null, website: null, location: null,
          instagram: null, linkedin: null, facebook: null, tiktok: null, xHandle: null, notes: null, customFields: Prisma.DbNull,
          consentAt: null, consentSource: null, portalToken: null, marketingOptOut: true,
        },
      }),
    ]);
    return 'anonymised';
  }
  await prisma.$transaction([...common, prisma.lead.delete({ where: { id: leadId } })]);
  return 'deleted';
}

/** Erases lost deals untouched for the workspace's retention period. Runs from the daily cron. */
export async function runRetention(now = new Date()) {
  const orgs = await prisma.organization.findMany({ where: { retentionMonths: { not: null } }, select: { id: true, plan: true, retentionMonths: true } });
  let erased = 0;
  for (const org of orgs) {
    if (!org.retentionMonths || !planHasFeature(org.plan, 'data_retention')) continue;
    const cutoff = new Date(now);
    cutoff.setMonth(cutoff.getMonth() - org.retentionMonths);
    const lost = (await getStageGroups(org.id)).lost;
    if (!lost.length) continue;
    const stale = await prisma.lead.findMany({ where: { organizationId: org.id, pipelineStage: { in: lost }, updatedAt: { lt: cutoff } }, select: { id: true }, take: 200 });
    for (const l of stale) if (await eraseContact(org.id, l.id)) erased++;
  }
  return { erased };
}
