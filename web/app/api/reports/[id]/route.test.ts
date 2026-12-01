/** @vitest-environment node */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  prisma: { assessment: { findUnique: mocks.findUnique } },
}));

import { GET } from './route';
import { dbStore } from '@/lib/store';

const assessmentId = 'test-completed-report';

describe('GET /api/reports/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockRejectedValue(new Error('Database unavailable'));
    const existing = dbStore.assessments.get('asmt-hr-01');
    if (!existing) throw new Error('Demo assessment fixture is unavailable.');
    dbStore.assessments.set(assessmentId, {
      ...existing,
      id: assessmentId,
      status: 'completed',
      updatedAt: new Date().toISOString(),
    });
  });

  afterEach(() => {
    dbStore.assessments.delete(assessmentId);
  });

  it('returns a valid PDF attachment for a completed assessment', async () => {
    const response = await GET(
      new NextRequest(`http://localhost/api/reports/${assessmentId}?format=pdf`),
      { params: Promise.resolve({ id: assessmentId }) },
    );
    const bytes = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('does not export an assessment that has not completed', async () => {
    const assessment = dbStore.assessments.get(assessmentId);
    if (!assessment) throw new Error('Assessment fixture is unavailable.');
    dbStore.assessments.set(assessmentId, { ...assessment, status: 'draft' });

    const response = await GET(
      new NextRequest(`http://localhost/api/reports/${assessmentId}?format=json`),
      { params: Promise.resolve({ id: assessmentId }) },
    );

    expect(response.status).toBe(409);
  });
});
