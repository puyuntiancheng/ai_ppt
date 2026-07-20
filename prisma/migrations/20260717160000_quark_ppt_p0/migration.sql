ALTER TABLE "Project"
ADD COLUMN "templateId" TEXT NOT NULL DEFAULT 'business-report',
ADD COLUMN "outlineJson" JSONB;

ALTER TABLE "Deck"
ADD COLUMN "pageSpecsJson" JSONB;

ALTER TABLE "DeckVersion"
ADD COLUMN "pageSpecsJson" JSONB;

ALTER TYPE "JobType" ADD VALUE 'GENERATE_SLIDE';
