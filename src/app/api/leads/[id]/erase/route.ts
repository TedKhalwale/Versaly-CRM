import { NextRequest, NextResponse } from 'next/server';
import { blockIfReadOnly } from '@/lib/subscription';
import { getOrgContext, isManagerRole, unauthorized } from '@/lib/tenant';
import { eraseContact } from '@/lib/compliance';

/** Deletion request: permanently erases the contact and their conversations. Body must confirm: { confirm: 'ERASE' }. */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (!isManagerRole(ctx.role)) return NextResponse.json({ error: 'Only admins and managers can erase a contact.' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  if (b.confirm !== 'ERASE') return NextResponse.json({ error: 'Type ERASE to confirm.' }, { status: 400 });
  const result = await eraseContact(ctx.orgId, params.id);
  if (!result) return NextResponse.json({ error: 'Contact not found.' }, { status: 404 });
  return NextResponse.json({
    result,
    message: result === 'deleted'
      ? 'The contact and their conversations were permanently erased.'
      : 'Personal details and conversations were erased. Their invoices are kept (KRA requires 5 years) under "Erased contact".',
  });
}
