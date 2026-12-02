import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/store';
import { prisma } from '@/lib/prisma';
import { LocalStorageProvider } from '@/lib/storage';
import {
  getAuthenticatedUser,
  isMemoryArtifactOwned,
  isMemoryAssessmentOwned,
  ownedArtifactWhere,
  ownedAssessmentAccess,
  unauthorizedResponse,
} from '@/lib/authz';

const storage = new LocalStorageProvider();

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; artifactId: string }> }
) {
  const user = await getAuthenticatedUser();
  if (!user) return unauthorizedResponse();

  try {
    const { id: assessmentId, artifactId } = await params;
    const accessError = await ownedAssessmentAccess(user.id, assessmentId);
    if (accessError) return accessError;

    const databaseArtifact = await prisma.artifact.findFirst({
      where: ownedArtifactWhere(user.id, artifactId, assessmentId),
    });
    if (databaseArtifact) {
      await storage.deleteFile(databaseArtifact.storageKey);
      const deleted = await prisma.artifact.deleteMany({
        where: ownedArtifactWhere(user.id, artifactId, assessmentId),
      });
      if (deleted.count === 0) {
        return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
      }
      return NextResponse.json({ data: { success: true, message: 'Artifact deleted' } });
    }

    const assessment = dbStore.assessments.get(assessmentId);
    if (!assessment || !isMemoryAssessmentOwned(user.id, assessmentId)) {
      return NextResponse.json({ error: 'Assessment not found' }, { status: 404 });
    }

    const artifact = dbStore.artifacts.get(artifactId);
    if (!artifact || artifact.assessmentId !== assessmentId || !isMemoryArtifactOwned(user.id, artifactId, assessmentId)) {
      return NextResponse.json({ error: 'Artifact not found' }, { status: 404 });
    }

    // Attempt to delete physical file if on disk
    if (artifact.storageKey && !artifact.storageKey.startsWith('mock/')) {
      try {
        await storage.deleteFile(artifact.storageKey);
      } catch (err) {
        console.warn('Could not delete physical file:', err);
      }
    }

    dbStore.artifacts.delete(artifactId);
    assessment.artifacts = (assessment.artifacts || []).filter((a) => a.id !== artifactId);
    assessment.updatedAt = new Date().toISOString();
    dbStore.assessments.set(assessmentId, assessment);

    return NextResponse.json({ data: { success: true, message: 'Artifact deleted' } });
  } catch (error) {
    console.error('Error deleting artifact:', error);
    return NextResponse.json({ error: 'Failed to delete artifact' }, { status: 500 });
  }
}
