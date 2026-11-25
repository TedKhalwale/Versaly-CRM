/**
 * Custom roles (Enterprise): per-module view / edit / delete / export permissions.
 * Enforced centrally in the middleware from the session token, for both pages and API routes.
 * Browser-safe (no imports), so the sidebar and the role editor use the same rules.
 */

export const MODULES = {
  leads: { label: 'Leads & pipeline', paths: ['/leads', '/pipeline', '/api/leads', '/api/pipeline', '/api/custom-fields', '/copilot', '/api/copilot', '/customer-success', '/api/customer-success'] },
  inbox: { label: 'Inbox, email, WhatsApp & SMS', paths: ['/inbox', '/api/inbox', '/email', '/api/email', '/whatsapp', '/api/whatsapp', '/api/sms', '/api/communications', '/outreach', '/api/outreach'] },
  payments: { label: 'Payments (M-Pesa)', paths: ['/payments', '/api/payments'] },
  invoices: { label: 'Quotes & invoices', paths: ['/proposals', '/invoices', '/api/proposals', '/api/invoices'] },
  calendar: { label: 'Calendar & tasks', paths: ['/calendar', '/tasks', '/api/calendar', '/api/tasks'] },
  reports: { label: 'Reports & dashboard data', paths: ['/reports', '/api/reports', '/activity', '/api/activity'] },
  automations: { label: 'Automations', paths: ['/automation', '/api/workflows'] },
  // Profile and password (/settings, /api/settings, /api/settings/password) always stay available.
  settings: { label: 'Settings, team & integrations', paths: ['/settings/', '/api/settings/invoicing', '/api/messaging', '/admin', '/api/admin', '/integrations', '/api/developer', '/api/audit', '/api/branches', '/api/roles', '/api/enterprise'] },
} as const;

export type Module = keyof typeof MODULES;
export const ACTIONS = ['view', 'edit', 'delete', 'export'] as const;
export type Action = (typeof ACTIONS)[number];
export type Permissions = Partial<Record<Module, Partial<Record<Action, boolean>>>>;

const under = (path: string, prefix: string) => (prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix || path.startsWith(`${prefix}/`));

export function moduleForPath(pathname: string): Module | null {
  for (const [key, m] of Object.entries(MODULES) as [Module, (typeof MODULES)[Module]][]) {
    if (m.paths.some((p) => under(pathname, p))) return key;
  }
  return null;
}

/** GET is view (or export when downloading CSV), DELETE is delete, everything else is edit. */
export function actionFor(method: string, pathname: string, search = ''): Action {
  const m = method.toUpperCase();
  if (m === 'DELETE') return 'delete';
  if (m === 'GET' || m === 'HEAD') return /(^|[?&])format=csv/.test(search) || /\/export(\/|$)/.test(pathname) ? 'export' : 'view';
  return 'edit';
}

/** null permissions = no custom role = unrestricted (the base role still applies). */
export function isAllowed(perms: Permissions | null | undefined, pathname: string, method: string, search = ''): boolean {
  if (!perms) return true;
  const mod = moduleForPath(pathname);
  if (!mod) return true;
  return Boolean(perms[mod]?.[actionFor(method, pathname, search)]);
}

export const canView = (perms: Permissions | null | undefined, mod: Module) => !perms || Boolean(perms[mod]?.view);

/** Cleans permissions sent from the role editor: only known modules/actions, booleans; edit/delete/export imply view. */
export function normalizePermissions(input: unknown): Permissions {
  const out: Permissions = {};
  const src = input && typeof input === 'object' ? (input as Record<string, any>) : {};
  for (const mod of Object.keys(MODULES) as Module[]) {
    const p = src[mod] || {};
    const row = Object.fromEntries(ACTIONS.map((a) => [a, Boolean(p[a])])) as Record<Action, boolean>;
    if (row.edit || row.delete || row.export) row.view = true;
    out[mod] = row;
  }
  return out;
}
