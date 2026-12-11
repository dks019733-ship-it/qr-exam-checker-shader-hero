import { PDFDocument, PageSizes, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type WorksheetPdfSection = {
  heading?: string;
  body?: string;
  items?: unknown[];
  responseLines?: number;
};

export type WorksheetPdfContent = {
  instructions?: string;
  sections?: WorksheetPdfSection[];
};

export type WorksheetPdfRenderInput = {
  revision: number;
  studentName: string;
  studentNo: string;
  rollNo: string;
  classroomName: string;
  subjectCode: string;
  subjectName: string;
  materialTitle: string;
  topic: string;
  content: WorksheetPdfContent;
  answers: Record<string, string>;
  submittedAt: Date;
};

const PAGE_MARGIN = 72;
const BODY_SIZE = 16;
let fontBytesPromise: Promise<{ regular: Uint8Array; bold: Uint8Array }> | null = null;

function loadFontBytes() {
  if (!fontBytesPromise) {
    fontBytesPromise = Promise.all([
      readFile(join(process.cwd(), "public/fonts/THSarabunPSK-Regular.ttf")),
      readFile(join(process.cwd(), "public/fonts/THSarabunPSK-Bold.ttf")),
    ]).then(([regular, bold]) => ({ regular: new Uint8Array(regular), bold: new Uint8Array(bold) }));
  }
  return fontBytesPromise;
}

function wrapThaiText(text: string, font: PDFFont, fontSize: number, maxWidth: number) {
  const Segmenter = (Intl as unknown as {
    Segmenter?: new (locale: string, options: { granularity: "word" | "grapheme" }) => {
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
      const candidate = line + remaining;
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
      const chars = Segmenter
        ? Array.from(new Segmenter("th", { granularity: "grapheme" }).segment(remaining), (part) => part.segment)
        : Array.from(remaining);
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

function drawWorksheetPdf(input: WorksheetPdfRenderInput, pdf: PDFDocument, regular: PDFFont, bold: PDFFont) {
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

export async function createWorksheetPdfBytes(input: WorksheetPdfRenderInput): Promise<Uint8Array> {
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
