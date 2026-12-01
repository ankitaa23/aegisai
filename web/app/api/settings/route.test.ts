import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: { workspaceSettings: { findUnique: mocks.findUnique, upsert: mocks.upsert } },
}));

import { GET, PUT } from './route';
import { defaultWorkspaceSettings, workspaceMemory } from '@/lib/workspace-memory';

describe('/api/settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    workspaceMemory.settings = { ...defaultWorkspaceSettings };
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));
    mocks.upsert.mockRejectedValue(new Error('Database unavailable'));
  });

  it('persists valid settings in the local fallback and reads them back', async () => {
    const settings = {
      ...defaultWorkspaceSettings,
      workspaceName: 'Test workspace',
      maxRiskScore: 42,
    };
    const putResponse = await PUT(new NextRequest('http://localhost/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settings),
    }));
    const getResponse = await GET();

    expect(putResponse.status).toBe(200);
    expect((await getResponse.json()).data).toMatchObject(settings);
  });

  it('rejects thresholds outside their accepted range', async () => {
    const response = await PUT(new NextRequest('http://localhost/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...defaultWorkspaceSettings, maxRiskScore: 101 }),
    }));

    expect(response.status).toBe(400);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
