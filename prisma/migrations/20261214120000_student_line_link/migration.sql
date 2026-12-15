ALTER TABLE "Student"
  ADD COLUMN "lineUserId" TEXT,
  ADD COLUMN "lineLinkTokenHash" TEXT,
  ADD COLUMN "lineLinkExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Student_lineUserId_key" ON "Student"("lineUserId");
CREATE UNIQUE INDEX "Student_lineLinkTokenHash_key" ON "Student"("lineLinkTokenHash");
CREATE INDEX "Student_lineLinkExpiresAt_idx" ON "Student"("lineLinkExpiresAt");
