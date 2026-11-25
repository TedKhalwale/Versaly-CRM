import prisma from './prisma';
import { planHasFeature } from './plans';
import { getStageGroups } from './stages';
import { sendEmail } from './email';
import { publicBaseUrl } from './payments';

/** Whether a WEEKLY (Mondays) or MONTHLY (1st) report is due today in Nairobi time and not already sent today. */
export function reportDue(frequency: string | null, lastAt: Date | null, now = new Date()) {
  const nairobi = new Date(now.getTime() + 3 * 3600_000); // EAT is UTC+3 all year
  const due = frequency === 'WEEKLY' ? nairobi.getUTCDay() === 1 : frequency === 'MONTHLY' ? nairobi.getUTCDate() === 1 : false;
  if (!due) return false;
  return !lastAt || now.getTime() - lastAt.getTime() > 20 * 3600_000;
}

const kes = (n: number) => `KES ${Math.round(n).toLocaleString('en-US')}`;

/** Emails each due workspace's admins and managers a short performance summary. Runs from the daily cron. */
export async function runScheduledReports(now = new Date()) {
  const orgs = await prisma.organization.findMany({ where: { reportFrequency: { not: null } }, select: { id: true, name: true, plan: true, reportFrequency: true, lastReportAt: true } });
  let sent = 0;
  for (const org of orgs) {
    if (!planHasFeature(org.plan, 'scheduled_reports') || !reportDue(org.reportFrequency, org.lastReportAt, now)) continue;
    const from = new Date(now);
    if (org.reportFrequency === 'WEEKLY') from.setDate(from.getDate() - 7); else from.setMonth(from.getMonth() - 1);
    const groups = await getStageGroups(org.id);
    const [newLeads, won, paid, open, recipients] = await Promise.all([
      prisma.lead.count({ where: { organizationId: org.id, createdAt: { gte: from } } }),
      prisma.lead.aggregate({ where: { organizationId: org.id, pipelineStage: { in: groups.won }, updatedAt: { gte: from } }, _count: true, _sum: { dealValue: true } }),
      prisma.payment.aggregate({ where: { organizationId: org.id, status: 'PAID', paidAt: { gte: from } }, _count: true, _sum: { amount: true } }),
      prisma.salesInvoice.findMany({ where: { organizationId: org.id, kind: 'INVOICE', status: 'SENT' }, select: { total: true, amountPaid: true } }),
      prisma.user.findMany({ where: { organizationId: org.id, isActive: true, role: { in: ['ADMIN', 'MANAGER'] } }, select: { email: true } }),
    ]);
    const outstanding = open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0);
    const period = org.reportFrequency === 'WEEKLY' ? 'last 7 days' : 'last month';
    const text = [
      `${org.name}: your ${org.reportFrequency === 'WEEKLY' ? 'weekly' : 'monthly'} summary (${period})`,
      '',
      `New leads: ${newLeads}`,
      `Deals won: ${won._count} (${kes(won._sum.dealValue || 0)})`,
      `M-Pesa received: ${paid._count} payments, ${kes(paid._sum.amount || 0)}`,
      `Unpaid invoices: ${open.length} (${kes(outstanding)} outstanding)`,
      '',
      `Full reports: ${publicBaseUrl()}/reports`,
    ].join('\n');
    let delivered = false;
    for (const r of recipients) {
      const res = await sendEmail({ to: r.email, subject: `${org.name}: ${org.reportFrequency === 'WEEKLY' ? 'weekly' : 'monthly'} CRM summary`, text }).catch(() => ({ sent: false }));
      delivered ||= Boolean(res.sent);
    }
    if (delivered) { sent++; await prisma.organization.update({ where: { id: org.id }, data: { lastReportAt: now } }); }
  }
  return { sent };
}
