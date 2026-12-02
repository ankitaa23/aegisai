import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  assessmentFindMany: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: { assessment: { findMany: mocks.assessmentFindMany } },
}));

describe('GET /api/reports', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
  });

  it('rejects unauthenticated report listing', async () => {
    mocks.auth.mockResolvedValueOnce(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.assessmentFindMany).not.toHaveBeenCalled();
  });

  it('lists only completed reports whose systems belong to the session user', async () => {
    mocks.assessmentFindMany.mockResolvedValue([
      {
        id: 'assessment-a',
        aiSystemId: 'system-a',
        aiSystem: { name: 'Owned system', domainContext: 'Hiring' },
        status: 'completed',
        scores: [{ overall: 43 }],
        findings: [{ id: 'finding-a' }],
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.assessmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          aiSystem: { is: { createdByUserId: 'user-a' } },
          status: 'completed',
        },
      }),
    );
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe('assessment-a');
  });
});
