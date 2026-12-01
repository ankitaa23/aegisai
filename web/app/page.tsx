'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowUpRight, Plus, Search } from 'lucide-react';
import type { AiSystem } from '@/lib/types/system';

function getAssessmentStatus(status?: string) {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'running':
      return 'Running';
    case 'intake_complete':
      return 'Ready to run';
    case 'draft':
      return 'Draft';
    default:
      return 'No assessment';
  }
}

export default function DashboardPage() {
  const [systems, setSystems] = useState<AiSystem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/systems')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message || result.error || 'Unable to load systems.');
        return result.data as AiSystem[];
      })
      .then((data) => {
        if (active) setSystems(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load systems.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const visibleSystems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return systems.filter((system) =>
      !query ||
      system.name.toLowerCase().includes(query) ||
      system.domainContext.toLowerCase().includes(query),
    );
  }, [searchQuery, systems]);

  const assessments = systems.flatMap((system) => system.assessments ?? []);
  const completedAssessments = assessments.filter((assessment) => assessment.status === 'completed');
  const scores = assessments.flatMap((assessment) => assessment.scores ?? []);
  const averageScore = scores.length
    ? Math.round(scores.reduce((total, score) => total + score.overall, 0) / scores.length)
    : null;
  const openFindings = assessments.flatMap((assessment) =>
    (assessment.findings ?? []).filter(
      (finding) => finding.status === 'open' || finding.status === 'in_progress',
    ),
  );
  const highFindings = openFindings.filter(
    (finding) => finding.severity === 'high' || finding.severity === 'critical',
  );
  const riskLevels = ['high', 'limited', 'minimal', 'unacceptable'] as const;
  const riskCounts = Object.fromEntries(
    riskLevels.map((tier) => [tier, systems.filter((system) => system.riskTier === tier).length]),
  );
  const latestFindings = systems
    .flatMap((system) =>
      (system.assessments ?? []).flatMap((assessment) =>
        (assessment.findings ?? []).map((finding) => ({ ...finding, systemName: system.name })),
      ),
    )
    .filter((finding) => finding.status === 'open' || finding.status === 'in_progress')
    .slice(0, 5);

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 pb-12">
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="font-serif text-4xl font-bold tracking-tight text-[#2A0913]">Dashboard</h1>
          <p className="mt-1 text-sm text-[#6B5A5F]">
            {systems.length} registered {systems.length === 1 ? 'system' : 'systems'} · {completedAssessments.length} completed assessments
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative w-72">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7B80]" />
            <input
              type="search"
              placeholder="Search systems"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="w-full rounded-xl border border-[#E8DFD5] bg-white py-2 pl-10 pr-4 text-sm focus:border-[#4A101D] focus:outline-none focus:ring-2 focus:ring-[#4A101D]/20"
            />
          </div>
          <Link href="/systems/new" className="inline-flex items-center gap-2 rounded-xl bg-[#4A101D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5F1525]">
            <Plus className="h-4 w-4" /> New system
          </Link>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertTriangle className="h-5 w-5 shrink-0" /> {error}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Workspace metrics">
        {[
          { label: 'Registered systems', value: systems.length },
          { label: 'Completed assessments', value: completedAssessments.length },
          { label: 'Average risk score', value: averageScore === null ? '—' : `${averageScore}/100` },
          { label: 'Open high findings', value: highFindings.length },
        ].map((metric) => (
          <div key={metric.label} className="rounded-2xl border border-[#E8DFD5] bg-white p-5 shadow-xs">
            <p className="text-xs font-medium text-[#6B5A5F]">{metric.label}</p>
            <p className="mt-3 font-serif text-4xl font-bold text-[#2A0913]">{loading ? '…' : metric.value}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Systems</h2>
              <p className="mt-1 text-xs text-[#6B5A5F]">Assessment status and risk scores from saved results.</p>
            </div>
            <Link href="/systems" className="text-xs font-semibold text-[#4A101D] hover:underline">View all</Link>
          </div>
          {loading ? (
            <p className="py-8 text-center text-sm text-[#6B5A5F]">Loading systems…</p>
          ) : visibleSystems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D5C7B8] py-10 text-center">
              <p className="font-semibold text-[#2A0913]">{systems.length ? 'No systems match your search' : 'No systems registered yet'}</p>
              <p className="mt-1 text-xs text-[#6B5A5F]">Register a system to begin an assessment.</p>
              {!systems.length && <Link href="/systems/new" className="mt-4 inline-flex text-sm font-semibold text-[#4A101D]">Register a system <ArrowUpRight className="ml-1 h-4 w-4" /></Link>}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E8DFD5]">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="bg-[#4A101D] text-xs font-semibold text-white">
                  <tr><th className="px-4 py-3">System</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Risk score</th><th className="px-4 py-3">Open findings</th></tr>
                </thead>
                <tbody className="divide-y divide-[#F0E8DF] text-xs">
                  {visibleSystems.map((system) => {
                    const latest = [...(system.assessments ?? [])].sort(
                      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
                    )[0];
                    const score = latest?.scores?.[0]?.overall;
                    const findingCount = (latest?.findings ?? []).filter(
                      (finding) => finding.status === 'open' || finding.status === 'in_progress',
                    ).length;
                    return (
                      <tr key={system.id} className="hover:bg-[#FAF6F0]">
                        <td className="px-4 py-3">
                          <Link href={`/systems/${system.id}`} className="font-bold text-[#2A0913] hover:text-[#4A101D]">{system.name}</Link>
                          <span className="mt-1 block text-[11px] text-[#6B5A5F]">{system.domainContext}</span>
                        </td>
                        <td className="px-4 py-3">{getAssessmentStatus(latest?.status)}</td>
                        <td className="px-4 py-3">{score === undefined ? '—' : `${score}/100`}</td>
                        <td className="px-4 py-3">{findingCount}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="space-y-4 rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
            <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Systems by risk tier</h2>
            {riskLevels.map((tier) => (
              <div key={tier} className="flex items-center justify-between text-sm">
                <span className="capitalize text-[#6B5A5F]">{tier}</span>
                <span className="font-mono font-bold text-[#2A0913]">{riskCounts[tier]}</span>
              </div>
            ))}
          </div>
          <div className="space-y-4 rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
            <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Open findings</h2>
            {latestFindings.length ? latestFindings.map((finding) => (
              <div key={finding.id} className="border-t border-[#F0E8DF] pt-3">
                <p className="font-semibold text-[#2A0913]">{finding.title}</p>
                <p className="mt-1 text-[11px] text-[#6B5A5F]">{finding.systemName} · {finding.severity}</p>
              </div>
            )) : <p className="text-xs text-[#6B5A5F]">No open findings have been recorded.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
