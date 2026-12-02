import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  assessmentFindFirst: vi.fn(),
  artifactCreate: vi.fn(),
  uploadFile: vi.fn(),
  deleteFile: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    assessment: { findFirst: mocks.assessmentFindFirst },
    artifact: { create: mocks.artifactCreate },
  },
}));
vi.mock('@/lib/storage', () => ({
  LocalStorageProvider: class {
    uploadFile = mocks.uploadFile;
    deleteFile = mocks.deleteFile;
  },
}));

import { POST } from './route';

const assessmentId = 'assessment-a';

describe('assessment artifact upload', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.assessmentFindFirst.mockResolvedValue({ id: assessmentId });
    mocks.uploadFile.mockResolvedValue('stored-file-key');
  });

  it('rejects unauthenticated uploads before checking ownership or writing files', async () => {
    mocks.auth.mockResolvedValueOnce(null);

    const response = await POST(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ filename: 'report.pdf', size: 12 }),
      }),
      { params: Promise.resolve({ id: assessmentId }) },
    );

    expect(response.status).toBe(401);
    expect(mocks.assessmentFindFirst).not.toHaveBeenCalled();
    expect(mocks.uploadFile).not.toHaveBeenCalled();
  });

  it('rejects cross-user assessment uploads before writing bytes or creating records', async () => {
    mocks.assessmentFindFirst.mockResolvedValue(null);

    const response = await POST(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ filename: 'report.pdf', size: 12 }),
      }),
      { params: Promise.resolve({ id: assessmentId }) },
    );

    expect(response.status).toBe(404);
    expect(mocks.uploadFile).not.toHaveBeenCalled();
    expect(mocks.artifactCreate).not.toHaveBeenCalled();
  });

  it('rejects metadata-only uploads instead of creating fake storage keys', async () => {
    const response = await POST(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}/artifacts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ filename: 'report.pdf', size: 12 }),
      }),
      { params: Promise.resolve({ id: assessmentId }) },
    );

    expect(response.status).toBe(415);
    expect(mocks.uploadFile).not.toHaveBeenCalled();
    expect(mocks.artifactCreate).not.toHaveBeenCalled();
  });
});
