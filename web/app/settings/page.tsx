'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Key, Save, Shield, Sliders, Users } from 'lucide-react';
import { useSession } from 'next-auth/react';
import type { WorkspaceSettingsValues } from '@/lib/workspace-memory';

type SettingsTab = 'general' | 'policies' | 'integrations' | 'team';
type Member = { githubUsername: string; name: string | null; email: string | null; role: string };
type Invitation = { githubUsername: string; role: string; expiresAt: string; acceptedAt: string | null };

const initialSettings: WorkspaceSettingsValues = {
  workspaceName: 'AegisAI Workspace',
  ownerEmail: '',
  maxRiskScore: 55,
  disparateImpactThreshold: 0.8,
  autoBlockDeployment: true,
  requireAuditorSignoff: true,
  emailAlerts: true,
  artifactRetentionDays: 90,
};

export default function SettingsPage() {
  const { data: session } = useSession();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [settings, setSettings] = useState<WorkspaceSettingsValues>(initialSettings);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/settings')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message || 'Unable to load settings.');
        return result.data as WorkspaceSettingsValues;
      })
      .then((data) => {
        if (active) setSettings({ ...initialSettings, ...data });
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (activeTab !== 'team') return;
    let active = true;
    fetch('/api/settings/invitations')
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error?.message || 'Unable to load team access.');
        return result.data as { members: Member[]; invitations: Invitation[] };
      })
      .then((data) => {
        if (active) {
          setMembers(data.members);
          setInvitations(data.invitations);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Unable to load team access.');
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  const saveSettings = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || 'Unable to save settings.');
      setSettings({ ...initialSettings, ...result.data });
      setNotice('Workspace settings saved.');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const inviteReviewer = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/settings/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ githubUsername: username }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || 'Unable to invite reviewer.');
      setInvitations((previous) => [
        result.data,
        ...previous.filter((invitation) => invitation.githubUsername !== result.data.githubUsername),
      ]);
      setUsername('');
      setNotice(`Invitation created for @${result.data.githubUsername}. It expires in seven days.`);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Unable to invite reviewer.');
    }
  };

  const tabs: { id: SettingsTab; label: string; Icon: typeof Sliders }[] = [
    { id: 'general', label: 'General', Icon: Sliders },
    { id: 'policies', label: 'Risk policies', Icon: Shield },
    { id: 'integrations', label: 'Integrations', Icon: Key },
    { id: 'team', label: 'Team', Icon: Users },
  ];

  return (
    <div className="mx-auto max-w-[1100px] space-y-7 pb-16">
      <header>
        <h1 className="font-serif text-3xl font-bold text-[#2A0913] md:text-4xl">Settings</h1>
        <p className="mt-1 text-sm text-[#6B5A5F]">Configure persisted workspace policy and access.</p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {loading ? <p className="rounded-2xl bg-white p-8 text-sm text-[#6B5A5F]">Loading workspace settings…</p> : (
        <>
          <nav aria-label="Settings sections" className="flex flex-wrap gap-2 border-b border-[#E8DFD5]">
            {tabs.map(({ id, label, Icon }) => (
              <button key={id} type="button" onClick={() => setActiveTab(id)} className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold ${activeTab === id ? 'border-[#4A101D] text-[#4A101D]' : 'border-transparent text-[#6B5A5F]'}`}>
                <Icon className="h-4 w-4" /> {label}
              </button>
            ))}
          </nav>

          {(activeTab === 'general' || activeTab === 'policies') && (
            <form onSubmit={saveSettings} className="max-w-2xl space-y-6 rounded-2xl border border-[#E8DFD5] bg-white p-7 shadow-xs">
              {activeTab === 'general' ? (
                <>
                  <h2 className="font-serif text-xl font-bold text-[#2A0913]">Workspace details</h2>
                  <label className="block space-y-1.5 text-sm font-semibold text-[#2A0913]">
                    Workspace name
                    <input required maxLength={100} value={settings.workspaceName} onChange={(event) => setSettings({ ...settings, workspaceName: event.target.value })} className="w-full rounded-xl border border-[#D5C7B8] px-4 py-2 font-normal" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-semibold text-[#2A0913]">
                    Owner email
                    <input type="email" value={settings.ownerEmail} onChange={(event) => setSettings({ ...settings, ownerEmail: event.target.value })} className="w-full rounded-xl border border-[#D5C7B8] px-4 py-2 font-normal" />
                  </label>
                  <label className="block space-y-1.5 text-sm font-semibold text-[#2A0913]">
                    Artifact retention
                    <select value={settings.artifactRetentionDays} onChange={(event) => setSettings({ ...settings, artifactRetentionDays: Number(event.target.value) })} className="w-full rounded-xl border border-[#D5C7B8] px-4 py-2 font-normal">
                      <option value={90}>90 days</option><option value={180}>180 days</option><option value={365}>365 days</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={settings.emailAlerts} onChange={(event) => setSettings({ ...settings, emailAlerts: event.target.checked })} />
                    <span><Bell className="mr-1 inline h-4 w-4" /> Email alerts for high-risk assessments</span>
                  </label>
                </>
              ) : (
                <>
                  <h2 className="font-serif text-xl font-bold text-[#2A0913]">Risk thresholds and review policy</h2>
                  <label className="block space-y-2 text-sm font-semibold text-[#2A0913]">
                    Maximum deployment risk score: {settings.maxRiskScore}/100
                    <input type="range" min={0} max={100} value={settings.maxRiskScore} onChange={(event) => setSettings({ ...settings, maxRiskScore: Number(event.target.value) })} className="w-full accent-[#4A101D]" />
                  </label>
                  <label className="block space-y-2 text-sm font-semibold text-[#2A0913]">
                    Disparate impact threshold: {settings.disparateImpactThreshold.toFixed(2)}
                    <input type="range" min={0.5} max={1} step={0.05} value={settings.disparateImpactThreshold} onChange={(event) => setSettings({ ...settings, disparateImpactThreshold: Number(event.target.value) })} className="w-full accent-[#4A101D]" />
                  </label>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={settings.autoBlockDeployment} onChange={(event) => setSettings({ ...settings, autoBlockDeployment: event.target.checked })} />
                    Automatically flag high-severity findings
                  </label>
                  <label className="flex items-center gap-3 text-sm">
                    <input type="checkbox" checked={settings.requireAuditorSignoff} onChange={(event) => setSettings({ ...settings, requireAuditorSignoff: event.target.checked })} />
                    Require reviewer sign-off for high-risk systems
                  </label>
                </>
              )}
              <div className="flex justify-end border-t border-[#F0E8DF] pt-4">
                <button disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#4A101D] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
                  <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          )}

          {activeTab === 'integrations' && (
            <section className="max-w-2xl space-y-4 rounded-2xl border border-[#E8DFD5] bg-white p-7 shadow-xs">
              <h2 className="font-serif text-xl font-bold text-[#2A0913]">API integrations</h2>
              <p className="text-sm text-[#6B5A5F]">No API keys have been issued. API-token authentication is not enabled; do not use or share a demo key. Workspace access currently uses the signed-in GitHub session.</p>
              <p className="rounded-xl bg-[#FAF6F0] p-4 text-xs text-[#6B5A5F]">GitHub account: {session?.user?.githubUsername ? `@${session.user.githubUsername}` : 'Loading account…'}</p>
            </section>
          )}

          {activeTab === 'team' && (
            <section className="max-w-2xl space-y-5 rounded-2xl border border-[#E8DFD5] bg-white p-7 shadow-xs">
              <div>
                <h2 className="font-serif text-xl font-bold text-[#2A0913]">Team access</h2>
                <p className="mt-1 text-sm text-[#6B5A5F]">Invite a GitHub username. Invitations expire after seven days and are accepted at sign-in.</p>
              </div>
              <form onSubmit={inviteReviewer} className="flex gap-2">
                <label className="sr-only" htmlFor="github-username">GitHub username</label>
                <input id="github-username" required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="GitHub username" className="min-w-0 flex-1 rounded-xl border border-[#D5C7B8] px-4 py-2 text-sm" />
                <button className="rounded-xl bg-[#4A101D] px-4 py-2 text-sm font-semibold text-white">Invite reviewer</button>
              </form>
              <div>
                <h3 className="mb-2 text-sm font-bold text-[#2A0913]">Members</h3>
                {members.length ? members.map((member) => (
                  <div key={member.githubUsername} className="flex justify-between border-t border-[#F0E8DF] py-3 text-sm">
                    <span>{member.name || `@${member.githubUsername}`} <span className="text-[#8C7B80]">@{member.githubUsername}</span></span>
                    <span className="capitalize text-[#6B5A5F]">{member.role}</span>
                  </div>
                )) : <p className="text-xs text-[#6B5A5F]">No invited members have accepted yet. Workspace allowlist accounts can sign in directly.</p>}
              </div>
              <div>
                <h3 className="mb-2 text-sm font-bold text-[#2A0913]">Invitations</h3>
                {invitations.length ? invitations.map((invitation) => (
                  <div key={invitation.githubUsername} className="flex justify-between border-t border-[#F0E8DF] py-3 text-xs">
                    <span>@{invitation.githubUsername}</span>
                    <span className={invitation.acceptedAt ? 'text-emerald-700' : 'text-[#6B5A5F]'}>
                      {invitation.acceptedAt ? 'Accepted' : `Expires ${new Date(invitation.expiresAt).toLocaleDateString()}`}
                    </span>
                  </div>
                )) : <p className="text-xs text-[#6B5A5F]">No invitations yet.</p>}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
