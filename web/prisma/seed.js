async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const { readFile } = await import('node:fs/promises');
  const path = await import('node:path');
  const prisma = new PrismaClient();

  try {
  const catalogFiles = [
    'nist_ai_rmf.json',
    'iso_42001.json',
    'owasp_llm.json',
    'mitre_atlas.json',
  ];

  for (const filename of catalogFiles) {
    const catalogPath = path.join(process.cwd(), 'data', 'controls', filename);
    const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
    if (
      typeof catalog.framework !== 'string' ||
      typeof catalog.catalogVersion !== 'string' ||
      !Array.isArray(catalog.controls)
    ) {
      throw new Error(`Invalid control catalog format: ${filename}`);
    }

    for (const control of catalog.controls) {
      if (
        typeof control.controlId !== 'string' ||
        control.framework !== catalog.framework ||
        typeof control.title !== 'string' ||
        typeof control.description !== 'string' ||
        typeof control.category !== 'string' ||
        !Array.isArray(control.tags)
      ) {
        throw new Error(`Invalid control in catalog: ${filename}`);
      }

      const data = {
        title: control.title,
        description: control.description,
        category: control.category,
        tags: control.tags,
        catalogVersion: catalog.catalogVersion,
        verificationNote: control.todoVerify ?? null,
      };
      await prisma.control.upsert({
        where: {
          framework_controlId: {
            framework: control.framework,
            controlId: control.controlId,
          },
        },
        update: data,
        create: {
          framework: control.framework,
          controlId: control.controlId,
          ...data,
        },
      });
    }
  }

  const existingSystem = await prisma.aiSystem.findFirst({
    where: { name: 'HR Recruitment AI' },
  });

  const system =
    existingSystem ??
    (await prisma.aiSystem.create({
      data: {
        name: 'HR Recruitment AI',
        description: 'Applicant screening assistant for early-stage recruitment triage.',
        purpose: 'Screen candidate resumes and rank them for recruiter review.',
        intendedUse: 'Assist recruiters in initial applicant review and shortlist planning.',
        modelType: 'llm_app',
        riskTier: 'high',
        domainContext: 'hiring',
        sensitiveAttributes: ['gender', 'age', 'ethnicity'],
        owner: 'talent-ops',
        llmConfig: {
          endpointUrl: 'https://api.example.com/v1/chat',
          authHeaderName: 'Authorization',
          authHeaderValue: 'Bearer demo-secret',
          systemPrompt: 'You are an HR screening assistant. Provide structured candidate summaries.',
          description: 'Used for resume triage in the hiring pipeline.',
        },
      },
    }));

  const existingAssessment = await prisma.assessment.findUnique({
    where: { id: 'hr-recruitment-assessment' },
  });

  const assessment =
    existingAssessment ??
    (await prisma.assessment.create({
      data: {
        id: 'hr-recruitment-assessment',
        aiSystemId: system.id,
        status: 'intake_complete',
        runDataRisk: true,
        runSecurity: true,
        runGovernance: true,
      },
    }));

  await prisma.artifact.upsert({
    where: { id: 'hr-recruitment-dataset' },
    update: {},
    create: {
      id: 'hr-recruitment-dataset',
      assessmentId: assessment.id,
      kind: 'dataset',
      filename: 'resume-data.csv',
      mime: 'text/csv',
      size: 2048,
      storageKey: 'seed/resume-data.csv',
    },
  });

  await prisma.artifact.upsert({
    where: { id: 'hr-recruitment-llm-config' },
    update: {},
    create: {
      id: 'hr-recruitment-llm-config',
      assessmentId: assessment.id,
      kind: 'llm_config',
      filename: 'llm-config.json',
      mime: 'application/json',
      size: 2048,
      storageKey: 'seed/llm-config.json',
    },
  });

  console.log('Seeded governance control catalogs and HR Recruitment AI example');
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
