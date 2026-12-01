import { describe, expect, it, vi } from 'vitest';
import {
  getAuthenticatedUser,
  notFoundResponse,
  ownedArtifactAccess,
  ownedArtifactWhere,
  ownedAssessmentAccess,
  ownedAssessmentWhere,
  ownedSystemAccess,
  ownedSystemWhere,
  unauthorizedResponse,
} from './authz';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  systemFindFirst: vi.fn(),
  assessmentFindFirst: vi.fn(),
  artifactFindFirst: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    aiSystem: { findFirst: mocks.systemFindFirst },
    assessment: { findFirst: mocks.assessmentFindFirst },
    artifact: { findFirst: mocks.artifactFindFirst },
  },
}));

describe('ownership predicates', () => {
  it('scopes systems to the authenticated user and optional system ID', () => {
    expect(ownedSystemWhere('user-a', 'system-a')).toEqual({
      createdByUserId: 'user-a',
      id: 'system-a',
    });
    expect(ownedSystemWhere('user-a')).toEqual({ createdByUserId: 'user-a' });
  });

  it('scopes assessments through their owning system', () => {
    expect(ownedAssessmentWhere('user-a', 'assessment-a')).toEqual({
      id: 'assessment-a',
      aiSystem: { is: { createdByUserId: 'user-a' } },
    });
  });

  it('scopes artifacts through their assessment and owning system', () => {
    expect(ownedArtifactWhere('user-a', 'artifact-a', 'assessment-a')).toEqual({
      id: 'artifact-a',
      assessmentId: 'assessment-a',
      assessment: {
        is: {
          aiSystem: { is: { createdByUserId: 'user-a' } },
        },
      },
    });
  });
});

describe('authorization responses', () => {
  it('derives identity from the authenticated session only', async () => {
    mocks.auth.mockResolvedValueOnce({ user: { id: 'user-a' } });
    await expect(getAuthenticatedUser()).resolves.toEqual({ id: 'user-a' });

    mocks.auth.mockResolvedValueOnce({ user: { email: 'user@example.com' } });
    await expect(getAuthenticatedUser()).resolves.toBeNull();
  });

  it('returns 401 for a missing session', async () => {
    const response = unauthorizedResponse();
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: { message: 'Authentication required' },
    });
  });

  it('uses 404 to avoid disclosing inaccessible resource identifiers', async () => {
    const response = notFoundResponse('System');
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: { message: 'System not found' },
    });
  });

  it('rejects systems and assessments not owned by the session user, including legacy unowned systems', async () => {
    mocks.systemFindFirst.mockResolvedValueOnce(null);
    mocks.assessmentFindFirst.mockResolvedValueOnce(null);

    const systemResponse = await ownedSystemAccess('user-a', 'legacy-system');
    const assessmentResponse = await ownedAssessmentAccess('user-a', 'other-assessment');

    expect(systemResponse?.status).toBe(404);
    expect(assessmentResponse?.status).toBe(404);
    expect(mocks.systemFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { createdByUserId: 'user-a', id: 'legacy-system' } }),
    );
    expect(mocks.assessmentFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'other-assessment',
          aiSystem: { is: { createdByUserId: 'user-a' } },
        },
      }),
    );
  });

  it('rejects artifacts that are not reachable through an owned assessment', async () => {
    mocks.artifactFindFirst.mockResolvedValueOnce(null);
    const response = await ownedArtifactAccess('user-a', 'other-artifact');

    expect(response?.status).toBe(404);
    expect(mocks.artifactFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'other-artifact',
          assessment: {
            is: { aiSystem: { is: { createdByUserId: 'user-a' } } },
          },
        },
      }),
    );
  });
});
