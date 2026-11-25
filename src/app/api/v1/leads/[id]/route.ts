import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { apiAuth } from '@/lib/integrations';

const SELECT = {
  id: true, contactName: true, companyName: true, jobTitle: true, email: true, phone: true, location: true, pipelineStage: true,
  leadSource: true, dealValue: true, notes: true, customFields: true, assignedToId: true, branchId: true, marketingOptOut: true, createdAt: true, updatedAt: true,
} as const;
const EDITABLE = ['contactName', 'companyName', 'jobTitle', 'email', 'phone', 'location', 'pipelineStage', 'notes'] as const;

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, error } = await apiAuth(req);
  if (error) return error;
  const lead = await prisma.lead.findFirst({ where: { id: params.id, organizationId: auth.organizationId }, select: SELECT });
  if (!lead) return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
  return NextResponse.json({ data: lead });
}

/** Updates the given fields: contactName, companyName, jobTitle, email, phone, location, pipelineStage, notes, dealValue. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, error } = await apiAuth(req, true);
  if (error) return error;
  const lead = await prisma.lead.findFirst({ where: { id: params.id, organizationId: auth.organizationId }, select: { id: true } });
  if (!lead) return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return NextResponse.json({ error: 'Send a JSON object.' }, { status: 400 });
  const data: Record<string, unknown> = {};
  for (const k of EDITABLE) if (k in b) data[k] = b[k] === null ? null : String(b[k]).trim().slice(0, 2000);
  if (data.contactName === null || data.contactName === '') return NextResponse.json({ error: 'contactName cannot be empty.' }, { status: 400 });
  if ('dealValue' in b) {
    const v = b.dealValue === null ? null : Number(b.dealValue);
    if (v !== null && !Number.isFinite(v)) return NextResponse.json({ error: 'dealValue must be a number.' }, { status: 400 });
    data.dealValue = v;
  }
  if (!Object.keys(data).length) return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 });
  try {
    const updated = await prisma.lead.update({ where: { id: lead.id }, data, select: SELECT });
    return NextResponse.json({ data: updated });
  } catch (e: any) {
    if (e?.code === 'P2002') return NextResponse.json({ error: 'Another lead already has this email.' }, { status: 409 });
    throw e;
  }
}
