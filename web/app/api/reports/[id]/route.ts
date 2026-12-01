import PDFDocument from 'pdfkit';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { dbStore } from '@/lib/store';

type ReportData = {
  id: string;
  status: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  aiSystem: { name: string; domainContext: string; modelType: string; riskTier: string | null };
  findings: Array<{
    module: string;
    domain: string;
    checkId: string;
    title: string;
    description: string;
    severity: string;
    recommendation: string;
    status: string;
    evidence: unknown;
  }>;
  scores: Array<{ overall: number; domains: unknown; createdAt: Date | string }>;
};

async function loadReport(id: string): Promise<ReportData | null> {
  try {
    const assessment = await prisma.assessment.findUnique({
      where: { id },
      include: {
        aiSystem: { select: { name: true, domainContext: true, modelType: true, riskTier: true } },
        findings: true,
        scores: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (assessment) {
      return {
        id: assessment.id,
        status: assessment.status,
        createdAt: assessment.createdAt,
        updatedAt: assessment.updatedAt,
        aiSystem: assessment.aiSystem,
        findings: assessment.findings,
        scores: assessment.scores,
      };
    }
    return null;
  } catch (error) {
    console.warn('Unable to load report from PostgreSQL; checking the local demo store.', error);
  }

  const assessment = dbStore.assessments.get(id);
  if (!assessment) return null;
  const system = dbStore.systems.get(assessment.systemId);
  if (!system) return null;
  return {
    id: assessment.id,
    status: assessment.status,
    createdAt: assessment.createdAt,
    updatedAt: assessment.updatedAt,
    aiSystem: {
      name: system.name,
      domainContext: system.domainContext,
      modelType: system.modelType,
      riskTier: system.riskTier,
    },
    findings: Array.from(dbStore.findings.values()).filter((finding) => finding.assessmentId === id),
    scores: [],
  };
}

function safeFilename(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'assessment';
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await loadReport(id);
  if (!report) {
    return NextResponse.json({ error: { message: 'Assessment report not found.' } }, { status: 404 });
  }
  if (report.status !== 'completed') {
    return NextResponse.json(
      { error: { message: 'A report is available only after the assessment is completed.' } },
      { status: 409 },
    );
  }

  const format = request.nextUrl.searchParams.get('format') ?? 'json';
  const fileStem = safeFilename(report.aiSystem.name);
  if (format === 'json') {
    return new NextResponse(JSON.stringify(report, null, 2), {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileStem}_audit_report.json"`,
      },
    });
  }
  if (format !== 'pdf') {
    return NextResponse.json({ error: { message: 'Format must be pdf or json.' } }, { status: 400 });
  }

  try {
    const document = new PDFDocument({ margin: 48, info: { Title: `${report.aiSystem.name} Audit Report` } });
    const chunks: Buffer[] = [];
    const buffer = new Promise<Buffer>((resolve, reject) => {
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
    });

    document.fontSize(20).text(`${report.aiSystem.name} Audit Report`);
    document.moveDown();
    document.fontSize(11).text(`Assessment ID: ${report.id}`);
    document.text(`Status: ${report.status}`);
    document.text(`Domain: ${report.aiSystem.domainContext}`);
    document.text(`Model type: ${report.aiSystem.modelType}`);
    document.text(`Risk tier: ${report.aiSystem.riskTier ?? 'Not classified'}`);
    document.text(`Generated: ${new Date(report.updatedAt).toISOString()}`);
    if (report.scores[0]) document.text(`Overall risk score: ${report.scores[0].overall}/100`);
    document.moveDown().fontSize(15).text('Findings');
    document.moveDown(0.5).fontSize(10);

    if (report.findings.length === 0) {
      document.text('No findings were recorded for this assessment.');
    } else {
      for (const finding of report.findings) {
        document.font('Helvetica-Bold').text(`${finding.severity.toUpperCase()} · ${finding.checkId} · ${finding.title}`);
        document.font('Helvetica').text(`${finding.module} / ${finding.domain} · ${finding.status}`);
        document.text(finding.description);
        document.text(`Recommendation: ${finding.recommendation}`);
        document.moveDown();
      }
    }
    document.end();

    return new NextResponse(new Uint8Array(await buffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${fileStem}_audit_report.pdf"`,
      },
    });
  } catch (error) {
    console.error('Unable to generate audit PDF.', error);
    return NextResponse.json({ error: { message: 'Unable to generate the PDF report.' } }, { status: 500 });
  }
}
