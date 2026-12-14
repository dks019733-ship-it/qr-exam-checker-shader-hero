ALTER TABLE "Student"
  ADD COLUMN "lineUserId" TEXT,
  ADD COLUMN "lineLinkTokenHash" TEXT,
  ADD COLUMN "lineLinkExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Student_lineUserId_key" ON "Student"("lineUserId");
CREATE INDEX "Student_lineLinkExpiresAt_idx" ON "Student"("lineLinkExpiresAt");
