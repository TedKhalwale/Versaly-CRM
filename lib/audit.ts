import type { PrismaClient } from '@prisma/client';
import { getAuthSecret } from './authSecret';

/**
 * Automatic audit trail + outbound webhooks for every change to business records.
 * Installed once as a Prisma query extension (see lib/prisma.ts), so no route can forget it.
 * shortcut: entries are written after the write returns, also inside transactions that later roll back;
 * acceptable for an activity trail, use an outbox table if exact transactional audit is ever required.
 */

const WRITE_OPS = new Set(['create', 'update', 'upsert', 'delete', 'createMany', 'updateMany', 'deleteMany']);

/** Models in the trail. Tokens, counters and sync bookkeeping (Organization, ApiKey, WebhookEndpoint...) are left out as noise. */
export const AUDITED = new Set([
  'Lead', 'Task', 'Proposal', 'SalesInvoice', 'Payment', 'PaymentPlan', 'CalendarEvent', 'User', 'AutomationWorkflow',
  'MpesaAccount', 'CustomField', 'PipelineStageConfig', 'Branch', 'CustomRole', 'EmailTemplate', 'Conversation',
]);

/** Models whose changes are also sent to the workspace's webhooks (records, not people or credentials). */
const WEBHOOK_MODELS = new Set(['Lead', 'Task', 'Proposal', 'SalesInvoice', 'Payment', 'PaymentPlan', 'CalendarEvent']);
const HIDDEN = ['password', 'consumerKey', 'consumerSecret', 'passkey', 'callbackToken', 'accessToken', 'appSecret', 'refreshToken'];

export const ACTION_OF: Record<string, string> = { create: 'created', createMany: 'created', update: 'updated', updateMany: 'updated', upsert: 'updated', delete: 'deleted', deleteMany: 'deleted' };

export function webhookEvent(model: string, operation: string) {
  const entity = model === 'SalesInvoice' ? 'invoice' : model === 'Proposal' ? 'quote' : model === 'PaymentPlan' ? 'payment_plan' : model === 'CalendarEvent' ? 'calendar_event' : model.toLowerCase();
  return `${entity}.${ACTION_OF[operation]}`;
}

export function describe(model: string, row: any): string | null {
  if (!row || typeof row !== 'object') return null;
  const name = row.contactName || row.title || row.number || row.name || row.label || row.email || row.mpesaReceipt;
  const money = typeof row.total === 'number' ? ` (KES ${row.total.toLocaleString('en-US')})` : typeof row.amount === 'number' ? ` (KES ${row.amount.toLocaleString('en-US')})` : '';
  return name ? `${model} "${String(name).slice(0, 80)}"${money}` : null;
}

const strip = (row: any) => Object.fromEntries(Object.entries(row || {}).filter(([k]) => !HIDDEN.includes(k)));

/** The signed-in user making this request, read from the session cookie (no database call). null for system work. */
async function currentActor(): Promise<{ id: string; email: string | null; orgId: string | null } | null> {
  try {
    const { cookies } = await import('next/headers');
    const jar = cookies();
    const raw = jar.get('__Secure-next-auth.session-token')?.value || jar.get('next-auth.session-token')?.value;
    if (!raw) return null;
    const { decode } = await import('next-auth/jwt');
    const t: any = await decode({ token: raw, secret: getAuthSecret() });
    return t?.id ? { id: String(t.id), email: t.email || null, orgId: t.organizationId || null } : null;
  } catch {
    return null; // outside a request (scripts, tests) or no session
  }
}

export function auditExtension(base: PrismaClient) {
  return {
    name: 'audit-trail',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }: any) {
          const result = await query(args);
          if (!AUDITED.has(model) || !WRITE_OPS.has(operation)) return result;
          try {
            const actor = await currentActor();
            const row = Array.isArray(result) ? null : result;
            const orgId = row?.organizationId || args?.data?.organizationId || args?.where?.organizationId || actor?.orgId;
            if (!orgId) return result;
            const many = operation.endsWith('Many');
            await base.auditLog.create({
              data: {
                organizationId: String(orgId),
                userId: actor?.id || null,
                userEmail: actor?.email || null,
                action: ACTION_OF[operation],
                entityType: model,
                entityId: many ? null : row?.id || args?.where?.id || null,
                summary: many ? `${(result as any)?.count ?? 0} ${model} record(s)` : describe(model, row),
              },
            });
            if (!many && row && WEBHOOK_MODELS.has(model)) {
              const { emitWebhookEvent } = await import('./integrations');
              await emitWebhookEvent(String(orgId), webhookEvent(model, operation), strip(row));
            }
          } catch (e) {
            console.warn('Audit trail write failed', (e as Error).message);
          }
          return result;
        },
      },
    },
  };
}
