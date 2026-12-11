import { prisma } from "@/lib/prisma";
import { createDocx, type DocxParagraph } from "@/lib/docx";
import { createDrivePdfSnapshotFromDocx, deleteDriveFile, ensureTeacherSubmissionFolder } from "@/lib/google-drive-storage";

type WorksheetSection = {
  heading?: string;
  body?: string;
  items?: unknown[];
  responseLines?: number;
};
type WorksheetContent = {
  instructions?: string;
  sections?: WorksheetSection[];
};
type SnapshotInput = {
  submissionId: string;
  assignmentId: string;
  studentId: string;
  ownerId: string;
  revision: number;
  studentName: string;
  studentNo: string;
  rollNo: string;
  classroomName: string;
  subjectCode: string;
  subjectName: string;
  materialTitle: string;
  topic: string;
  content: WorksheetContent;
  answers: Record<string, string>;
  submittedAt: Date;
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

function buildParagraphs(input: SnapshotInput): DocxParagraph[] {
  const paragraphs: DocxParagraph[] = [
    { text: "ใบงานออนไลน์", bold: true, align: "center", fontSize: 22, spaceAfter: 0 },
    { text: input.materialTitle, bold: true, align: "center", fontSize: 18, spaceAfter: 40 },
    { text: "เรื่อง " + input.topic, align: "center", fontSize: 16, spaceAfter: 160 },
    { text: "ชื่อ-นามสกุล " + input.studentName + "   ชั้น " + input.classroomName + "   เลขที่ " + input.rollNo, fontSize: 16, spaceAfter: 40 },
    { text: "รหัสนักเรียน " + input.studentNo + "   รายวิชา " + input.subjectCode + " · " + input.subjectName, fontSize: 16, spaceAfter: 40 },
    { text: "ส่งเมื่อ " + input.submittedAt.toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }) + "   ฉบับที่ " + input.revision, fontSize: 14, spaceAfter: 180 },
  ];

  if (input.content.instructions?.trim()) {
    paragraphs.push({ text: "คำชี้แจง " + input.content.instructions.trim(), bold: true, fontSize: 16, spaceAfter: 160 });
  }

  for (const [sectionIndex, section] of (input.content.sections || []).entries()) {
    paragraphs.push({
      text: section.heading?.trim() || "ตอนที่ " + (sectionIndex + 1),
      bold: true,
      fontSize: 18,
      spaceBefore: 120,
      spaceAfter: 60,
      keepNext: true,
    });
    if (section.body?.trim()) {
      paragraphs.push({ text: section.body.trim(), fontSize: 16, spaceAfter: 100 });
    }
    for (const [itemIndex, rawPrompt] of (section.items || []).entries()) {
      const prompt = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
      if (!prompt) continue;
      const key = sectionIndex + "_" + itemIndex;
      paragraphs.push({
        text: (itemIndex + 1) + ". " + prompt,
        bold: true,
        fontSize: 16,
        keepNext: true,
        spaceBefore: 60,
        spaceAfter: 30,
      });
      paragraphs.push({
        text: input.answers[key] || "—",
        fontSize: 16,
        lineSpacing: 1.15,
        spaceAfter: 120,
      });
    }
  }

  return paragraphs.map((paragraph) => ({
    ...paragraph,
    fontFamily: "TH SarabunPSK",
    fontSize: paragraph.fontSize ?? 16,
    lineSpacing: paragraph.lineSpacing ?? 1,
    spaceBefore: paragraph.spaceBefore ?? 0,
    spaceAfter: paragraph.spaceAfter ?? 0,
  }));
}

/**
 * The answer is already committed to PostgreSQL before this function is called.
 * A Drive failure only changes the snapshot status; it never rolls back the answer.
 */
export async function generateWorksheetSubmissionPdf(input: SnapshotInput) {
  const claimed = await prisma.submission.updateMany({
    where: {
      id: input.submissionId,
      assignmentId: input.assignmentId,
      studentId: input.studentId,
      status: "SUBMITTED",
      worksheetPdfRevision: input.revision,
      worksheetPdfStatus: { in: ["PENDING", "FAILED"] },
    },
    data: {
      worksheetPdfStatus: "PROCESSING",
      worksheetPdfAttemptedAt: new Date(),
      worksheetPdfError: null,
    },
  });

  if (claimed.count !== 1) {
    const current = await prisma.submission.findUnique({
      where: { id: input.submissionId },
      select: { worksheetPdfStatus: true },
    });
    return { status: current?.worksheetPdfStatus ?? "FAILED", file: null };
  }

  let uploadedDriveFileId = "";
  try {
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
    const docx = createDocx(buildParagraphs(input), { margin: 1440 });
    const uploaded = await createDrivePdfSnapshotFromDocx(
      input.ownerId,
      destination.folderId,
      fileName,
      new Uint8Array(docx),
    );
    uploadedDriveFileId = uploaded.driveFileId;

    const file = await prisma.$transaction(async (tx) => {
      const savedFile = await tx.submissionFile.create({
        data: {
          submissionId: input.submissionId,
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
