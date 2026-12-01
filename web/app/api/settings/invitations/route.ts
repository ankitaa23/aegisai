import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';
import { getAllowedGitHubUsernames, isGitHubUsernameAllowed, normalizeGitHubUsername } from '@/lib/auth-access';
import { workspaceMemory } from '@/lib/workspace-memory';

const invitationSchema = z.object({
  githubUsername: z.string().trim().min(1).max(39).regex(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/),
});

async function getOwnerUsername() {
  const session = await auth();
  const username = session?.user?.githubUsername;
  const allowlist = getAllowedGitHubUsernames(process.env.AUTH_GITHUB_ALLOWED_USERS);
  if (!isGitHubUsernameAllowed(username, allowlist)) return null;
  return normalizeGitHubUsername(username ?? '');
}

export async function GET() {
  const owner = await getOwnerUsername();
  if (!owner) return NextResponse.json({ error: { message: 'Workspace owner access is required.' } }, { status: 403 });

  try {
    const [members, invitations] = await Promise.all([
      prisma.workspaceMember.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.workspaceInvitation.findMany({ orderBy: { createdAt: 'desc' } }),
    ]);
    return NextResponse.json({ data: { members, invitations } });
  } catch (error) {
    console.warn('PostgreSQL unavailable; returning in-memory workspace access records.', error);
    return NextResponse.json({
      data: {
        members: Array.from(workspaceMemory.members.values()),
        invitations: Array.from(workspaceMemory.invitations.values()),
      },
    });
  }
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerUsername();
  if (!owner) return NextResponse.json({ error: { message: 'Workspace owner access is required.' } }, { status: 403 });

  const parsed = invitationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { message: 'Enter a valid GitHub username.' } }, { status: 400 });
  }

  const githubUsername = normalizeGitHubUsername(parsed.data.githubUsername);
  if (isGitHubUsernameAllowed(githubUsername, getAllowedGitHubUsernames(process.env.AUTH_GITHUB_ALLOWED_USERS))) {
    return NextResponse.json({ error: { message: 'This account already has workspace access.' } }, { status: 409 });
  }

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  try {
    const invitation = await prisma.workspaceInvitation.upsert({
      where: { githubUsername },
      create: { id: randomUUID(), githubUsername, role: 'reviewer', createdBy: owner, expiresAt },
      update: { role: 'reviewer', createdBy: owner, createdAt: new Date(), expiresAt, acceptedAt: null },
    });
    return NextResponse.json({ data: invitation }, { status: 201 });
  } catch (error) {
    console.warn('PostgreSQL unavailable; recording invitation in memory.', error);
    const invitation = {
      id: randomUUID(),
      githubUsername,
      role: 'reviewer',
      createdBy: owner,
      createdAt: new Date(),
      expiresAt,
      acceptedAt: null,
    };
    workspaceMemory.invitations.set(githubUsername, invitation);
    return NextResponse.json({ data: invitation }, { status: 201 });
  }
}
