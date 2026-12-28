import { NextResponse } from 'next/server';
import { requirePlatformAdmin } from '@/lib/platformAdmin';
import prisma from '@/lib/prisma';
import { deadlineAfterDay } from '@/lib/trial';

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const { authorized, session } = await requirePlatformAdmin();
  const email = session?.user?.email;
  if (!authorized || !email) return NextResponse.json({ error: 'Platform administrator access required.' }, { status: 403 });

  const body = await request.json().catch(() => null);
  const openEnded = body?.lastDay === null;
  const deadline = deadlineAfterDay(body?.lastDay);
  if (!openEnded && !deadline) return NextResponse.json({ error: 'Choose a valid final trial day or select no end date.' }, { status: 400 });

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.organization.updateMany({
      where: { id: params.id, planStatus: 'trialing' },
      data: { trialOpenEnded: openEnded, trialEndsAt: deadline },
    });
    if (!result.count) return false;
    await tx.platformAuditLog.create({ data: {
      organizationId: params.id, actorUserId: session.user.id || null, actorEmail: email,
      action: 'trial.updated', metadata: { lastDay: body.lastDay, timeZone: 'UTC' },
    } });
    return true;
  });
  if (!updated) return NextResponse.json({ error: 'This workspace no longer has an editable trial. Refresh the console.' }, { status: 409 });
  return NextResponse.json({ trialDeadline: deadline });
}
