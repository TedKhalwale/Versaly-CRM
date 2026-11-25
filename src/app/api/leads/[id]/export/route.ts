import { NextRequest, NextResponse } from 'next/server';
import { getOrgContext, isManagerRole, unauthorized } from '@/lib/tenant';
import { exportContact } from '@/lib/compliance';

/** Data-access request: everything stored about this contact as a JSON download (admins and managers). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (!isManagerRole(ctx.role)) return NextResponse.json({ error: 'Only admins and managers can export a contact\'s data.' }, { status: 403 });
  const data = await exportContact(ctx.orgId, params.id);
  if (!data) return NextResponse.json({ error: 'Contact not found.' }, { status: 404 });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="contact-data-${params.id.slice(0, 8)}.json"` },
  });
}
