import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  findMembers: vi.fn(),
  findInvitations: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    workspaceMember: { findMany: mocks.findMembers },
    workspaceInvitation: { findMany: mocks.findInvitations, upsert: mocks.upsert },
  },
}));

import { GET, POST } from './route';
import { workspaceMemory } from '@/lib/workspace-memory';

describe('/api/settings/invitations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('AUTH_GITHUB_ALLOWED_USERS', 'aegis-owner');
    mocks.auth.mockResolvedValue({ user: { githubUsername: 'aegis-owner' } });
    mocks.findMembers.mockRejectedValue(new Error('Database unavailable'));
    mocks.findInvitations.mockRejectedValue(new Error('Database unavailable'));
    mocks.upsert.mockRejectedValue(new Error('Database unavailable'));
    workspaceMemory.invitations.clear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    workspaceMemory.invitations.clear();
  });

  it('creates a time-limited invitation and returns it in the team listing', async () => {
    const response = await POST(new NextRequest('http://localhost/api/settings/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ githubUsername: 'New-Reviewer' }),
    }));
    const result = await response.json();
    const listResponse = await GET();
    const listing = await listResponse.json();

    expect(response.status).toBe(201);
    expect(result.data.githubUsername).toBe('new-reviewer');
    expect(new Date(result.data.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect(listing.data.invitations).toHaveLength(1);
  });

  it('rejects malformed usernames and non-owner sessions', async () => {
    const invalid = await POST(new NextRequest('http://localhost/api/settings/invitations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ githubUsername: 'invalid username' }),
    }));
    expect(invalid.status).toBe(400);

    mocks.auth.mockResolvedValue({ user: { githubUsername: 'someone-else' } });
    const forbidden = await GET();
    expect(forbidden.status).toBe(403);
  });
});
