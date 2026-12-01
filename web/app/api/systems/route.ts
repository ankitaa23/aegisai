import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { suggestRiskTier } from '@/lib/riskHelper';
import {
  artifactKindEnum,
  maskLlmConfig,
  modelTypeEnum,
  riskTierEnum,
} from '@/lib/m1-validation';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  getAuthenticatedUser,
  ownedSystemWhere,
  unauthorizedResponse,
} from '@/lib/authz';

const createSystemApiSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().optional(),
  purpose: z.string().min(10),
  intendedUse: z.string().min(10),
  modelType: modelTypeEnum,
  domainContext: z.string().min(2),
  sensitiveAttributes: z.array(z.string()).default([]),
  riskTier: riskTierEnum.optional(),
  owner: z.string().min(2),
  llmConfig: z
    .object({
      endpointUrl: z.string().url(),
      authHeaderName: z.string().optional(),
      authHeaderValue: z.string().optional(),
      systemPrompt: z.string().min(10),
      description: z.string().optional(),
    })
    .optional(),
  assessmentScope: z
    .object({
      runDataRisk: z.boolean().default(true),
      runSecurity: z.boolean().default(true),
      runGovernance: z.boolean().default(true),
    })
    .optional(),
  artifacts: z
    .array(
      z.object({
        kind: artifactKindEnum,
        filename: z.string(),
        mime: z.string(),
        size: z.number(),
        storageKey: z.string().optional(),
      })
    )
    .optional(),
}).strict();

function sanitizeSystem<
  T extends { llmConfig?: unknown; createdByUserId?: string | null },
>(system: T) {
  const { createdByUserId: _createdByUserId, ...publicSystem } = system;
  void _createdByUserId;
  return {
    ...publicSystem,
    llmConfig: system.llmConfig ? maskLlmConfig(system.llmConfig) : undefined,
  };
}

export async function GET(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search')?.toLowerCase().trim() || '';
    const riskTier = searchParams.get('riskTier') || '';
    const modelType = searchParams.get('modelType') || '';

    let list = await prisma.aiSystem.findMany({
      where: ownedSystemWhere(user.id),
      orderBy: { createdAt: 'desc' },
    });
    if (search) {
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.description?.toLowerCase().includes(search) ||
          s.domainContext.toLowerCase().includes(search) ||
          s.owner.toLowerCase().includes(search)
      );
    }
    if (riskTier && riskTier !== 'all') {
      list = list.filter((s) => s.riskTier === riskTier);
    }
    if (modelType && modelType !== 'all') {
      list = list.filter((s) => s.modelType === modelType);
    }
    return NextResponse.json({ data: list.map(sanitizeSystem) });
  } catch (error) {
    console.error('Error fetching systems:', error);
    return NextResponse.json(
      { error: { message: 'Failed to retrieve AI systems.' } },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser();
  if (!user) return unauthorizedResponse();

  try {
    const body = await request.json();
    const parsed = createSystemApiSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Validation failed',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const suggestion = suggestRiskTier(data.domainContext, data.modelType);
    const riskTier = data.riskTier || suggestion.suggestedTier;
    const llmConfig: Prisma.InputJsonObject | undefined = data.llmConfig
      ? {
          endpointUrl: data.llmConfig.endpointUrl,
          systemPrompt: data.llmConfig.systemPrompt,
          ...(data.llmConfig.authHeaderName !== undefined && {
            authHeaderName: data.llmConfig.authHeaderName,
          }),
          ...(data.llmConfig.authHeaderValue !== undefined && {
            authHeaderValue: data.llmConfig.authHeaderValue,
          }),
          ...(data.llmConfig.description !== undefined && {
            description: data.llmConfig.description,
          }),
        }
      : undefined;

    const createdDbSystem = await prisma.aiSystem.create({
      data: {
        createdByUserId: user.id,
        name: data.name,
        description: data.description || '',
        purpose: data.purpose,
        intendedUse: data.intendedUse,
        modelType: data.modelType,
        domainContext: data.domainContext,
        sensitiveAttributes: data.sensitiveAttributes,
        riskTier,
        owner: data.owner,
        llmConfig,
        assessments: data.assessmentScope
          ? {
              create: {
                status: data.artifacts?.length ? 'intake_complete' : 'draft',
                runDataRisk: data.assessmentScope.runDataRisk,
                runSecurity: data.assessmentScope.runSecurity,
                runGovernance: data.assessmentScope.runGovernance,
                artifacts: data.artifacts?.length
                  ? {
                      create: data.artifacts.map((artifact) => ({
                        kind: artifact.kind,
                        filename: artifact.filename,
                        mime: artifact.mime,
                        size: artifact.size,
                        storageKey: artifact.storageKey || `uploads/${artifact.filename}`,
                      })),
                    }
                  : undefined,
              },
            }
          : undefined,
      },
      include: { assessments: { include: { artifacts: true } } },
    });
    return NextResponse.json(
      { data: sanitizeSystem(createdDbSystem) },
      { status: 201 }
    );
  } catch (error) {
    console.error('Error creating AI system:', error);
    return NextResponse.json(
      { error: { message: 'Unable to create AI system.' } },
      { status: 503 }
    );
  }
}
