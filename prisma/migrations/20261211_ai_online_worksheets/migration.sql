-- Link approved AI-generated worksheets to regular assignments and persist student text answers.
ALTER TABLE "Assignment" ADD COLUMN "worksheetMaterialId" TEXT;
ALTER TABLE "Submission" ADD COLUMN "response" JSONB;

CREATE INDEX "Assignment_worksheetMaterialId_idx" ON "Assignment"("worksheetMaterialId");

ALTER TABLE "Assignment"
ADD CONSTRAINT "Assignment_worksheetMaterialId_fkey"
FOREIGN KEY ("worksheetMaterialId") REFERENCES "GeneratedMaterial"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
