import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { computeAssessmentScore } from '@/lib/scoring/engine';
import type { PersistedScoreSnapshot } from '@/lib/scoring/service';
import type { FindingDomain } from '@/lib/types/finding';
import FullAssessmentRunner from './FullAssessmentRunner';
import RiskScoreCard from './RiskScoreCard';

describe('FullAssessmentRunner', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('labels the M3 step as Explainability rather than Security', () => {
    render(
      <FullAssessmentRunner
        assessmentId="asmt-1"
        runDataRisk
        runSecurity
        runGovernance
        onComplete={() => {}}
      />,
    );

    const m3Step = screen.getByTestId('runner-step-m3');
    expect(m3Step.textContent).toContain('M3 Explainability');
    expect(m3Step.textContent).not.toContain('Security');
  });

  it('polls M2 queued -> running -> completed before running M3, M4, and scoring in order', async () => {
    const calls: string[] = [];
    let pollCount = 0;
    const onComplete = vi.fn();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push(`${method} ${url}`);

        if (method === 'POST' && url.endsWith('/run/data-risk')) {
          return new Response(
            JSON.stringify({ data: { jobId: 'job-1', status: 'queued' } }),
            { status: 202 },
          );
        }
        if (method === 'GET' && url.includes('/run/data-risk?jobId=job-1')) {
          pollCount += 1;
          const status = pollCount === 1 ? 'queued' : pollCount === 2 ? 'running' : 'completed';
          return new Response(
            JSON.stringify({ data: { job: { id: 'job-1', status, error: null }, findings: [] } }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ data: {} }), { status: 200 });
      }),
    );

    render(
      <FullAssessmentRunner
        assessmentId="asmt-1"
        runDataRisk
        runSecurity
        runGovernance
        onComplete={onComplete}
        pollIntervalMs={5}
        pollTimeoutMs={2000}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Run full assessment/i }));

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    expect(calls).toEqual([
      'POST /api/assessments/asmt-1/run/data-risk',
      'GET /api/assessments/asmt-1/run/data-risk?jobId=job-1',
      'GET /api/assessments/asmt-1/run/data-risk?jobId=job-1',
      'GET /api/assessments/asmt-1/run/data-risk?jobId=job-1',
      'POST /api/assessments/asmt-1/run/explainability',
      'POST /api/assessments/asmt-1/run/governance',
      'POST /api/assessments/asmt-1/score',
    ]);
    expect(calls.some((c) => c.includes('/run/security'))).toBe(false);
  });

  it('stops on M2 failure and does not invoke M3, M4, or score', async () => {
    const calls: string[] = [];
    const onComplete = vi.fn();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push(`${method} ${url}`);

        if (method === 'POST' && url.endsWith('/run/data-risk')) {
          return new Response(
            JSON.stringify({ data: { jobId: 'job-fail', status: 'queued' } }),
            { status: 202 },
          );
        }
        return new Response(
          JSON.stringify({
            data: {
              job: { id: 'job-fail', status: 'failed', error: 'ML service unreachable' },
              findings: [],
            },
          }),
          { status: 200 },
        );
      }),
    );

    render(
      <FullAssessmentRunner
        assessmentId="asmt-1"
        runDataRisk
        runSecurity
        runGovernance
        onComplete={onComplete}
        pollIntervalMs={5}
        pollTimeoutMs={2000}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Run full assessment/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('ML service unreachable');
    });

    expect(onComplete).not.toHaveBeenCalled();
    expect(calls.some((c) => c.includes('/run/explainability'))).toBe(false);
    expect(calls.some((c) => c.includes('/run/governance'))).toBe(false);
    expect(calls.some((c) => c.endsWith('/score'))).toBe(false);
  });

  it('stops on M2 polling timeout and does not invoke M3, M4, or score', async () => {
    const calls: string[] = [];
    const onComplete = vi.fn();

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        calls.push(`${method} ${url}`);

        if (method === 'POST' && url.endsWith('/run/data-risk')) {
          return new Response(
            JSON.stringify({ data: { jobId: 'job-slow', status: 'queued' } }),
            { status: 202 },
          );
        }
        return new Response(
          JSON.stringify({ data: { job: { id: 'job-slow', status: 'running', error: null }, findings: [] } }),
          { status: 200 },
        );
      }),
    );

    render(
      <FullAssessmentRunner
        assessmentId="asmt-1"
        runDataRisk
        runSecurity
        runGovernance
        onComplete={onComplete}
        pollIntervalMs={10}
        pollTimeoutMs={25}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Run full assessment/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('timed out');
    });

    expect(onComplete).not.toHaveBeenCalled();
    expect(calls.some((c) => c.includes('/run/governance'))).toBe(false);
    expect(calls.some((c) => c.endsWith('/score'))).toBe(false);
  });

  it('cleans up polling when unmounted while M2 job is still queued', async () => {
    let pollCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? 'GET';
        if (method === 'POST' && url.endsWith('/run/data-risk')) {
          return new Response(
            JSON.stringify({ data: { jobId: 'job-unmount', status: 'queued' } }),
            { status: 202 },
          );
        }
        pollCalls += 1;
        return new Response(
          JSON.stringify({ data: { job: { id: 'job-unmount', status: 'queued', error: null }, findings: [] } }),
          { status: 200 },
        );
      }),
    );

    const { unmount } = render(
      <FullAssessmentRunner
        assessmentId="asmt-1"
        runDataRisk
        runSecurity
        runGovernance
        onComplete={() => {}}
        pollIntervalMs={15}
        pollTimeoutMs={2000}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Run full assessment/i }));

    await waitFor(() => {
      expect(pollCalls).toBeGreaterThanOrEqual(1);
    });

    const countAtUnmount = pollCalls;
    unmount();

    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(pollCalls).toBe(countAtUnmount);
  });

  it('keeps security marked as Not assessed when no security scan was executed', () => {
    const computed = computeAssessmentScore({
      assessmentId: 'asmt-no-sec',
      findings: [],
      assessedDomains: new Set<FindingDomain>([
        'data_quality',
        'fairness',
        'explainability',
        'governance',
      ]),
    });
    const snapshot: PersistedScoreSnapshot = {
      id: 'snap-no-sec',
      assessmentId: 'asmt-no-sec',
      overall: computed.overall,
      band: computed.band,
      coverage: computed.coverage,
      coveragePercent: computed.coveragePercent,
      assessedDomains: computed.assessedDomains,
      notAssessedDomains: computed.notAssessedDomains,
      domains: computed.domains,
      topContributors: computed.topContributors,
      configVersion: computed.configVersion,
      createdAt: '2026-12-02T12:00:00.000Z',
    };

    render(<RiskScoreCard snapshot={snapshot} />);

    expect(screen.getByTestId('score-coverage').textContent).toBe('75% coverage');
    expect(screen.getByText('Security: Not assessed')).toBeDefined();
    expect(screen.getByText('Explainability: Assessed')).toBeDefined();
  });
});
