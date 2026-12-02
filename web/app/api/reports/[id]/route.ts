import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { dbStore } from '@/lib/store';
import {
  getAuthenticatedUser,
  isMemoryAssessmentOwned,
  ownedAssessmentWhere,
  unauthorizedResponse,
} from '@/lib/authz';

interface ReportData {
  id: string;
  status: string;
  createdAt: Date | string;
  updatedAt: Date | string;
  aiSystem: {
    name: string;
    domainContext: string;
    modelType: string;
    riskTier: string | null;
  };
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
}

function safeFilename(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'assessment';
}

function pdfText(value: string) {
  return value
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapPdfLine(value: string) {
  const words = value.replace(/[^\x20-\x7E]/g, '?').split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    if (line && `${line} ${word}`.length > 88) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function createPdf(lines: string[]) {
  const linesPerPage = 48;
  const pages = Array.from({ length: Math.max(1, Math.ceil(lines.length / linesPerPage)) }, (_, i) =>
    lines.slice(i * linesPerPage, (i + 1) * linesPerPage),
  );
  const objects: string[] = [];
  const pageObjectIds = pages.map((_, index) => 4 + index * 2);
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  pages.forEach((pageLines, index) => {
    const pageId = pageObjectIds[index];
    const contentId = pageId + 1;
    const text = [
      'BT',
      '/F1 10 Tf',
      '50 790 Td',
      '14 TL',
      ...pageLines.map((line) => `(${pdfText(line)}) Tj T*`),
      'ET',
    ].join('\n');
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(text, 'ascii')} >>\nstream\n${text}\nendstream`;
  });

  const chunks = [Buffer.from('%PDF-1.4\n', 'ascii')];
  const offsets = [0];
  let offset = chunks[0].length;
  for (let id = 1; id < objects.length; id += 1) {
    const object = Buffer.from(`${id} 0 obj\n${objects[id]}\nendobj\n`, 'ascii');
    offsets[id] = offset;
    chunks.push(object);
    offset += object.length;
  }
  const xrefOffset = offset;
  const xref = [
    `xref\n0 ${objects.length}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((value) => `${String(value).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  ].join('');
  chunks.push(Buffer.from(xref, 'ascii'));
  return Buffer.concat(chunks);
}

function reportPdfLines(report: ReportData) {
  const lines = [
    `${report.aiSystem.name} Audit Report`,
    `Assessment ID: ${report.id}`,
    `Status: ${report.status}`,
    `Domain: ${report.aiSystem.domainContext}`,
    `Model type: ${report.aiSystem.modelType}`,
    `Risk tier: ${report.aiSystem.riskTier ?? 'Not classified'}`,
    `Generated: ${new Date(report.updatedAt).toISOString()}`,
  ];
  if (report.scores[0]) lines.push(`Overall risk score: ${report.scores[0].overall}/100`);
  lines.push('', 'Findings');
  if (report.findings.length === 0) lines.push('No findings were recorded for this assessment.');
  for (const finding of report.findings) {
    lines.push(
      '',
      `${finding.severity.toUpperCase()} - ${finding.checkId} - ${finding.title}`,
      `${finding.module} / ${finding.domain} - ${finding.status}`,
      finding.description,
      `Recommendation: ${finding.recommendation}`,
    );
  }
  return lines.flatMap(wrapPdfLine);
}

async function loadReport(userId: string, id: string): Promise<ReportData | null> {
  const assessment = await prisma.assessment.findFirst({
    where: ownedAssessmentWhere(userId, id),
    include: {
      aiSystem: { select: { name: true, domainContext: true, modelType: true, riskTier: true } },
      findings: true,
      scores: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!assessment) return null;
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

function loadMemoryReport(userId: string, id: string): ReportData | null {
  const assessment = dbStore.assessments.get(id);
  if (
    !assessment ||
    assessment.status !== 'completed' ||
    !isMemoryAssessmentOwned(userId, assessment.id)
  ) {
    return null;
  }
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
      riskTier: system.riskTier ?? null,
    },
    findings: Array.from(dbStore.findings.values()).filter(
      (finding) => finding.assessmentId === assessment.id,
    ),
    scores: [],
  };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getAuthenticatedUser();
  if (!user) return unauthorizedResponse();

  const { id } = await params;
  let report: ReportData | null;
  try {
    report = await loadReport(user.id, id);
  } catch (error) {
    console.warn('Unable to load report from PostgreSQL; checking owned local records.', error);
    report = loadMemoryReport(user.id, id);
  }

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

  const pdf = createPdf(reportPdfLines(report));
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${fileStem}_audit_report.pdf"`,
    },
  });
}
