/** @vitest-environment node */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  uploadFile: vi.fn(),
  deleteFile: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  prisma: { aiSystem: { create: mocks.create } },
}));

vi.mock('@/lib/storage', () => ({
  LocalStorageProvider: class {
    uploadFile = mocks.uploadFile;
    deleteFile = mocks.deleteFile;
  },
}));

import { POST } from './route';
import { dbStore } from '@/lib/store';

const basePayload = {
  name: 'Test hiring system',
  purpose: 'Assess candidate suitability for a role.',
  intendedUse: 'Support recruiters with candidate screening.',
  modelType: 'tabular_classifier',
  domainContext: 'hiring',
  sensitiveAttributes: ['gender'],
  riskTier: 'high',
  owner: 'People team',
  assessmentScope: { runDataRisk: true, runSecurity: false, runGovernance: false },
};

describe('POST /api/systems', () => {
  let existingSystemIds: Set<string>;

  beforeEach(() => {
    vi.clearAllMocks();
    existingSystemIds = new Set(dbStore.systems.keys());
    mocks.create.mockRejectedValue(new Error('Database unavailable'));
    mocks.uploadFile.mockImplementation(async (_buffer: Buffer, filename: string) => `memory://${filename}`);
  });

  afterEach(() => {
    const createdIds = [...dbStore.systems.keys()].filter((id) => !existingSystemIds.has(id));
    for (const id of createdIds) {
      const system = dbStore.systems.get(id);
      for (const assessment of system?.assessments ?? []) {
        dbStore.assessments.delete(assessment.id);
        for (const artifact of assessment.artifacts ?? []) dbStore.artifacts.delete(artifact.id);
      }
      dbStore.systems.delete(id);
    }
  });

  it('rejects tabular registration without a dataset before creating a system', async () => {
    const request = new NextRequest('http://localhost/api/systems', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...basePayload, artifacts: [] }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('dataset CSV is required');
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it('stores uploaded file bytes with the created assessment in the demo store', async () => {
    const csv = 'name,gender\nA,woman';
    const formData = new FormData();
    formData.set('payload', JSON.stringify({
      ...basePayload,
      artifacts: [{ kind: 'dataset', filename: 'candidates.csv', mime: 'text/csv', size: csv.length }],
    }));
    formData.append('artifactFiles', new File([csv], 'candidates.csv', { type: 'text/csv' }));

    const response = await POST(new NextRequest('http://localhost/api/systems', {
      method: 'POST',
      body: formData,
    }));
    const result = await response.json();

    expect(response.status, JSON.stringify(result)).toBe(201);
    expect(mocks.uploadFile).toHaveBeenCalledWith(
      expect.any(Buffer),
      'candidates.csv',
    );
    expect(result.data.assessments).toHaveLength(1);
    expect(result.data.assessments[0].artifacts[0]).toMatchObject({
      filename: 'candidates.csv',
      storageKey: 'memory://candidates.csv',
    });
  });
});
