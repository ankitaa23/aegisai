import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { defaultWorkspaceSettings, workspaceMemory } from '@/lib/workspace-memory';

const settingsSchema = z.object({
  workspaceName: z.string().trim().min(1).max(100),
  ownerEmail: z.string().email().or(z.literal('')),
  maxRiskScore: z.number().int().min(0).max(100),
  disparateImpactThreshold: z.number().min(0.5).max(1),
  autoBlockDeployment: z.boolean(),
  requireAuditorSignoff: z.boolean(),
  emailAlerts: z.boolean(),
  artifactRetentionDays: z.number().int().min(1).max(3650),
});

export async function GET() {
  try {
    const settings = await prisma.workspaceSettings.findUnique({ where: { id: 'default' } });
    return NextResponse.json({ data: settings ?? defaultWorkspaceSettings });
  } catch (error) {
    console.warn('PostgreSQL unavailable; returning in-memory workspace settings.', error);
    return NextResponse.json({ data: workspaceMemory.settings });
  }
}

export async function PUT(request: NextRequest) {
  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: { message: 'Invalid workspace settings.', details: parsed.error.flatten().fieldErrors } },
      { status: 400 },
    );
  }

  try {
    const settings = await prisma.workspaceSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...parsed.data },
      update: parsed.data,
    });
    return NextResponse.json({ data: settings });
  } catch (error) {
    console.warn('PostgreSQL unavailable; saving workspace settings in memory.', error);
    workspaceMemory.settings = parsed.data;
    return NextResponse.json({ data: workspaceMemory.settings });
  }
}
