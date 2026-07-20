# AI PPT MVP

项目使用手册见 [`docs/project-user-manual.md`](docs/project-user-manual.md)。

AI PPT MVP implements the product loop described in `AI-PPT-MVP-技术实现方案.md`:

```text
topic or uploaded material -> outline -> Deck JSON -> editor -> autosave -> PPTX/PDF export
```

## Requirements

- Node.js 18+
- Docker Desktop or compatible Docker runtime
- PowerPoint/WPS for release acceptance of exported PPTX files

## Environment

Copy `.env.example` to `.env` and fill the values. Local Docker defaults use:

```text
DATABASE_URL=postgresql://ppt:ppt@localhost:55432/ppt_pro
REDIS_URL=redis://localhost:46379
NEXTAUTH_URL=http://localhost:3000
INTERNAL_APP_URL=http://localhost:3000
RUNTIME_STORE=prisma
JOB_EXECUTION_MODE=queue
AI_PROVIDER=mock
```

Validate the effective environment before starting services:

```bash
npm run env:check
```

`AI_PROVIDER=mock` does not require `AI_BASE_URL`, `AI_API_KEY`, or `AI_MODEL`.
`AI_PROVIDER=openai-compatible` requires all three and is intended for release smoke testing.
`INTERNAL_APP_URL` is used by workers when rendering protected export preview URLs; Docker sets it to the app service URL automatically.

## Docker Compose

Start the full MVP stack:

```bash
docker compose up -d --build
```

This starts Postgres, Redis, MinIO, the Next.js app, and the worker. The app is available at `http://localhost:3000`.

## Local Source Setup

For source-level development, start only the shared infrastructure:

```bash
docker compose up -d postgres redis minio minio-create-bucket
```

Install dependencies and prepare the database:

```bash
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
```

Start the web app and worker in separate terminals:

```bash
npm run dev
npm run worker
```

## Test Commands

Run the regular gate:

```bash
npm run typecheck
npm run lint
npm run test
npm run test:integration
npm run test:export
npm run test:e2e
npm run build
```

Run infrastructure checks when Docker services are available:

```bash
npm run test:infra
```

This command enables the real-infrastructure test switch and uses the local Docker Compose defaults unless matching environment variables are already set.

Run the real AI provider smoke before release:

```bash
AI_PROVIDER=openai-compatible AI_BASE_URL=... AI_API_KEY=... AI_MODEL=... npm run test:ai-smoke
```

On Windows PowerShell, set those variables with `$env:AI_PROVIDER='openai-compatible'` style assignments before running the command.
The command performs a preflight check and exits with a clear message before any network call when the real AI configuration is missing.

Generate deterministic files for manual PowerPoint/WPS acceptance:

```bash
npm run acceptance:samples
```

The command writes a 10-page PPTX, PDF, and `manifest.json` under `artifacts/acceptance/<timestamp>/`.
It fails if the generated PPTX slide count or PDF page count does not match the Deck slide count.

Create a manual acceptance record from the latest generated sample:

```bash
npm run acceptance:record
```

Set `ACCEPTANCE_MANIFEST=...` to generate a record for a specific sample manifest.

## Release Acceptance

Use `docs/release-acceptance-checklist.md` for each release. Automated checks must include command output. Manual checks must record sample file, environment, executor, time, and conclusion.

Manual release checks still required:

- Open exported PPTX in PowerPoint without repair prompts.
- Open the same PPTX in WPS without repair prompts.
- Verify PDF page count and readability.
- Verify long Chinese text and uploaded-image layout.
- Run real AI provider success and failure smoke tests.
