'use client';

import React, { useCallback, useEffect, useMemo, useState, use } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Download } from 'lucide-react';
import type { Finding } from '@/lib/types/finding';
import type { AiSystem } from '@/lib/types/system';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import DataRiskPanel from '@/components/m2/DataRiskPanel';
import SecurityExplainabilityPanel from '@/components/m3/SecurityExplainabilityPanel';

type ModuleTab = 'overview' | 'data-risk' | 'security-explainability';

function statusLabel(status?: string) {
  switch (status) {
    case 'completed': return 'Assessment complete';
    case 'running': return 'Analysis running';
    case 'intake_complete': return 'Ready to run';
    case 'draft': return 'Draft';
    default: return 'No assessment';
  }
}

function SystemDetailContent({ id }: { id: string }) {
  const [system, setSystem] = useState<AiSystem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ModuleTab>('overview');
  const [findingFilter, setFindingFilter] = useState<'all' | Finding['severity']>('all');

  const requestSystem = useCallback(async () => {
      const response = await fetch(`/api/systems/${id}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || result.error || 'Unable to load system details.');
      return result.data as AiSystem;
  }, [id]);

  const loadSystem = useCallback(async () => {
    setLoading(true);
    try {
      setSystem(await requestSystem());
      setError(null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to load system details.');
    } finally {
      setLoading(false);
    }
  }, [requestSystem]);

  useEffect(() => {
    let active = true;
    requestSystem()
      .then((data) => {
        if (active) {
          setSystem(data);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load system details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestSystem]);

  const assessment = useMemo(
    () => [...(system?.assessments ?? [])].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0],
    [system],
  );
  const findings = assessment?.findings ?? [];
  const visibleFindings = findings.filter(
    (finding) => findingFilter === 'all' || finding.severity === findingFilter,
  );
  const latestScore = [...(assessment?.scores ?? [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )[0];

  if (loading) return <LoadingSpinner label="Loading system and saved assessment results…" />;

  if (error || !system) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 py-16 text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-rose-600" />
        <h2 className="font-serif text-xl font-bold text-[#2A0913]">{error || 'System not found'}</h2>
        <div className="flex justify-center gap-3">
          <Link href="/systems" className="rounded-xl border border-[#E8DFD5] bg-white px-4 py-2 text-sm font-semibold">Back to systems</Link>
          <button type="button" onClick={() => void loadSystem()} className="rounded-xl bg-[#4A101D] px-4 py-2 text-sm font-semibold text-white">Retry</button>
        </div>
      </div>
    );
  }

  const tabs: { id: ModuleTab; title: string }[] = [
    { id: 'overview', title: 'Overview' },
    { id: 'data-risk', title: 'Data & Model Risk' },
    { id: 'security-explainability', title: 'Security & Explainability' },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-7 pb-16">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <Link href="/systems" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-[#6B5A5F] hover:text-[#4A101D]">
            <ArrowLeft className="h-4 w-4" /> All systems
          </Link>
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#2A0913] md:text-4xl">{system.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-[#EFE8E0] px-2.5 py-1 font-semibold text-[#4A101D]">{statusLabel(assessment?.status)}</span>
            <span className="text-[#6B5A5F]">{system.domainContext} · {system.modelType.replaceAll('_', ' ')}</span>
          </div>
        </div>
        <div className="flex gap-2">
          <Link href="/systems/new" className="rounded-xl border border-[#D5C7B8] bg-white px-4 py-2 text-sm font-semibold text-[#2A0913] hover:bg-[#FDFBF7]">Register another</Link>
          {assessment?.status === 'completed' && (
            <a href={`/api/reports/${assessment.id}?format=pdf`} className="inline-flex items-center gap-2 rounded-xl bg-[#4A101D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5F1525]">
              <Download className="h-4 w-4" /> Download PDF
            </a>
          )}
        </div>
      </header>

      <div role="tablist" aria-label="Assessment modules" className="flex gap-2 border-b border-[#E8DFD5]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === tab.id ? 'border-[#5C1A2B] text-[#5C1A2B]' : 'border-transparent text-stone-500 hover:text-stone-800'
            }`}
          >
            {tab.title}
          </button>
        ))}
      </div>

      {activeTab === 'data-risk' ? (
        assessment ? <DataRiskPanel assessmentId={assessment.id} /> : <NoAssessment />
      ) : activeTab === 'security-explainability' ? (
        assessment ? <SecurityExplainabilityPanel assessmentId={assessment.id} /> : <NoAssessment />
      ) : (
        <section className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Risk score', latestScore ? `${latestScore.overall}/100` : 'Not scored'],
              ['Findings', findings.length],
              ['Open findings', findings.filter((finding) => finding.status === 'open' || finding.status === 'in_progress').length],
              ['Artifacts', assessment?.artifacts?.length ?? 0],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-[#E8DFD5] bg-white p-5 shadow-xs">
                <p className="text-xs font-medium text-[#6B5A5F]">{label}</p>
                <p className="mt-3 font-serif text-3xl font-bold text-[#2A0913]">{value}</p>
              </div>
            ))}
          </div>

          {!assessment && (
            <div className="rounded-2xl border border-dashed border-[#D5C7B8] bg-white p-8 text-center">
              <h2 className="font-serif text-xl font-bold text-[#2A0913]">No assessment has been created for this system.</h2>
              <p className="mt-2 text-sm text-[#6B5A5F]">Create an assessment through the intake workflow before running analysis.</p>
              <Link href="/systems/new" className="mt-4 inline-flex rounded-xl bg-[#4A101D] px-4 py-2 text-sm font-semibold text-white">Start intake</Link>
            </div>
          )}

          {assessment && (
            <>
              <div className="rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
                <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Assessment summary</h2>
                <p className="mt-1 text-xs text-[#6B5A5F]">
                  Created {new Date(assessment.createdAt).toLocaleString()} · Status: {statusLabel(assessment.status)}
                </p>
                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {(assessment.artifacts ?? []).map((artifact) => (
                    <div key={artifact.id} className="rounded-xl bg-[#FAF6F0] p-3 text-xs">
                      <p className="font-semibold capitalize text-[#2A0913]">{artifact.kind.replaceAll('_', ' ')}</p>
                      <p className="mt-1 truncate text-[#6B5A5F]" title={artifact.filename}>{artifact.filename}</p>
                    </div>
                  ))}
                  {!assessment.artifacts?.length && <p className="text-xs text-[#6B5A5F]">No uploaded artifacts.</p>}
                </div>
                {latestScore && Object.keys(latestScore.domains).length > 0 && (
                  <dl className="mt-5 grid gap-3 border-t border-[#F0E8DF] pt-4 sm:grid-cols-2 lg:grid-cols-4">
                    {Object.entries(latestScore.domains).map(([domain, score]) => (
                      <div key={domain}>
                        <dt className="text-xs capitalize text-[#6B5A5F]">{domain.replaceAll('_', ' ')}</dt>
                        <dd className="mt-1 font-mono font-bold text-[#2A0913]">{score}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              <div className="space-y-4 rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Findings</h2>
                    <p className="mt-1 text-xs text-[#6B5A5F]">Persisted findings for this assessment.</p>
                  </div>
                  <label className="text-xs font-semibold text-[#6B5A5F]">
                    Severity
                    <select value={findingFilter} onChange={(event) => setFindingFilter(event.target.value as typeof findingFilter)} className="ml-2 rounded-lg border border-[#D5C7B8] bg-white px-3 py-2 text-xs">
                      <option value="all">All severities</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </label>
                </div>
                {visibleFindings.length ? (
                  <div className="overflow-x-auto rounded-xl border border-[#E8DFD5]">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead className="bg-[#4A101D] text-white">
                        <tr><th className="px-3 py-3">Severity</th><th className="px-3 py-3">Check</th><th className="px-3 py-3">Finding</th><th className="px-3 py-3">Recommendation</th></tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E8DF]">
                        {visibleFindings.map((finding) => (
                          <tr key={finding.id} className="align-top">
                            <td className="px-3 py-3 capitalize">{finding.severity}</td>
                            <td className="px-3 py-3 font-mono">{finding.checkId}</td>
                            <td className="px-3 py-3"><p className="font-semibold text-[#2A0913]">{finding.title}</p><p className="mt-1 text-[#6B5A5F]">{finding.description}</p></td>
                            <td className="px-3 py-3 text-[#6B5A5F]">{finding.recommendation}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="rounded-xl bg-[#FAF6F0] p-6 text-center text-sm text-[#6B5A5F]">No findings have been recorded for this assessment yet.</p>}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function NoAssessment() {
  return (
    <div className="rounded-2xl border border-dashed border-[#D5C7B8] bg-white p-8 text-center text-sm text-[#6B5A5F]">
      Create an assessment first to run this analysis.
    </div>
  );
}

export default function SystemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <React.Suspense fallback={<LoadingSpinner label="Loading system details…" />}>
      <SystemDetailRoute params={params} />
    </React.Suspense>
  );
}

function SystemDetailRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SystemDetailContent id={id} />;
}
