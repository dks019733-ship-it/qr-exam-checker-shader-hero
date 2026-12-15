CREATE TABLE "SubmissionRevision" (
  "id" TEXT NOT NULL,
  "submissionId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "response" JSONB NOT NULL,
  "content" JSONB NOT NULL,
  "studentName" TEXT NOT NULL,
  "studentNo" TEXT NOT NULL,
  "rollNo" TEXT NOT NULL,
  "classroomName" TEXT NOT NULL,
  "subjectCode" TEXT NOT NULL,
  "subjectName" TEXT NOT NULL,
  "materialTitle" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL,
  "pdfStatus" "WorksheetPdfStatus" NOT NULL DEFAULT 'PENDING',
  "pdfAttemptedAt" TIMESTAMP(3),
  "pdfError" VARCHAR(120),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SubmissionRevision_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SubmissionFile"
  ADD COLUMN "submissionRevisionId" TEXT;

CREATE UNIQUE INDEX "SubmissionRevision_submissionId_revision_key"
  ON "SubmissionRevision"("submissionId", "revision");
CREATE INDEX "SubmissionRevision_submissionId_submittedAt_idx"
  ON "SubmissionRevision"("submissionId", "submittedAt");
CREATE INDEX "SubmissionFile_submissionRevisionId_idx"
  ON "SubmissionFile"("submissionRevisionId");

ALTER TABLE "SubmissionRevision"
  ADD CONSTRAINT "SubmissionRevision_submissionId_fkey"
  FOREIGN KEY ("submissionId") REFERENCES "Submission"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Revision responses contain student PII and must not be exposed through the Supabase Data API.
ALTER TABLE "SubmissionRevision" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "SubmissionFile"
  ADD CONSTRAINT "SubmissionFile_submissionRevisionId_fkey"
  FOREIGN KEY ("submissionRevisionId") REFERENCES "SubmissionRevision"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Preserve any worksheet responses already created before this revision-history migration.
INSERT INTO "SubmissionRevision" (
  "id", "submissionId", "revision", "response", "content",
  "studentName", "studentNo", "rollNo", "classroomName",
  "subjectCode", "subjectName", "materialTitle", "topic",
  "submittedAt", "pdfStatus", "createdAt"
)
SELECT
  md5('worksheet-submission-revision:' || s."id" || ':' || GREATEST(s."worksheetPdfRevision", 1)),
  s."id",
  GREATEST(s."worksheetPdfRevision", 1),
  s."response",
  gm."content",
  st."name",
  st."studentNo",
  st."rollNo",
  c."name",
  subj."code",
  subj."name",
  gm."title",
  gm."topic",
  s."submittedAt",
  CASE WHEN s."worksheetPdfStatus" = 'NOT_REQUIRED' THEN 'PENDING'::"WorksheetPdfStatus" ELSE s."worksheetPdfStatus" END,
  CURRENT_TIMESTAMP
FROM "Submission" s
JOIN "Assignment" a ON a."id" = s."assignmentId"
JOIN "Student" st ON st."id" = s."studentId"
JOIN "Class" c ON c."id" = a."classId"
JOIN "TeachingAssignment" ta ON ta."id" = a."teachingAssignmentId"
JOIN "Subject" subj ON subj."id" = ta."subjectId"
JOIN "GeneratedMaterial" gm ON gm."id" = a."worksheetMaterialId"
WHERE a."worksheetMaterialId" IS NOT NULL
  AND s."response" IS NOT NULL
ON CONFLICT ("submissionId", "revision") DO NOTHING;

UPDATE "SubmissionFile" sf
SET "submissionRevisionId" = sr."id"
FROM "SubmissionRevision" sr
WHERE sf."submissionId" = sr."submissionId"
  AND sf."kind" = 'WORKSHEET_PDF'
  AND sf."revision" = sr."revision"
  AND sf."submissionRevisionId" IS NULL;

UPDATE "Submission" s
SET
  "worksheetPdfRevision" = sr."revision",
  "worksheetPdfStatus" = sr."pdfStatus",
  "worksheetPdfAttemptedAt" = sr."pdfAttemptedAt",
  "worksheetPdfError" = sr."pdfError"
FROM "SubmissionRevision" sr
WHERE sr."submissionId" = s."id"
  AND sr."revision" = GREATEST(s."worksheetPdfRevision", 1);
