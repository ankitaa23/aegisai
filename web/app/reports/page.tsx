'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Download, FileText, Search } from 'lucide-react';

interface ReportItem {
  id: string;
  systemId: string;
  systemName: string;
  domain: string;
  status: string;
  riskScore: number | null;
  findingCount: number;
  generatedAt: string;
}

export default function ReportsPage() {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'high' | 'low'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/reports')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message || 'Unable to load reports.');
        return result.data as ReportItem[];
      })
      .then((data) => {
        if (active) setReports(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load reports.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredReports = useMemo(() => reports.filter((report) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query ||
      report.systemName.toLowerCase().includes(query) ||
      report.domain.toLowerCase().includes(query);
    if (!matchesSearch) return false;
    if (filter === 'high') return report.riskScore !== null && report.riskScore >= 60;
    if (filter === 'low') return report.riskScore === null || report.riskScore < 60;
    return true;
  }), [filter, reports, search]);

  return (
    <div className="mx-auto max-w-[1360px] space-y-8 pb-16">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#2A0913] md:text-4xl">Audit Reports</h1>
          <p className="mt-1 text-sm text-[#6B5A5F]">Download reports generated from completed assessments.</p>
        </div>
        <div className="flex gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7B80]" />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reports" className="rounded-xl border border-[#E8DFD5] bg-white py-2 pl-9 pr-3 text-sm" />
          </div>
          <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)} className="rounded-xl border border-[#E8DFD5] bg-white px-3 text-sm">
            <option value="all">All scores</option>
            <option value="high">High risk (60+)</option>
            <option value="low">Below 60 / unscored</option>
          </select>
        </div>
      </header>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><AlertTriangle className="h-5 w-5" />{error}</div>}

      {loading ? (
        <div className="rounded-2xl border border-[#E8DFD5] bg-white p-12 text-center text-sm text-[#6B5A5F]">Loading completed reports…</div>
      ) : filteredReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D5C7B8] bg-white p-12 text-center">
          <FileText className="mx-auto h-8 w-8 text-[#8C7B80]" />
          <h2 className="mt-3 font-serif text-xl font-bold text-[#2A0913]">{reports.length ? 'No matching reports' : 'No completed reports yet'}</h2>
          <p className="mt-2 text-sm text-[#6B5A5F]">
            {reports.length ? 'Change the search or score filter.' : 'Run and complete an assessment to generate downloadable JSON and PDF reports.'}
          </p>
          {!reports.length && <Link href="/systems" className="mt-4 inline-flex text-sm font-semibold text-[#4A101D]">View systems</Link>}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filteredReports.map((report) => (
            <article key={report.id} className="space-y-4 rounded-2xl border border-[#E8DFD5] bg-white p-6 shadow-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#8C7B80]">Completed assessment</p>
                  <h2 className="mt-1 font-serif text-xl font-bold text-[#2A0913]">{report.systemName}</h2>
                  <p className="mt-1 text-xs text-[#6B5A5F]">{report.domain}</p>
                </div>
                <FileText className="h-5 w-5 shrink-0 text-[#4A101D]" />
              </div>
              <dl className="grid grid-cols-2 gap-3 border-y border-[#F0E8DF] py-3 text-xs">
                <div><dt className="text-[#6B5A5F]">Risk score</dt><dd className="mt-1 font-mono font-bold text-[#2A0913]">{report.riskScore === null ? 'Not scored' : `${report.riskScore}/100`}</dd></div>
                <div><dt className="text-[#6B5A5F]">Findings</dt><dd className="mt-1 font-mono font-bold text-[#2A0913]">{report.findingCount}</dd></div>
                <div className="col-span-2"><dt className="text-[#6B5A5F]">Completed</dt><dd className="mt-1 text-[#2A0913]">{new Date(report.generatedAt).toLocaleString()}</dd></div>
              </dl>
              <div className="flex gap-2">
                <a href={`/api/reports/${report.id}?format=json`} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#D5C7B8] px-3 py-2 text-xs font-semibold text-[#2A0913] hover:bg-[#FAF6F0]">
                  <Download className="h-4 w-4" /> JSON
                </a>
                <a href={`/api/reports/${report.id}?format=pdf`} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#4A101D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5F1525]">
                  <Download className="h-4 w-4" /> PDF
                </a>
              </div>
              <Link href={`/systems/${report.systemId}`} className="text-xs font-semibold text-[#4A101D] hover:underline">View assessment</Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
