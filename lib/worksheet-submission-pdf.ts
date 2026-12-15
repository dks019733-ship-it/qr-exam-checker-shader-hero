import { prisma } from "@/lib/prisma";
import { uploadDrivePdfSnapshot, deleteDriveFile, ensureTeacherSubmissionFolder } from "@/lib/google-drive-storage";
import { createWorksheetPdfBytes, type WorksheetPdfRenderInput } from "@/lib/worksheet-pdf-renderer";

type SnapshotInput = WorksheetPdfRenderInput & {
  submissionId: string;
  revisionId: string;
  ownerId: string;
};

function classFolders(value: string) {
  const name = value.trim();
  const slash = name.match(/^(.+?)\s*[/|]\s*(.+)$/);
  const room = name.match(/^(.+?)\s+ห้อง\s*(.+)$/i);
  if (slash) return {
    gradeLevel: slash[1].trim(),
    roomName: "ห้อง " + slash[2].replace(/^ห้อง\s*/i, "").trim(),
  };
  if (room) return { gradeLevel: room[1].trim(), roomName: "ห้อง " + room[2].trim() };
  return { gradeLevel: name, roomName: "ห้องทั่วไป" };
}

function safeFilePart(value: string) {
  return value.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, "-").slice(0, 48);
}

/**
 * PostgreSQL is the source of truth. PDF generation is a recoverable side
 * effect: failure never rolls back a student's saved answer.
 */
export async function generateWorksheetSubmissionPdf(input: SnapshotInput) {
  const claimed = await prisma.submissionRevision.updateMany({
    where: {
      id: input.revisionId,
      submissionId: input.submissionId,
      revision: input.revision,
      pdfStatus: { in: ["PENDING", "FAILED"] },
    },
    data: {
      pdfStatus: "PROCESSING",
      pdfAttemptedAt: new Date(),
      pdfError: null,
    },
  });

  if (claimed.count !== 1) {
    const current = await prisma.submissionRevision.findUnique({
      where: { id: input.revisionId },
      select: {
        pdfStatus: true,
        files: {
          where: { kind: "WORKSHEET_PDF" },
          orderBy: { revision: "desc" },
          take: 1,
          select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true },
        },
      },
    });
    return { status: current?.pdfStatus ?? "FAILED", file: current?.files[0] ?? null };
  }

  let uploadedDriveFileId = "";
  try {
    // Keep the submission-level status in sync with its current revision. The
    // revision row remains authoritative for historical snapshots; this field
    // drives the student's current assignment status and retry indicator.
    await prisma.submission.updateMany({
      where: {
        id: input.submissionId,
        worksheetPdfRevision: input.revision,
      },
      data: {
        worksheetPdfStatus: "PROCESSING",
        worksheetPdfAttemptedAt: new Date(),
        worksheetPdfError: null,
      },
    });

    const folders = classFolders(input.classroomName);
    const destination = await ensureTeacherSubmissionFolder(
      input.ownerId,
      input.subjectCode,
      folders.gradeLevel,
      folders.roomName,
      input.rollNo,
    );
    const baseName = [
      "ใบงาน",
      safeFilePart(input.materialTitle),
      "ครั้งที่-" + input.revision,
      "เลขที่-" + safeFilePart(input.rollNo),
      safeFilePart(input.studentName),
    ].filter(Boolean).join("-");
    const fileName = baseName.slice(0, 150) + ".pdf";
    const pdfBytes = await createWorksheetPdfBytes(input);
    const uploaded = await uploadDrivePdfSnapshot(
      input.ownerId,
      destination.folderId,
      fileName,
      pdfBytes,
    );
    uploadedDriveFileId = uploaded.driveFileId;

    const file = await prisma.$transaction(async (tx) => {
      const savedFile = await tx.submissionFile.create({
        data: {
          submissionId: input.submissionId,
          submissionRevisionId: input.revisionId,
          objectKey: null,
          driveFileId: uploaded.driveFileId,
          fileName,
          contentType: "application/pdf",
          sizeBytes: uploaded.sizeBytes,
          kind: "WORKSHEET_PDF",
          revision: input.revision,
        },
        select: { id: true, fileName: true, contentType: true, sizeBytes: true, kind: true, revision: true },
      });
      await tx.submissionRevision.updateMany({
        where: { id: input.revisionId, submissionId: input.submissionId, revision: input.revision },
        data: { pdfStatus: "READY", pdfError: null },
      });
      await tx.submission.updateMany({
        where: { id: input.submissionId, worksheetPdfRevision: input.revision },
        data: { worksheetPdfStatus: "READY", worksheetPdfError: null },
      });
      return savedFile;
    });
    return { status: "READY", file };
  } catch (error) {
    if (uploadedDriveFileId) {
      await deleteDriveFile(input.ownerId, uploadedDriveFileId).catch((cleanup) =>
        console.error("[WorksheetPdf] uploaded PDF cleanup failed:", cleanup),
      );
    }
    const code = error instanceof Error ? error.message : "WORKSHEET_PDF_GENERATION_FAILED";
    await prisma.submissionRevision.updateMany({
      where: { id: input.revisionId, submissionId: input.submissionId, revision: input.revision, pdfStatus: "PROCESSING" },
      data: { pdfStatus: "FAILED", pdfError: code.slice(0, 120) },
    });
    await prisma.submission.updateMany({
      where: {
        id: input.submissionId,
        worksheetPdfRevision: input.revision,
        worksheetPdfStatus: "PROCESSING",
      },
      data: {
        worksheetPdfStatus: "FAILED",
        worksheetPdfError: code.slice(0, 120),
      },
    });
    console.error("[WorksheetPdf] snapshot generation failed; student response remains saved:", error);
    return { status: "FAILED", file: null };
  }
}
