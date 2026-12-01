import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

export async function getAuthenticatedUser() {
  const session = await auth();
  if (!session?.user?.id) {
    return null;
  }

  return { id: session.user.id };
}

export function unauthorizedResponse() {
  return NextResponse.json(
    { error: { message: 'Authentication required' } },
    { status: 401 },
  );
}

export function notFoundResponse(resource: string) {
  return NextResponse.json(
    { error: { message: `${resource} not found` } },
    { status: 404 },
  );
}

export function ownedSystemWhere(
  userId: string,
  id?: string,
): Prisma.AiSystemWhereInput {
  return {
    createdByUserId: userId,
    ...(id ? { id } : {}),
  };
}

export function ownedAssessmentWhere(
  userId: string,
  id?: string,
  systemId?: string,
): Prisma.AssessmentWhereInput {
  return {
    ...(id ? { id } : {}),
    ...(systemId ? { aiSystemId: systemId } : {}),
    aiSystem: { is: { createdByUserId: userId } },
  };
}

export function ownedArtifactWhere(
  userId: string,
  id?: string,
  assessmentId?: string,
): Prisma.ArtifactWhereInput {
  return {
    ...(id ? { id } : {}),
    ...(assessmentId ? { assessmentId } : {}),
    assessment: {
      is: {
        aiSystem: { is: { createdByUserId: userId } },
      },
    },
  };
}

export async function ownedSystemAccess(userId: string, systemId: string) {
  try {
    const system = await prisma.aiSystem.findFirst({
      where: ownedSystemWhere(userId, systemId),
      select: { id: true },
    });
    return system ? null : notFoundResponse('System');
  } catch (error) {
    console.error('Unable to verify system ownership.', error);
    return NextResponse.json(
      { error: { message: 'Unable to verify system access.' } },
      { status: 503 },
    );
  }
}

export async function ownedAssessmentAccess(userId: string, assessmentId: string) {
  try {
    const assessment = await prisma.assessment.findFirst({
      where: ownedAssessmentWhere(userId, assessmentId),
      select: { id: true },
    });
    return assessment ? null : notFoundResponse('Assessment');
  } catch (error) {
    console.error('Unable to verify assessment ownership.', error);
    return NextResponse.json(
      { error: { message: 'Unable to verify assessment access.' } },
      { status: 503 },
    );
  }
}

export async function ownedArtifactAccess(userId: string, artifactId: string) {
  try {
    const artifact = await prisma.artifact.findFirst({
      where: ownedArtifactWhere(userId, artifactId),
      select: { id: true },
    });
    return artifact ? null : notFoundResponse('Artifact');
  } catch (error) {
    console.error('Unable to verify artifact ownership.', error);
    return NextResponse.json(
      { error: { message: 'Unable to verify artifact access.' } },
      { status: 503 },
    );
  }
}
