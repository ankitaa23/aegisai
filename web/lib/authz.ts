import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { dbStore } from '@/lib/store';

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

export function isMemorySystemOwned(userId: string, systemId: string) {
  return dbStore.systems.get(systemId)?.createdByUserId === userId;
}

export function isMemoryAssessmentOwned(userId: string, assessmentId: string) {
  const assessment = dbStore.assessments.get(assessmentId);
  return assessment
    ? isMemorySystemOwned(userId, assessment.systemId)
    : false;
}

export function isMemoryArtifactOwned(
  userId: string,
  artifactId: string,
  assessmentId?: string,
) {
  const artifact =
    dbStore.artifacts.get(artifactId) ??
    Array.from(dbStore.assessments.values())
      .flatMap((assessment) => assessment.artifacts ?? [])
      .find((item) => item.id === artifactId);

  return artifact &&
    (!assessmentId || artifact.assessmentId === assessmentId) &&
    isMemoryAssessmentOwned(userId, artifact.assessmentId);
}

export async function ownedSystemAccess(userId: string, systemId: string) {
  try {
    const system = await prisma.aiSystem.findFirst({
      where: ownedSystemWhere(userId, systemId),
      select: { id: true },
    });
    return system ? null : notFoundResponse('System');
  } catch (error) {
    console.warn('PostgreSQL unavailable; checking in-memory system ownership.', error);
    return isMemorySystemOwned(userId, systemId)
      ? null
      : notFoundResponse('System');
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
    console.warn('PostgreSQL unavailable; checking in-memory assessment ownership.', error);
    return isMemoryAssessmentOwned(userId, assessmentId)
      ? null
      : notFoundResponse('Assessment');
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
    console.warn('PostgreSQL unavailable; checking in-memory artifact ownership.', error);
    return isMemoryArtifactOwned(userId, artifactId)
      ? null
      : notFoundResponse('Artifact');
  }
}
