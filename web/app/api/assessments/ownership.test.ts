import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { DELETE as deleteNestedArtifact } from './[id]/artifacts/[artifactId]/route';
import { GET as getAssessment, PATCH as patchAssessment } from './[id]/route';
import { GET as getArtifact } from '../artifacts/[id]/route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  assessmentFindFirst: vi.fn(),
  assessmentFindUnique: vi.fn(),
  assessmentUpdate: vi.fn(),
  artifactFindFirst: vi.fn(),
  artifactFindMany: vi.fn(),
  artifactDeleteMany: vi.fn(),
  storageDelete: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    assessment: {
      findFirst: mocks.assessmentFindFirst,
      findUnique: mocks.assessmentFindUnique,
      update: mocks.assessmentUpdate,
    },
    artifact: {
      findFirst: mocks.artifactFindFirst,
      findMany: mocks.artifactFindMany,
      deleteMany: mocks.artifactDeleteMany,
    },
  },
}));
vi.mock('@/lib/storage', () => ({
  LocalStorageProvider: class {
    deleteFile = mocks.storageDelete;
  },
}));

const assessmentId = 'assessment-owned-by-user-a';
const artifactId = 'artifact-owned-by-another-assessment';

function routeParams() {
  return { params: Promise.resolve({ id: assessmentId }) };
}

describe('assessment and artifact ownership routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
  });

  it('rejects unauthenticated assessment access before querying private data', async () => {
    mocks.auth.mockResolvedValueOnce(null);

    const response = await getAssessment(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}`),
      routeParams(),
    );

    expect(response.status).toBe(401);
    expect(mocks.assessmentFindFirst).not.toHaveBeenCalled();
    expect(mocks.assessmentFindUnique).not.toHaveBeenCalled();
  });

  it('rejects another user assessment reads and updates before reading or mutating it', async () => {
    mocks.assessmentFindFirst.mockResolvedValue(null);

    const readResponse = await getAssessment(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}`),
      routeParams(),
    );
    const updateResponse = await patchAssessment(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed' }),
      }),
      routeParams(),
    );

    expect(readResponse.status).toBe(404);
    expect(updateResponse.status).toBe(404);
    expect(mocks.assessmentFindUnique).not.toHaveBeenCalled();
    expect(mocks.assessmentUpdate).not.toHaveBeenCalled();
  });

  it('rejects another user artifact read and scopes the ownership lookup to the session user', async () => {
    mocks.artifactFindFirst.mockResolvedValue(null);

    const response = await getArtifact(
      new NextRequest(`http://localhost/api/artifacts/${artifactId}`),
      { params: Promise.resolve({ id: artifactId }) },
    );

    expect(response.status).toBe(404);
    expect(mocks.artifactFindFirst).toHaveBeenCalledWith({
      where: {
        id: artifactId,
        assessment: {
          is: {
            aiSystem: { is: { createdByUserId: 'user-a' } },
          },
        },
      },
      select: { id: true },
    });
  });

  it('rejects a nested artifact ID belonging to a different assessment without deleting it', async () => {
    mocks.assessmentFindFirst.mockResolvedValue({ id: assessmentId });
    mocks.artifactFindFirst.mockResolvedValue(null);

    const response = await deleteNestedArtifact(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}/artifacts/${artifactId}`, {
        method: 'DELETE',
      }),
      {
        params: Promise.resolve({ id: assessmentId, artifactId }),
      },
    );

    expect(response.status).toBe(404);
    expect(mocks.artifactFindFirst).toHaveBeenCalledWith({
      where: {
        id: artifactId,
        assessmentId,
        assessment: {
          is: {
            aiSystem: { is: { createdByUserId: 'user-a' } },
          },
        },
      },
    });
    expect(mocks.artifactDeleteMany).not.toHaveBeenCalled();
    expect(mocks.storageDelete).not.toHaveBeenCalled();
  });
});
