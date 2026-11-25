import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { blockIfFeatureMissing, blockIfReadOnly } from '@/lib/subscription';
import { getOrgContext, unauthorized } from '@/lib/tenant';
import { normalizePermissions } from '@/lib/permissions';

const adminOnly = () => NextResponse.json({ error: 'Only workspace admins can manage roles.' }, { status: 403 });

export async function GET() {
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  const roles = await prisma.customRole.findMany({ where: { organizationId: ctx.orgId }, include: { _count: { select: { users: true } } }, orderBy: { name: 'asc' } });
  return NextResponse.json({ roles });
}

/** { name, permissions } creates a role; with { id } it updates that role. */
export async function POST(req: NextRequest) {
  const gate = await blockIfFeatureMissing('custom_roles');
  if (gate) return gate;
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (ctx.role !== 'ADMIN') return adminOnly();
  const b = await req.json().catch(() => ({}));
  const name = String(b.name || '').trim().slice(0, 60);
  if (!name) return NextResponse.json({ error: 'Give the role a name, e.g. "Collections agent".' }, { status: 400 });
  const permissions = normalizePermissions(b.permissions) as any;
  try {
    if (b.id) {
      const done = await prisma.customRole.updateMany({ where: { id: String(b.id), organizationId: ctx.orgId }, data: { name, permissions } });
      if (!done.count) return NextResponse.json({ error: 'Role not found.' }, { status: 404 });
      return NextResponse.json({ success: true });
    }
    const role = await prisma.customRole.create({ data: { organizationId: ctx.orgId, name, permissions } });
    return NextResponse.json({ role }, { status: 201 });
  } catch (e: any) {
    if (e?.code === 'P2002') return NextResponse.json({ error: 'A role with that name already exists.' }, { status: 409 });
    throw e;
  }
}

/** Deleting a role returns its users to their base role (Manager / Agent). */
export async function DELETE(req: NextRequest) {
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (ctx.role !== 'ADMIN') return adminOnly();
  const done = await prisma.customRole.deleteMany({ where: { id: req.nextUrl.searchParams.get('id') || '', organizationId: ctx.orgId } });
  return done.count ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Role not found.' }, { status: 404 });
}
