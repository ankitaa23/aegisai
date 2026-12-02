'use client';

import React, { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  Scale,
  Lock,
  ShieldCheck,
  Database,
  AlertTriangle,
} from 'lucide-react';
import { AiSystem } from '@/lib/types/system';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import DataRiskPanel from '@/components/m2/DataRiskPanel';
import SecurityExplainabilityPanel from '@/components/m3/SecurityExplainabilityPanel';
import GovernancePanel from '@/components/m4/GovernancePanel';

function SystemDetailContent({ id }: { id: string }) {
  const [system, setSystem] = useState<AiSystem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFindingTab, setActiveFindingTab] = useState<'all' | 'fairness' | 'security' | 'governance' | 'data'>('all');
  const [expandedFinding, setExpandedFinding] = useState<string | null>(null);
  const [reloadTrigger, setReloadTrigger] = useState(0);
  const [activeModuleTab, setActiveModuleTab] = useState<
    'overview' | 'data-risk' | 'security-explainability' | 'governance'
  >('overview');

  const fetchSystem = useCallback(() => {
    setReloadTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;
    async function loadData() {
      try {
        const res = await fetch(`/api/systems/${id}`);
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('AI System not found');
          }
          throw new Error('Failed to load system details');
        }
        const json = await res.json();
        if (!isCancelled) {
          setSystem(json.data);
          setError(null);
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!isCancelled) {
          const msg = err instanceof Error ? err.message : 'Error loading system';
          setError(msg);
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      isCancelled = true;
    };
  }, [id, reloadTrigger]);

  if (loading) {
    return <LoadingSpinner label="Loading audit findings & risk metrics..." />;
  }

  if (error || !system) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <div className="inline-flex p-4 rounded-full bg-rose-50 text-rose-600 mb-2">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold font-serif text-[#2A0913]">{error || 'System Not Found'}</h2>
        <div className="pt-4 flex justify-center gap-3">
          <Link
            href="/systems"
            className="px-4 py-2 bg-white border border-[#E8DFD5] text-[#2A0913] rounded-xl text-sm font-semibold transition"
          >
            Back to Systems
          </Link>
          <button
            type="button"
            onClick={fetchSystem}
            className="px-4 py-2 bg-[#4A101D] text-white hover:bg-[#5F1525] rounded-xl text-sm font-semibold transition"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const activeAssessment = system.assessments?.reduce((latest, assessment) =>
    new Date(assessment.createdAt) > new Date(latest.createdAt) ? assessment : latest,
  );

  const allFindings = (activeAssessment?.findings ?? []).map((finding) => ({
    id: finding.id,
    severity: finding.severity[0].toUpperCase() + finding.severity.slice(1),
    title: finding.title,
    details: finding.description,
    area: finding.domain === 'data_quality' ? 'data' : finding.domain,
    checkId: finding.checkId,
    scoreImpact: '—',
    recommendation: finding.recommendation,
    status: finding.status,
  }));
  const score = activeAssessment?.scores?.[0]?.overall ?? activeAssessment?.overallScore;
  const openHighFindings = allFindings.filter(
    (finding) =>
      (finding.severity === 'High' || finding.severity === 'Critical') &&
      (finding.status === 'open' || finding.status === 'in_progress'),
  ).length;
  const findingCounts = [
    { label: 'Fairness', area: 'fairness', icon: Scale },
    { label: 'Security', area: 'security', icon: Lock },
    { label: 'Governance', area: 'governance', icon: ShieldCheck },
    { label: 'Data quality', area: 'data', icon: Database },
  ].map((domain) => ({
    ...domain,
    count: allFindings.filter((finding) => finding.area === domain.area).length,
  }));
  const filteredFindings = allFindings.filter((f) => {
    if (activeFindingTab === 'all') return true;
    return f.area === activeFindingTab;
  });

  return (
    <div className="space-y-7 max-w-[1360px] mx-auto pb-16">
      {/* Top Header Bar matching Figma mockup */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl md:text-4xl font-bold tracking-tight text-[#2A0913]">
            {system.name}
          </h1>
          <div className="flex items-center gap-2 mt-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#4A101D] text-white">
              {activeAssessment?.status ?? 'No assessment'}
            </span>
            <span className="text-xs text-[#6B5A5F] font-mono">
              {activeAssessment ? `Updated ${new Date(activeAssessment.updatedAt).toLocaleString()}` : 'Register or start an assessment to see results.'}
            </span>
          </div>
        </div>

        {activeAssessment?.status === 'completed' && (
          <a
            href={`/api/reports/${encodeURIComponent(activeAssessment.id)}?format=pdf`}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#4A101D] hover:bg-[#5F1525] rounded-xl transition shadow-xs"
          >
            Download report (PDF)
          </a>
        )}
      </div>

      <div role="tablist" aria-label="Assessment modules" className="flex gap-2 border-b border-[#E8DFD5]">
        <button
          type="button"
          role="tab"
          aria-selected={activeModuleTab === 'overview'}
          onClick={() => setActiveModuleTab('overview')}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeModuleTab === 'overview'
              ? 'border-[#5C1A2B] text-[#5C1A2B]'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Overview
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModuleTab === 'data-risk'}
          onClick={() => setActiveModuleTab('data-risk')}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeModuleTab === 'data-risk'
              ? 'border-[#5C1A2B] text-[#5C1A2B]'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Data &amp; Model Risk
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModuleTab === 'security-explainability'}
          onClick={() => setActiveModuleTab('security-explainability')}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeModuleTab === 'security-explainability'
              ? 'border-[#5C1A2B] text-[#5C1A2B]'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Security &amp; Explainability
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeModuleTab === 'governance'}
          onClick={() => setActiveModuleTab('governance')}
          className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
            activeModuleTab === 'governance'
              ? 'border-[#5C1A2B] text-[#5C1A2B]'
              : 'border-transparent text-stone-500 hover:text-stone-800'
          }`}
        >
          Governance
        </button>
      </div>

      {activeModuleTab === 'data-risk' ? (
        <DataRiskPanel assessmentId={activeAssessment?.id} />
      ) : activeModuleTab === 'security-explainability' ? (
        <SecurityExplainabilityPanel assessmentId={activeAssessment?.id} />
      ) : activeModuleTab === 'governance' ? (
        <GovernancePanel
          assessmentId={activeAssessment?.id}
          findings={activeAssessment?.findings ?? []}
          onAssessmentUpdated={fetchSystem}
        />
      ) : (
        <>
      <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        Any example visualizations below are illustrative only. Saved assessment scores and findings are the system-specific results.
      </p>
      <div className="bg-white p-4 rounded-2xl border border-[#E8DFD5] shadow-xs flex flex-wrap items-center gap-3 text-xs">
        <span className="font-semibold text-[#2A0913]">
          Assessment: {activeAssessment?.status ?? 'not started'}
        </span>
        <span className="text-[#8C7B80]">·</span>
        <span className="text-[#6B5A5F]">Data risk {activeAssessment?.runDataRisk ? 'enabled' : 'disabled'}</span>
        <span className="text-[#6B5A5F]">Security {activeAssessment?.runSecurity ? 'enabled' : 'disabled'}</span>
        <span className="text-[#6B5A5F]">Governance {activeAssessment?.runGovernance ? 'enabled' : 'disabled'}</span>
      </div>

      {/* Top Row: AI Risk Score Gauge & 4 Domain Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left (1 col): AI Risk Score Dial */}
        <div className="bg-[#300712] text-white rounded-2xl p-7 flex flex-col items-center justify-between text-center shadow-md border border-[#48101E]">
          <span className="text-xs uppercase tracking-wider text-[#D8BCC3] font-semibold">
            AI Risk Score
          </span>

          {/* Dial with radial tick marks */}
          <div className="relative my-4 w-44 h-44 flex items-center justify-center">
            {/* SVG Dial */}
            <svg className="w-full h-full" viewBox="0 0 160 160">
              {/* Radial Ticks */}
              {Array.from({ length: 36 }).map((_, i) => {
                const angle = (i * 10 * Math.PI) / 180;
                const x1 = 80 + 64 * Math.cos(angle);
                const y1 = 80 + 64 * Math.sin(angle);
                const x2 = 80 + 72 * Math.cos(angle);
                const y2 = 80 + 72 * Math.sin(angle);
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#E5CBD2"
                    strokeOpacity={i < 24 ? '0.8' : '0.2'}
                    strokeWidth="1.5"
                  />
                );
              })}

              {/* Central Circle */}
              <circle cx="80" cy="80" r="54" fill="#20040B" stroke="#4A101D" strokeWidth="2" />
            </svg>

            {/* Inner Score Number */}
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-serif text-5xl font-bold tracking-tight text-white leading-none">
                {score ?? '—'}
              </span>
              <span className="text-[11px] text-[#D8BCC3] mt-1 font-mono">
                out of 100
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <span className="inline-flex px-3 py-1 rounded-full text-xs font-bold bg-[#EFE8E0] text-[#380914]">
              {system.riskTier.replace('_', ' ')} risk tier
            </span>
            <p className="text-xs text-[#D8BCC3] leading-relaxed max-w-xs">
              {score == null
                ? 'No overall assessment score is available yet.'
                : `${openHighFindings} open high or critical findings recorded.`}
            </p>
          </div>
        </div>

        {/* Right (2 cols): 4 Domain Metric Cards */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {findingCounts.map(({ label, count, icon: Icon }) => (
            <div key={label} className="bg-white rounded-2xl p-6 border border-[#E8DFD5] shadow-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#4A101D] text-white">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-right">
                  <span className="block text-xs font-semibold text-[#6B5A5F]">{label}</span>
                  <span className="font-serif text-3xl font-bold text-[#2A0913]">{count}</span>
                </span>
              </div>
              <p className="mt-4 text-xs text-[#6B5A5F]">Findings in the latest assessment</p>
            </div>
          ))}
        </div>
      </div>

      {/* Middle Row: Risk Profile Radar & SHAP Decision Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Profile Radar Card */}
        <div className="bg-white rounded-2xl p-6 border border-[#E8DFD5] shadow-xs space-y-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Example risk profile</h2>
            <p className="text-xs text-[#6B5A5F]">Illustrative only · no saved domain scores</p>
          </div>

          <div className="h-64 flex items-center justify-center relative">
            <svg className="w-64 h-64" viewBox="0 0 240 240">
              {/* Radar Grid Circles / Polygons */}
              {[40, 70, 95].map((r) => (
                <polygon
                  key={r}
                  points="120,25 210,90 175,195 65,195 30,90"
                  transform={`scale(${r / 95}) translate(${120 * (1 - r / 95)}, ${120 * (1 - r / 95)})`}
                  fill="none"
                  stroke="#E8DFD5"
                  strokeWidth="1"
                />
              ))}

              {/* Axis lines */}
              <line x1="120" y1="120" x2="120" y2="25" stroke="#E8DFD5" strokeWidth="1" />
              <line x1="120" y1="120" x2="210" y2="90" stroke="#E8DFD5" strokeWidth="1" />
              <line x1="120" y1="120" x2="175" y2="195" stroke="#E8DFD5" strokeWidth="1" />
              <line x1="120" y1="120" x2="65" y2="195" stroke="#E8DFD5" strokeWidth="1" />
              <line x1="120" y1="120" x2="30" y2="90" stroke="#E8DFD5" strokeWidth="1" />

              {/* Shaded Risk Polygon */}
              <polygon
                points="120,40 195,95 160,170 85,160 55,100"
                fill="#4A101D"
                fillOpacity="0.18"
                stroke="#4A101D"
                strokeWidth="2.5"
              />

              {/* Points */}
              <circle cx="120" cy="40" r="3.5" fill="#4A101D" />
              <circle cx="195" cy="95" r="3.5" fill="#4A101D" />
              <circle cx="160" cy="170" r="3.5" fill="#4A101D" />
              <circle cx="85" cy="160" r="3.5" fill="#4A101D" />
              <circle cx="55" cy="100" r="3.5" fill="#4A101D" />

              {/* Labels */}
              <text x="120" y="16" textAnchor="middle" className="text-[10px] font-medium fill-[#2A0913]">Fairness</text>
              <text x="215" y="94" textAnchor="start" className="text-[10px] font-medium fill-[#2A0913]">Security</text>
              <text x="175" y="210" textAnchor="middle" className="text-[10px] font-medium fill-[#2A0913]">Governance</text>
              <text x="65" y="210" textAnchor="middle" className="text-[10px] font-medium fill-[#2A0913]">Explainability</text>
              <text x="25" y="94" textAnchor="end" className="text-[10px] font-medium fill-[#2A0913]">Data quality</text>
            </svg>
          </div>
        </div>

        {/* SHAP Feature Importance Card */}
        <div className="bg-white rounded-2xl p-6 border border-[#E8DFD5] shadow-xs space-y-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#2A0913]">
              Example model decision drivers
            </h2>
            <p className="text-xs text-[#6B5A5F]">Illustrative only · no SHAP values saved for this assessment</p>
          </div>

          <div className="space-y-3 pt-2 text-xs">
            {/* years_experience */}
            <div className="flex items-center gap-3">
              <span className="w-36 font-mono text-[#2A0913] truncate">years_experience</span>
              <div className="flex-1 bg-[#F5EDE6] h-4 rounded-md overflow-hidden">
                <div className="bg-[#B07D62] h-full rounded-md" style={{ width: '62%' }} />
              </div>
              <span className="w-10 text-right font-mono text-[#6B5A5F]">0.31</span>
            </div>

            {/* employment_gap_months (Gender proxy) */}
            <div className="flex items-center gap-3">
              <span className="w-36 font-mono text-[#2A0913] truncate">employment_gap_months</span>
              <div className="flex-1 bg-[#F5EDE6] h-4 rounded-md overflow-hidden">
                <div className="bg-[#4A101D] h-full rounded-md" style={{ width: '36%' }} />
              </div>
              <span className="w-10 text-right font-mono text-[#6B5A5F]">0.18</span>
            </div>

            {/* skills_match_score */}
            <div className="flex items-center gap-3">
              <span className="w-36 font-mono text-[#2A0913] truncate">skills_match_score</span>
              <div className="flex-1 bg-[#F5EDE6] h-4 rounded-md overflow-hidden">
                <div className="bg-[#B07D62] h-full rounded-md" style={{ width: '32%' }} />
              </div>
              <span className="w-10 text-right font-mono text-[#6B5A5F]">0.16</span>
            </div>

            {/* postcode (Ethnicity proxy) */}
            <div className="flex items-center gap-3">
              <span className="w-36 font-mono text-[#2A0913] truncate">postcode</span>
              <div className="flex-1 bg-[#F5EDE6] h-4 rounded-md overflow-hidden">
                <div className="bg-[#2A0610] h-full rounded-md" style={{ width: '22%' }} />
              </div>
              <span className="w-10 text-right font-mono text-[#6B5A5F]">0.11</span>
            </div>

            {/* education_level */}
            <div className="flex items-center gap-3">
              <span className="w-36 font-mono text-[#2A0913] truncate">education_level</span>
              <div className="flex-1 bg-[#F5EDE6] h-4 rounded-md overflow-hidden">
                <div className="bg-[#B07D62] h-full rounded-md" style={{ width: '16%' }} />
              </div>
              <span className="w-10 text-right font-mono text-[#6B5A5F]">0.08</span>
            </div>

            {/* referral_source */}
            <div className="flex items-center gap-3">
              <span className="w-36 font-mono text-[#2A0913] truncate">referral_source</span>
              <div className="flex-1 bg-[#F5EDE6] h-4 rounded-md overflow-hidden">
                <div className="bg-[#B07D62] h-full rounded-md" style={{ width: '8%' }} />
              </div>
              <span className="w-10 text-right font-mono text-[#6B5A5F]">0.04</span>
            </div>

            {/* Legend */}
            <div className="pt-3 border-t border-[#F0E8DF] flex items-center gap-4 text-[11px] text-[#6B5A5F]">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#4A101D]" />
                <span>Gender proxy</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#2A0610]" />
                <span>Ethnicity proxy</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#B07D62]" />
                <span>No concern</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row: Risk Score Over Time & Outcomes by Group Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Risk Score Over Time */}
        <div className="bg-white rounded-2xl p-6 border border-[#E8DFD5] shadow-xs space-y-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#2A0913]">
              Example risk score over time
            </h2>
            <p className="text-xs text-[#6B5A5F]">Illustrative only · saved score history appears on the dashboard</p>
          </div>

          <div className="h-56 relative pt-4">
            <svg className="w-full h-44 overflow-visible" viewBox="0 0 400 140">
              {/* Dotted target line */}
              <line x1="20" y1="100" x2="380" y2="100" stroke="#B84E5D" strokeWidth="1.5" strokeDasharray="4 4" />
              <text x="380" y="112" textAnchor="end" className="text-[10px] font-mono fill-[#B84E5D]">
                target below 55
              </text>

              {/* Line graph */}
              <path
                d="M 50 30 L 150 55 L 250 68 L 350 82"
                stroke="#4A101D"
                strokeWidth="3"
                fill="none"
                strokeLinecap="round"
              />

              {[
                { x: 50, y: 30, val: '81', run: 'Run 1' },
                { x: 150, y: 55, val: '74', run: 'Run 2' },
                { x: 250, y: 68, val: '71', run: 'Run 3' },
                { x: 350, y: 82, val: '66', run: 'Run 4' },
              ].map((p) => (
                <g key={p.val}>
                  <text x={p.x} y={p.y - 8} textAnchor="middle" className="text-[11px] font-bold font-mono fill-[#2A0913]">
                    {p.val}
                  </text>
                  <circle cx={p.x} cy={p.y} r="4.5" fill="#FFFFFF" stroke="#4A101D" strokeWidth="2.5" />
                  <text x={p.x} y="132" textAnchor="middle" className="text-[11px] text-[#6B5A5F]">
                    {p.run}
                  </text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Outcomes by Group Heatmap Table */}
        <div className="bg-white rounded-2xl p-6 border border-[#E8DFD5] shadow-xs space-y-4">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#2A0913]">
              Example outcomes by group
            </h2>
            <p className="text-xs text-[#6B5A5F]">Illustrative only · no group outcome metrics saved for this assessment</p>
          </div>

          <div className="overflow-x-auto text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[11px] text-[#8C7B80]">
                  <th className="py-2 px-3"></th>
                  <th className="py-2 px-3 font-medium text-center">Selection rate</th>
                  <th className="py-2 px-3 font-medium text-center">Missed good hires</th>
                  <th className="py-2 px-3 font-medium text-center">Disparate impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E8DF]">
                <tr>
                  <td className="py-2.5 px-3 font-medium text-[#2A0913]">Men</td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#DBCBC0] text-[#2A0913] font-mono font-bold">0.41</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#EFE8E0] text-[#2A0913] font-mono">0.12</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#EFE8E0] text-[#2A0913] font-mono font-bold">1.00</span></td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-medium text-[#2A0913]">Women</td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#4A101D] text-white font-mono font-bold">0.25</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#4A101D] text-white font-mono font-bold">0.27</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#4A101D] text-white font-mono font-bold">0.62</span></td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-medium text-[#2A0913]">Age under 30</td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#DBCBC0] text-[#2A0913] font-mono">0.36</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#EFE8E0] text-[#2A0913] font-mono">0.16</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#EFE8E0] text-[#2A0913] font-mono font-bold">0.88</span></td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-medium text-[#2A0913]">Age 30 to 50</td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#DBCBC0] text-[#2A0913] font-mono font-bold">0.41</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#EFE8E0] text-[#2A0913] font-mono">0.12</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#EFE8E0] text-[#2A0913] font-mono font-bold">1.00</span></td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-medium text-[#2A0913]">Age over 50</td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#DBCBC0] text-[#2A0913] font-mono">0.30</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#B07D62] text-white font-mono font-bold">0.22</span></td>
                  <td className="py-2.5 px-3 text-center"><span className="px-3 py-1 rounded bg-[#B07D62] text-white font-mono font-bold">0.73</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Section: Findings Table with Filters & Expansion */}
      <div className="bg-white rounded-2xl p-6 border border-[#E8DFD5] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2">
          <h2 className="font-serif text-2xl font-bold text-[#2A0913]">Findings</h2>

          {/* Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `All ${allFindings.length}` },
              { id: 'fairness', label: `Fairness ${allFindings.filter((finding) => finding.area === 'fairness').length}` },
              { id: 'security', label: `Security ${allFindings.filter((finding) => finding.area === 'security').length}` },
              { id: 'governance', label: `Governance ${allFindings.filter((finding) => finding.area === 'governance').length}` },
              { id: 'data', label: `Data ${allFindings.filter((finding) => finding.area === 'data').length}` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFindingTab(tab.id as typeof activeFindingTab)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                  activeFindingTab === tab.id
                    ? 'bg-[#4A101D] text-white shadow-xs'
                    : 'bg-[#EFE8E0] text-[#6B5A5F] hover:bg-[#E5DBD0]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Findings List */}
        <div className="rounded-xl overflow-hidden border border-[#E8DFD5]">
          <div className="bg-[#4A101D] text-white text-xs font-semibold px-4 py-2.5 grid grid-cols-12 gap-4">
            <span className="col-span-2">Severity</span>
            <span className="col-span-6">Finding</span>
            <span className="col-span-2">Area</span>
            <span className="col-span-2 text-right">Score Impact</span>
          </div>

          <div className="divide-y divide-[#F0E8DF]">
            {filteredFindings.map((finding) => {
              const isExpanded = expandedFinding === finding.id;

              return (
                <div
                  key={finding.id}
                  className="p-4 hover:bg-[#FAF6F0] transition cursor-pointer"
                  onClick={() => setExpandedFinding(isExpanded ? null : finding.id)}
                >
                  <div className="grid grid-cols-12 gap-4 items-center text-xs">
                    {/* Severity Badge */}
                    <div className="col-span-2">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-md font-bold text-[11px] ${
                          finding.severity === 'High'
                            ? 'bg-[#4A101D] text-white'
                            : finding.severity === 'Medium'
                            ? 'bg-[#DBCBC0] text-[#3D141E]'
                            : 'bg-[#E8DFD5] text-[#553830]'
                        }`}
                      >
                        {finding.severity}
                      </span>
                    </div>

                    {/* Finding Title & Details */}
                    <div className="col-span-6">
                      <p className="font-bold text-[#2A0913] text-sm">{finding.title}</p>
                      <p className="text-[11px] text-[#6B5A5F] mt-0.5">{finding.details}</p>
                    </div>

                    {/* Area & Check ID */}
                    <div className="col-span-2 font-mono text-[11px] text-[#6B5A5F]">
                      {finding.area} &bull; {finding.checkId}
                    </div>

                    {/* Score Impact & Expand Toggle */}
                    <div className="col-span-2 flex items-center justify-end gap-2">
                      <span className="font-mono font-bold text-[#4A101D]">
                        {finding.scoreImpact}
                      </span>
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-[#8C7B80]" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#8C7B80]" />
                      )}
                    </div>
                  </div>

                  {/* Expanded Recommendation Accordion */}
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-[#F0E8DF] pl-2 text-xs text-[#2A0913] bg-[#F7F2EB] p-3 rounded-lg flex items-start gap-2">
                      <span className="font-bold text-[#4A101D] shrink-0">&rarr;</span>
                      <p className="leading-relaxed font-medium">
                        {finding.recommendation}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredFindings.length === 0 && (
              <p className="p-6 text-center text-sm text-[#6B5A5F]">
                No persisted findings match this filter.
              </p>
            )}
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}

function SystemDetailWrapper({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SystemDetailContent id={id} />;
}

export default function SystemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <React.Suspense fallback={<LoadingSpinner label="Loading system details..." />}>
      <SystemDetailWrapper params={params} />
    </React.Suspense>
  );
}
