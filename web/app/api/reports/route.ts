import { connection, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { dbStore } from '@/lib/store';

export async function GET() {
  await connection();
  try {
    const assessments = await prisma.assessment.findMany({
      where: { status: 'completed' },
      include: {
        aiSystem: { select: { name: true, domainContext: true } },
        findings: true,
        scores: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return NextResponse.json({
      data: assessments.map((assessment) => ({
        id: assessment.id,
        systemId: assessment.aiSystemId,
        systemName: assessment.aiSystem.name,
        domain: assessment.aiSystem.domainContext,
        status: assessment.status,
        riskScore: assessment.scores[0]?.overall ?? null,
        findingCount: assessment.findings.length,
        generatedAt: assessment.updatedAt,
      })),
    });
  } catch (databaseError) {
    console.warn('Unable to load reports from PostgreSQL; checking the local demo store.', databaseError);
  }

  try {
    const data = Array.from(dbStore.assessments.values())
      .filter((assessment) => assessment.status === 'completed')
      .map((assessment) => {
        const system = dbStore.systems.get(assessment.systemId);
        const findings = Array.from(dbStore.findings.values()).filter(
          (finding) => finding.assessmentId === assessment.id,
        );
        return {
          id: assessment.id,
          systemId: assessment.systemId,
          systemName: system?.name ?? 'Unknown system',
          domain: system?.domainContext ?? 'Unknown domain',
          status: assessment.status,
          riskScore: assessment.overallScore ?? null,
          findingCount: findings.length,
          generatedAt: assessment.updatedAt,
        };
      })
      .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
    return NextResponse.json({ data });
  } catch (error) {
    console.error('Unable to load reports.', error);
    return NextResponse.json({ error: { message: 'Unable to load audit reports.' } }, { status: 500 });
  }
}
