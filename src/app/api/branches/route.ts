import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { blockIfFeatureMissing, blockIfReadOnly } from '@/lib/subscription';
import { getOrgContext, unauthorized } from '@/lib/tenant';

const adminOnly = () => NextResponse.json({ error: 'Only workspace admins can manage branches.' }, { status: 403 });

export async function GET() {
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  const branches = await prisma.branch.findMany({
    where: { organizationId: ctx.orgId },
    include: { _count: { select: { users: true, leads: true, mpesaAccounts: true } } },
    orderBy: { name: 'asc' },
  });
  return NextResponse.json({ branches });
}

/** { name } creates a branch; { id, name } renames it; { leadIds, branchId } moves leads into a branch (branchId '' = none). */
export async function POST(req: NextRequest) {
  const gate = await blockIfFeatureMissing('branches');
  if (gate) return gate;
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (ctx.role !== 'ADMIN') return adminOnly();
  const b = await req.json().catch(() => ({}));

  if (Array.isArray(b.leadIds)) {
    const branchId = b.branchId ? String(b.branchId) : null;
    if (branchId && !(await prisma.branch.findFirst({ where: { id: branchId, organizationId: ctx.orgId } }))) return NextResponse.json({ error: 'Branch not found.' }, { status: 404 });
    const done = await prisma.lead.updateMany({ where: { id: { in: b.leadIds.map(String).slice(0, 1000) }, organizationId: ctx.orgId }, data: { branchId } });
    return NextResponse.json({ moved: done.count });
  }

  const name = String(b.name || '').trim().slice(0, 60);
  if (!name) return NextResponse.json({ error: 'Give the branch a name, e.g. "Mombasa".' }, { status: 400 });
  try {
    if (b.id) {
      const done = await prisma.branch.updateMany({ where: { id: String(b.id), organizationId: ctx.orgId }, data: { name } });
      return done.count ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Branch not found.' }, { status: 404 });
    }
    return NextResponse.json({ branch: await prisma.branch.create({ data: { organizationId: ctx.orgId, name } }) }, { status: 201 });
  } catch (e: any) {
    if (e?.code === 'P2002') return NextResponse.json({ error: 'A branch with that name already exists.' }, { status: 409 });
    throw e;
  }
}

/** Deleting a branch keeps its leads and users; they simply have no branch (visible to the whole workspace). */
export async function DELETE(req: NextRequest) {
  const readOnly = await blockIfReadOnly();
  if (readOnly) return readOnly;
  const ctx = await getOrgContext();
  if (!ctx) return unauthorized();
  if (ctx.role !== 'ADMIN') return adminOnly();
  const done = await prisma.branch.deleteMany({ where: { id: req.nextUrl.searchParams.get('id') || '', organizationId: ctx.orgId } });
  return done.count ? NextResponse.json({ success: true }) : NextResponse.json({ error: 'Branch not found.' }, { status: 404 });
}
