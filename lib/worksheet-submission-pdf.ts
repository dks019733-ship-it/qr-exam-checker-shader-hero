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
}function classFolders(value: string) {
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

function wrapThaiText(text: string, font: PDFFont, fontSize: number, maxWidth: number) {
  const Segmenter = (Intl as unknown as {
    Segmenter?: new (locale: string, options: { granularity: "word" }) => {
      segment: (value: string) => Iterable<{ segment: string }>;
    };
  }).Segmenter;
  const tokens = Segmenter
    ? Array.from(new Segmenter("th", { granularity: "word" }).segment(text), (part) => part.segment)
    : Array.from(text);
  const lines: string[] = [];
  let line = "";

  const appendToken = (token: string) => {
    let remaining = token;
    while (remaining) {
      let candidate = line + remaining;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        line = candidate;
        return;
      }
      if (line.trim()) {
        lines.push(line.trimEnd());
        line = "";
        remaining = remaining.trimStart();
        continue;
      }
      const chars = Array.from(remaining);
      let fitting = "";
      while (chars.length) {
        const next = fitting + chars[0];
        if (font.widthOfTextAtSize(next, fontSize) > maxWidth && fitting) break;
        fitting = next;
        chars.shift();
      }
      if (!fitting) fitting = chars.shift() ?? "";
      lines.push(fitting);
      remaining = chars.join("");
    }
  };

  for (const token of tokens) appendToken(token);
  if (line.trim()) lines.push(line.trimEnd());
  return lines.length ? lines : [""];
}

function drawWorksheetPdf(input: SnapshotInput, pdf: PDFDocument, regular: PDFFont, bold: PDFFont) {
  const pages: PDFPage[] = [];
  let page = pdf.addPage(PageSizes.A4);
  pages.push(page);
  const width = page.getWidth();
  const contentWidth = width - PAGE_MARGIN * 2;
  let y = page.getHeight() - PAGE_MARGIN - 20;

  const newPage = () => {
    page = pdf.addPage(PageSizes.A4);
    pages.push(page);
    y = page.getHeight() - PAGE_MARGIN - BODY_SIZE;
  };

  const paragraph = (value: string, options: {
    bold?: boolean;
    size?: number;
    align?: "left" | "center";
    before?: number;
    after?: number;
    indent?: number;
    lineHeight?: number;
  } = {}) => {
    const text = value.normalize("NFC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
    if (!text) return;
    const size = options.size ?? BODY_SIZE;
    const font = options.bold ? bold : regular;
    const lineHeight = options.lineHeight ?? size * 1.22;
    y -= options.before ?? 0;
    const maxWidth = contentWidth - (options.indent ?? 0);
    const logicalLines = text.split(/\r?\n/);
    for (const logicalLine of logicalLines) {
      const lines = wrapThaiText(logicalLine, font, size, maxWidth);
      for (const line of lines) {
        if (y - lineHeight < PAGE_MARGIN) newPage();
        if (line) {
          const textWidth = font.widthOfTextAtSize(line, size);
          const x = options.align === "center"
            ? PAGE_MARGIN + Math.max(0, (contentWidth - textWidth) / 2)
            : PAGE_MARGIN + (options.indent ?? 0);
          page.drawText(line, { x, y: y - lineHeight, size, font, color: rgb(0, 0, 0) });
        }
        y -= lineHeight;
      }
    }
    y -= options.after ?? 0;
  };

  paragraph(input.materialTitle, { bold: true, align: "center", size: 20, after: 2 });
  paragraph("เรื่อง " + input.topic, { align: "center", size: BODY_SIZE, after: 14 });
  paragraph(
    "ชื่อ-นามสกุล " + input.studentName + "   ชั้น " + input.classroomName + "   เลขที่ " + input.rollNo,
    { size: BODY_SIZE, after: 2 },
  );
  paragraph(
    "รหัสนักเรียน " + input.studentNo + "   รายวิชา " + input.subjectCode + " · " + input.subjectName,
    { size: BODY_SIZE, after: 2 },
  );
  paragraph(
    "ส่งเมื่อ " + input.submittedAt.toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }) + "   ฉบับที่ " + input.revision,
    { size: 14, after: 14 },
  );

  if (input.content.instructions?.trim()) {
    paragraph("คำชี้แจง " + input.content.instructions.trim(), { bold: true, after: 12 });
  }

  for (const [sectionIndex, section] of (input.content.sections || []).entries()) {
    paragraph(section.heading?.trim() || "ตอนที่ " + (sectionIndex + 1), {
      bold: true,
      size: 18,
      before: 10,
      after: 4,
    });
    if (section.body?.trim()) paragraph(section.body.trim(), { after: 8 });
    for (const [itemIndex, rawPrompt] of (section.items || []).entries()) {
      const prompt = typeof rawPrompt === "string" ? rawPrompt.trim() : "";
      if (!prompt) continue;
      const answer = input.answers[sectionIndex + "_" + itemIndex]?.trim() || "—";
      paragraph((itemIndex + 1) + ". " + prompt, { bold: true, before: 5, after: 2 });
      paragraph("คำตอบ: " + answer, { indent: 14, after: 8 });
    }
  }

  for (const [index, currentPage] of pages.entries()) {
    const label = "หน้า " + (index + 1) + " / " + pages.length;
    const labelWidth = regular.widthOfTextAtSize(label, 11);
    currentPage.drawText(label, {
      x: width - PAGE_MARGIN - labelWidth,
      y: PAGE_MARGIN / 2,
      size: 11,
      font: regular,
      color: rgb(0.25, 0.25, 0.25),
    });
  }
}

async function createWorksheetPdfBytes(input: SnapshotInput) {
  const fontBytes = await loadFontBytes();
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(fontBytes.regular, { subset: true });
  const bold = await pdf.embedFont(fontBytes.bold, { subset: true });
  pdf.setTitle(input.materialTitle + " - " + input.studentName);
  pdf.setAuthor("งานของครู");
  pdf.setSubject("ใบงานออนไลน์ ฉบับที่ " + input.revision);
  pdf.setCreator("งานของครู");
  drawWorksheetPdf(input, pdf, regular, bold);
  return pdf.save({ useObjectStreams: true });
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
