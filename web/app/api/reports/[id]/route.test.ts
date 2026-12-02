import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { dbStore } from '@/lib/store';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  assessmentFindFirst: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/prisma', () => ({
  prisma: { assessment: { findFirst: mocks.assessmentFindFirst } },
}));

import { GET } from './route';

const reportId = 'assessment-owned-by-user-a';
const memorySystemId = 'report-memory-system-a';

function request(format = 'json') {
  return new NextRequest(`http://localhost/api/reports/${reportId}?format=${format}`);
}

function params() {
  return { params: Promise.resolve({ id: reportId }) };
}

describe('GET /api/reports/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({ user: { id: 'user-a' } });
    mocks.assessmentFindFirst.mockResolvedValue(null);
  });

  afterEach(() => {
    dbStore.assessments.delete(reportId);
    dbStore.systems.delete(memorySystemId);
  });

  it('rejects unauthenticated report exports', async () => {
    mocks.auth.mockResolvedValueOnce(null);

    const response = await GET(request(), params());

    expect(response.status).toBe(401);
    expect(mocks.assessmentFindFirst).not.toHaveBeenCalled();
  });

  it('rejects another user report by assessment ID substitution', async () => {
    const response = await GET(request(), params());

    expect(response.status).toBe(404);
    expect(mocks.assessmentFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: reportId,
          aiSystem: { is: { createdByUserId: 'user-a' } },
        },
      }),
    );
  });

  it('does not expose a foreign report from the in-memory fallback', async () => {
    const template = Array.from(dbStore.systems.values())[0];
    if (!template) throw new Error('Expected base system fixture');
    dbStore.systems.set(memorySystemId, {
      ...template,
      id: memorySystemId,
      createdByUserId: 'user-b',
    });
    const assessmentTemplate = Array.from(dbStore.assessments.values())[0];
    if (!assessmentTemplate) throw new Error('Expected base assessment fixture');
    dbStore.assessments.set(reportId, {
      ...assessmentTemplate,
      id: reportId,
      systemId: memorySystemId,
      status: 'completed',
    });
    mocks.assessmentFindFirst.mockRejectedValueOnce(new Error('database unavailable'));

    const response = await GET(request(), params());

    expect(response.status).toBe(404);
  });

  it('returns valid JSON for an owned completed report', async () => {
    mocks.assessmentFindFirst.mockResolvedValue({
      id: reportId,
      status: 'completed',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      aiSystem: {
        name: 'Owned system',
        domainContext: 'Hiring',
        modelType: 'tabular_classifier',
        riskTier: 'high',
      },
      findings: [],
      scores: [{ overall: 27, domains: {}, createdAt: new Date() }],
    });

    const response = await GET(request(), params());
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('content-disposition')).toContain('.json');
    expect(json.id).toBe(reportId);
    expect(json.aiSystem.name).toBe('Owned system');
  });

  it('returns a PDF attachment with a valid PDF signature', async () => {
    mocks.assessmentFindFirst.mockResolvedValue({
      id: reportId,
      status: 'completed',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      aiSystem: {
        name: 'Owned system',
        domainContext: 'Hiring',
        modelType: 'tabular_classifier',
        riskTier: 'high',
      },
      findings: [],
      scores: [],
    });

    const response = await GET(request('pdf'), params());
    const bytes = Buffer.from(await response.arrayBuffer());

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/pdf');
    expect(response.headers.get('content-disposition')).toContain('.pdf');
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(bytes.toString('ascii')).toContain('%%EOF');
  });

  it('does not export an owned report until its assessment is complete', async () => {
    mocks.assessmentFindFirst.mockResolvedValue({
      id: reportId,
      status: 'draft',
      createdAt: new Date(),
      updatedAt: new Date(),
      aiSystem: { name: 'Owned system', domainContext: 'Hiring', modelType: 'other', riskTier: null },
      findings: [],
      scores: [],
    });

    const response = await GET(request(), params());

    expect(response.status).toBe(409);
  });
});
