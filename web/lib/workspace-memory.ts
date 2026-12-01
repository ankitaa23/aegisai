export interface WorkspaceSettingsValues {
  workspaceName: string;
  ownerEmail: string;
  maxRiskScore: number;
  disparateImpactThreshold: number;
  autoBlockDeployment: boolean;
  requireAuditorSignoff: boolean;
  emailAlerts: boolean;
  artifactRetentionDays: number;
}

export interface WorkspaceMemberValues {
  githubUsername: string;
  role: string;
  acceptedAt?: Date | null;
  expiresAt?: Date;
}

interface WorkspaceMemory {
  settings: WorkspaceSettingsValues;
  members: Map<string, { githubUsername: string; name: string | null; email: string | null; role: string }>;
  invitations: Map<string, WorkspaceMemberValues & {
    id: string;
    createdAt: Date;
    createdBy: string;
    acceptedAt: Date | null;
  }>;
}

const globalForWorkspace = globalThis as unknown as { aegisWorkspace?: WorkspaceMemory };

export const defaultWorkspaceSettings: WorkspaceSettingsValues = {
  workspaceName: 'AegisAI Workspace',
  ownerEmail: '',
  maxRiskScore: 55,
  disparateImpactThreshold: 0.8,
  autoBlockDeployment: true,
  requireAuditorSignoff: true,
  emailAlerts: true,
  artifactRetentionDays: 90,
};

export const workspaceMemory = globalForWorkspace.aegisWorkspace ?? {
  settings: { ...defaultWorkspaceSettings },
  members: new Map(),
  invitations: new Map(),
};

if (process.env.NODE_ENV !== 'production') {
  globalForWorkspace.aegisWorkspace = workspaceMemory;
}
