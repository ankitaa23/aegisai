import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    aiSystem: {
      findMany: mocks.findMany,
      findFirst: mocks.findFirst,
      create: mocks.create,
    },
  },
}));

import { GET, POST } from './route';
import { GET as getSystem } from './[id]/route';

describe('systems API authentication and ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated system listing', async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await GET(
      new NextRequest('http://localhost/api/systems'),
    );

    expect(response.status).toBe(401);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it('filters system listing by the authenticated user', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.findMany.mockResolvedValue([]);

    const response = await GET(
      new NextRequest('http://localhost/api/systems'),
    );

    expect(response.status).toBe(200);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { createdByUserId: 'user-a' } }),
    );
  });

  it('does not disclose a system owned by another user', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.findFirst.mockResolvedValue(null);

    const response = await getSystem(
      new NextRequest('http://localhost/api/systems/system-b'),
      { params: Promise.resolve({ id: 'system-b' }) },
    );

    expect(response.status).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { createdByUserId: 'user-a', id: 'system-b' },
      }),
    );
  });

  it('rejects client-supplied ownership instead of trusting it', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
    const response = await POST(
      new NextRequest('http://localhost/api/systems', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Valid system name',
          purpose: 'A sufficiently long purpose statement',
          intendedUse: 'A sufficiently long intended use statement',
          modelType: 'llm_app',
          domainContext: 'finance',
          owner: 'Example owner',
          createdByUserId: 'user-b',
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('derives new system ownership from the session', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.create.mockResolvedValue({
      id: 'system-a',
      createdByUserId: 'user-a',
      llmConfig: null,
    });

    const response = await POST(
      new NextRequest('http://localhost/api/systems', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Valid system name',
          purpose: 'A sufficiently long purpose statement',
          intendedUse: 'A sufficiently long intended use statement',
          modelType: 'llm_app',
          domainContext: 'finance',
          owner: 'Example owner',
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ createdByUserId: 'user-a' }),
      }),
    );
    const body = await response.json();
    expect(body.data).not.toHaveProperty('createdByUserId');
  });
});
