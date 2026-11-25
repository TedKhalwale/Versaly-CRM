import { describe as group, expect, it, vi } from 'vitest';

vi.mock('../lib/prisma', () => ({ default: {} }));
vi.mock('../lib/payments', () => ({ publicBaseUrl: () => 'https://example.test' }));

import { actionFor, isAllowed, moduleForPath, normalizePermissions } from '../lib/permissions';
import { describe, webhookEvent } from '../lib/audit';
import { reportDue } from '../lib/scheduledReports';

group('custom role permissions', () => {
  const collections = normalizePermissions({ payments: { edit: true }, invoices: { view: true, export: true }, bogus: { view: true }, leads: { delete: 0 } });

  it('keeps known modules only and makes edit/delete/export imply view', () => {
    expect(collections.payments).toEqual({ view: true, edit: true, delete: false, export: false });
    expect(collections.invoices).toEqual({ view: true, edit: false, delete: false, export: true });
    expect(collections.leads).toEqual({ view: false, edit: false, delete: false, export: false });
    expect('bogus' in collections).toBe(false);
  });

  it('maps methods and downloads to actions', () => {
    expect(actionFor('GET', '/api/leads')).toBe('view');
    expect(actionFor('GET', '/api/audit', '?format=csv')).toBe('export');
    expect(actionFor('GET', '/api/leads/1/export')).toBe('export');
    expect(actionFor('DELETE', '/api/leads/1')).toBe('delete');
    expect(actionFor('PATCH', '/api/leads/1')).toBe('edit');
  });

  it('matches whole path segments, and leaves profile pages open', () => {
    expect(moduleForPath('/leads/abc')).toBe('leads');
    expect(moduleForPath('/leadsx')).toBeNull();
    expect(moduleForPath('/settings')).toBeNull();
    expect(moduleForPath('/api/settings/password')).toBeNull();
    expect(moduleForPath('/settings/enterprise')).toBe('settings');
  });

  it('enforces the role, and no role means unrestricted', () => {
    expect(isAllowed(null, '/api/leads', 'DELETE')).toBe(true);
    expect(isAllowed(collections, '/api/payments', 'POST')).toBe(true);
    expect(isAllowed(collections, '/api/payments', 'DELETE')).toBe(false);
    expect(isAllowed(collections, '/api/invoices', 'GET', 'format=csv')).toBe(true);
    expect(isAllowed(collections, '/api/invoices', 'POST')).toBe(false);
    expect(isAllowed(collections, '/leads', 'GET')).toBe(false);
    expect(isAllowed(collections, '/dashboard', 'GET')).toBe(true);
  });
});

group('audit trail and webhooks', () => {
  it('names webhook events', () => {
    expect(webhookEvent('Lead', 'create')).toBe('lead.created');
    expect(webhookEvent('SalesInvoice', 'updateMany')).toBe('invoice.updated');
    expect(webhookEvent('Proposal', 'delete')).toBe('quote.deleted');
    expect(webhookEvent('PaymentPlan', 'upsert')).toBe('payment_plan.updated');
  });

  it('describes records for the log', () => {
    expect(describe('SalesInvoice', { number: 'INV-0004', total: 11600 })).toBe('SalesInvoice "INV-0004" (KES 11,600)');
    expect(describe('Lead', { contactName: 'Achieng' })).toBe('Lead "Achieng"');
    expect(describe('Lead', { id: 'x' })).toBeNull();
  });
});

group('scheduled reports', () => {
  // 2026-11-30 is a Monday; 06:00 UTC is 09:00 in Nairobi.
  const monday = new Date('2026-11-30T06:00:00Z');
  it('sends weekly on Mondays and monthly on the 1st, Nairobi time', () => {
    expect(reportDue('WEEKLY', null, monday)).toBe(true);
    expect(reportDue('MONTHLY', null, monday)).toBe(false);
    expect(reportDue('MONTHLY', null, new Date('2026-11-30T22:00:00Z'))).toBe(true); // already 1 Dec in Nairobi
    expect(reportDue(null, null, monday)).toBe(false);
  });
  it('does not send twice in one day', () => {
    expect(reportDue('WEEKLY', new Date('2026-11-30T03:00:00Z'), monday)).toBe(false);
    expect(reportDue('WEEKLY', new Date('2026-11-23T06:00:00Z'), monday)).toBe(true);
  });
});
