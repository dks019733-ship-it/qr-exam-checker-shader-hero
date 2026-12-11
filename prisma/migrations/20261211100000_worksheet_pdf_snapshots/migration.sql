CREATE TYPE "WorksheetPdfStatus" AS ENUM (
  'NOT_REQUIRED',
  'PENDING',
  'PROCESSING',
  'READY',
  'FAILED'
);

CREATE TYPE "SubmissionFileKind" AS ENUM (
  'UPLOAD',
  'WORKSHEET_PDF'
);

ALTER TABLE "Submission"
  ADD COLUMN "worksheetPdfStatus" "WorksheetPdfStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "worksheetPdfRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "worksheetPdfAttemptedAt" TIMESTAMP(3),
  ADD COLUMN "worksheetPdfError" VARCHAR(120);

ALTER TABLE "SubmissionFile"
  ADD COLUMN "kind" "SubmissionFileKind" NOT NULL DEFAULT 'UPLOAD',
  ADD COLUMN "revision" INTEGER;

CREATE INDEX "SubmissionFile_submissionId_kind_revision_idx"
  ON "SubmissionFile"("submissionId", "kind", "revision");
