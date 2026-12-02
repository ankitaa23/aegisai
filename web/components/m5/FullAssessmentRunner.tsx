'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Play, XCircle } from 'lucide-react';
import type { DataRiskResult } from '@/lib/types/data-risk';

interface FullAssessmentRunnerProps {
  assessmentId?: string;
  runDataRisk: boolean;
  runSecurity: boolean;
  runGovernance: boolean;
  onComplete: () => void;
  pollIntervalMs?: number;
  pollTimeoutMs?: number;
}

type StepStatus = 'pending' | 'running' | 'completed' | 'skipped' | 'failed';

interface StepState {
  id: 'm2' | 'm3' | 'm4' | 'score';
  label: string;
  status: StepStatus;
  detail?: string;
}

const DEFAULT_POLL_INTERVAL_MS = 1000;
const DEFAULT_POLL_TIMEOUT_MS = 60_000;

export default function FullAssessmentRunner({
  assessmentId,
  runDataRisk,
  runSecurity,
  runGovernance,
  onComplete,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  pollTimeoutMs = DEFAULT_POLL_TIMEOUT_MS,
}: FullAssessmentRunnerProps) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<StepState[]>([
    { id: 'm2', label: 'M2 Data & Fairness', status: 'pending' },
    { id: 'm3', label: 'M3 Explainability', status: 'pending' },
    { id: 'm4', label: 'M4 Governance Mapping', status: 'pending' },
    { id: 'score', label: 'M5 Risk Score', status: 'pending' },
  ]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setStep = (id: StepState['id'], status: StepStatus, detail?: string) => {
    if (!mountedRef.current) return;
    setSteps((prev) =>
      prev.map((step) => (step.id === id ? { ...step, status, detail } : step)),
    );
  };

  const runStepPost = async <T = unknown>(
    url: string,
    body: Record<string, unknown>,
  ): Promise<T> => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const payload = (await response.json().catch(() => null)) as
      | { data?: T; error?: { message?: string } }
      | null;
    if (!response.ok) {
      throw new Error(payload?.error?.message ?? `Step failed (${response.status})`);
    }
    return payload?.data as T;
  };

  const waitForM2Completion = async (targetAssessmentId: string, jobId: string) => {
    const startedAt = Date.now();
    const statusUrl = `/api/assessments/${encodeURIComponent(targetAssessmentId)}/run/data-risk?jobId=${encodeURIComponent(jobId)}`;

    while (mountedRef.current) {
      const response = await fetch(statusUrl);
      const payload = (await response.json().catch(() => null)) as
        | { data?: DataRiskResult | null; error?: { message?: string } }
        | null;

      if (!response.ok) {
        throw new Error(
          payload?.error?.message ?? `Unable to check M2 job status (${response.status})`,
        );
      }

      const job = payload?.data?.job;
      if (!job) {
        throw new Error('M2 job status was not found.');
      }

      if (job.status === 'completed') {
        return;
      }

      if (job.status === 'failed') {
        throw new Error(job.error || 'M2 data & fairness analysis failed.');
      }

      setStep('m2', 'running', job.status === 'running' ? 'Running…' : 'Queued…');

      if (Date.now() - startedAt >= pollTimeoutMs) {
        throw new Error('M2 data & fairness analysis timed out.');
      }

      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  };

  const handleRunFullAssessment = async () => {
    if (!assessmentId || running) return;
    setRunning(true);
    setError(null);
    setSteps([
      { id: 'm2', label: 'M2 Data & Fairness', status: 'pending' },
      { id: 'm3', label: 'M3 Explainability', status: 'pending' },
      { id: 'm4', label: 'M4 Governance Mapping', status: 'pending' },
      { id: 'score', label: 'M5 Risk Score', status: 'pending' },
    ]);

    try {
      if (runDataRisk) {
        setStep('m2', 'running', 'Starting…');
        const m2Start = await runStepPost<{ jobId?: string; status?: string }>(
          `/api/assessments/${encodeURIComponent(assessmentId)}/run/data-risk`,
          {},
        );
        if (!m2Start?.jobId) {
          throw new Error('M2 job ID was not returned.');
        }
        await waitForM2Completion(assessmentId, m2Start.jobId);
        if (!mountedRef.current) return;
        setStep('m2', 'completed');
      } else {
        setStep('m2', 'skipped', 'Disabled in scope');
      }

      if (runSecurity) {
        setStep('m3', 'running');
        await runStepPost(
          `/api/assessments/${encodeURIComponent(assessmentId)}/run/explainability`,
          { operation: 'global' },
        );
        if (!mountedRef.current) return;
        setStep('m3', 'completed');
      } else {
        setStep('m3', 'skipped', 'Disabled in scope');
      }

      if (runGovernance) {
        setStep('m4', 'running');
        await runStepPost(
          `/api/assessments/${encodeURIComponent(assessmentId)}/run/governance`,
          { summarizeWithLlm: false },
        );
        if (!mountedRef.current) return;
        setStep('m4', 'completed');
      } else {
        setStep('m4', 'skipped', 'Disabled in scope');
      }

      setStep('score', 'running');
      await runStepPost(`/api/assessments/${encodeURIComponent(assessmentId)}/score`, {});
      if (!mountedRef.current) return;
      setStep('score', 'completed');
      onComplete();
    } catch (err: unknown) {
      if (!mountedRef.current) return;
      const message = err instanceof Error ? err.message : 'Full assessment run failed.';
      setError(message);
      setSteps((prev) =>
        prev.map((step) =>
          step.status === 'running' ? { ...step, status: 'failed', detail: message } : step,
        ),
      );
    } finally {
      if (mountedRef.current) {
        setRunning(false);
      }
    }
  };

  return (
    <div className="bg-white p-4 rounded-2xl border border-[#E8DFD5] shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {steps.map((step) => (
            <span
              key={step.id}
              data-testid={`runner-step-${step.id}`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium ${
                step.status === 'completed'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : step.status === 'running'
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : step.status === 'failed'
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-[#FAF6F0] border-[#E8DFD5] text-[#6B5A5F]'
              }`}
            >
              {step.status === 'completed' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : step.status === 'running' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : step.status === 'failed' ? (
                <XCircle className="w-3.5 h-3.5" />
              ) : null}
              <span>{step.label}</span>
              {step.detail && step.status === 'running' && (
                <span className="text-[10px] opacity-80">({step.detail})</span>
              )}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void handleRunFullAssessment()}
          disabled={!assessmentId || running}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#5C1A2B] hover:bg-[#4A101D] disabled:opacity-50 transition"
        >
          {running ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          {running ? 'Running assessment…' : 'Run full assessment'}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl p-2.5">
          {error}
        </p>
      )}
    </div>
  );
}
