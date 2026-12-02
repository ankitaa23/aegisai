import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';
import { PATCH } from './[controlAssessmentId]/route';
import { POST as addEvidence } from './[controlAssessmentId]/evidence/route';

const mocks = vi.hoisted(() => ({
  controlAssessmentFindMany: vi.fn(),
  controlAssessmentFindFirst: vi.fn(),
  controlAssessmentUpdate: vi.fn(),
  evidenceNoteCreate: vi.fn(),
}));

vi.mock('@/lib/demoWorkspace', () => ({
  getDemoUser: async () => ({ id: 'user-a' }),
  demoAssessmentAccess: async () => null,
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    controlAssessment: {
      findMany: mocks.controlAssessmentFindMany,
      findFirst: mocks.controlAssessmentFindFirst,
      update: mocks.controlAssessmentUpdate,
    },
    controlEvidenceNote: { create: mocks.evidenceNoteCreate },
  },
}));

const assessmentId = 'assessment-1';
const controlAssessmentId = 'control-assessment-1';

describe('governance control assessment endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.controlAssessmentFindMany.mockResolvedValue([{ id: controlAssessmentId }]);
    mocks.controlAssessmentFindFirst.mockResolvedValue({ id: controlAssessmentId });
    mocks.controlAssessmentUpdate.mockResolvedValue({ id: controlAssessmentId, status: 'compliant' });
    mocks.evidenceNoteCreate.mockResolvedValue({ id: 'evidence-1', note: 'Reviewed.' });
  });

  it('lists control assessments with their controls and evidence notes', async () => {
    const response = await GET(
      new NextRequest(`http://localhost/api/assessments/${assessmentId}/control-assessments`),
      { params: Promise.resolve({ id: assessmentId }) },
    );
    expect(response.status).toBe(200);
    expect(mocks.controlAssessmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { assessmentId },
        include: expect.objectContaining({ control: true, evidenceNotes: expect.any(Object) }),
      }),
    );
  });

  it('persists user overrides for control status and remediation priority', async () => {
    const response = await PATCH(
      new NextRequest(
        `http://localhost/api/assessments/${assessmentId}/control-assessments/${controlAssessmentId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'compliant', remediationPriority: 'P3' }),
        },
      ),
      { params: Promise.resolve({ id: assessmentId, controlAssessmentId }) },
    );
    expect(response.status).toBe(200);
    expect(mocks.controlAssessmentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: controlAssessmentId },
        data: {
          status: 'compliant',
          statusOverridden: true,
          remediationPriority: 'P3',
          priorityOverridden: true,
        },
      }),
    );
  });

  it('adds a non-empty evidence note to a control assessment', async () => {
    const response = await addEvidence(
      new NextRequest(
        `http://localhost/api/assessments/${assessmentId}/control-assessments/${controlAssessmentId}/evidence`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: 'Reviewed supporting policy.' }),
        },
      ),
      { params: Promise.resolve({ id: assessmentId, controlAssessmentId }) },
    );
    expect(response.status).toBe(201);
    expect(mocks.evidenceNoteCreate).toHaveBeenCalledWith({
      data: {
        controlAssessmentId,
        note: 'Reviewed supporting policy.',
        author: 'user-a',
      },
    });
  });

  it('rejects updates for a control assessment outside the requested assessment', async () => {
    mocks.controlAssessmentFindFirst.mockResolvedValueOnce(null);
    const response = await PATCH(
      new NextRequest(
        `http://localhost/api/assessments/${assessmentId}/control-assessments/${controlAssessmentId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'compliant' }),
        },
      ),
      { params: Promise.resolve({ id: assessmentId, controlAssessmentId }) },
    );
    expect(response.status).toBe(404);
    expect(mocks.controlAssessmentUpdate).not.toHaveBeenCalled();
  });
});
