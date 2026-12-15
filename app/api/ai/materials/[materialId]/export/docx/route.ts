import { prisma } from "@/lib/prisma";
import { aiErrorResponse, AIRequestError, requireAIUser } from "@/lib/ai-server";
import { createDocx, type DocxParagraph } from "@/lib/docx";
import type { MaterialContent } from "@/lib/ai-materials";

export const runtime = "nodejs";
type RouteContext = { params: Promise<{ materialId: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const ownerId = await requireAIUser();
    const { materialId } = await params;
    const material = await prisma.generatedMaterial.findFirst({ where: { id: materialId, ownerId } });
    if (!material) throw new AIRequestError("ไม่พบชิ้นงานนี้ หรือไม่มีสิทธิ์เข้าถึง", 404);
    if (material.status !== "approved") throw new AIRequestError("ต้องให้ครูตรวจและอนุมัติก่อนส่งออก", 409);
    if (material.kind === "google_form") throw new AIRequestError("แบบทดสอบออนไลน์จัดการและเผยแพร่ผ่านหน้า Google Forms ไม่รองรับการส่งออกเป็น Word", 400);

    const content = material.content as MaterialContent;
    const paragraphs: DocxParagraph[] = [];
    if (material.kind === "exam") {
      const questions = content.questions || [];
      const answerKey = new URL(request.url).searchParams.get("version") === "answer-key";
      const totalPoints = questions.reduce((sum, question) => sum + (Number.isFinite(question.points) ? question.points : 1), 0);

      if (answerKey) {
        paragraphs.push({ text: "เฉลยข้อสอบสำหรับครู", style: "Title", align: "center", fontSize: 20, spaceAfter: 100 });
        paragraphs.push({ text: material.title, bold: true, align: "center", fontSize: 16 });
        paragraphs.push({ text: `วิชา ${material.subject}  ·  ${material.gradeLevel}  ·  หัวข้อ ${material.topic}`, align: "center", spaceAfter: 240 });
        paragraphs.push({ text: "เอกสารเฉลยนี้สำหรับครู ไม่ใช่ฉบับแจกนักเรียน", bold: true, spaceAfter: 200 });
        for (const question of questions) {
          paragraphs.push({ text: `ข้อ ${question.number}. ${question.prompt}`, style: "Heading2", keepNext: true });
          paragraphs.push({ text: `เฉลย: ${question.answer || "—"}  ·  ${question.points ?? 1} คะแนน`, bold: true });
          if (question.rationale) paragraphs.push({ text: `คำอธิบาย: ${question.rationale}`, spaceAfter: 160 });
        }
      } else {
        paragraphs.push({ text: "แบบทดสอบปลายภาค", style: "Title", align: "center", fontSize: 20 });
        const examTitle = material.title.replace(/\s+[—-]\s+.*$/, "").trim();
        paragraphs.push({ text: examTitle, bold: true, align: "center", fontSize: 18 });
        paragraphs.push({ text: material.topic, bold: true, align: "center", fontSize: 18 });
        paragraphs.push({ text: `วิชา ${material.subject}  ระดับชั้น${material.gradeLevel}`, align: "center" });
        paragraphs.push({ text: `ภาคเรียนที่ ${content.semester || "______"}  ปีการศึกษา ${content.academicYear || "______"}  คะแนนเต็ม ${totalPoints} คะแนน`, bold: true, align: "center", spaceAfter: 180 });
        paragraphs.push({ text: `คำชี้แจง : ${content.instructions || "ให้นักเรียนเลือกคำตอบที่ถูกต้องที่สุดสำหรับข้อสอบปรนัย และเขียนคำตอบให้ได้ใจความสมบูรณ์สำหรับข้อสอบอัตนัยลงในกระดาษคำตอบ"}`, style: "Heading2", spaceAfter: 120 });

        let partNumber = 0;
        for (let start = 0; start < questions.length;) {
          const isChoice = Boolean(questions[start].choices?.length);
          let end = start + 1;
          while (end < questions.length && Boolean(questions[end].choices?.length) === isChoice) end += 1;
          const partQuestions = questions.slice(start, end);
          const partPoints = partQuestions.reduce((sum, item) => sum + (Number.isFinite(item.points) ? item.points : 1), 0);
          partNumber += 1;
          paragraphs.push({
            text: `ตอนที่ ${partNumber}  ${isChoice ? "แบบปรนัย เลือกคำตอบที่ถูกต้องที่สุด" : "แบบเขียนตอบ"}  จำนวน ${partQuestions.length} ข้อ  คะแนนเต็ม ${partPoints} คะแนน`,
            style: "Heading1",
            fontSize: 16,
            pageBreakBefore: partNumber > 1,
            spaceBefore: partNumber > 1 ? 120 : 0,
            spaceAfter: 0,
          });
          for (const question of partQuestions) {
            paragraphs.push({
              text: `ข้อ ${question.number}. ${question.prompt}  (${question.points ?? 1} คะแนน)`,
              style: "Heading2",
              fontSize: 16,
              keepNext: isChoice,
              spaceBefore: 100,
              spaceAfter: 0,
            });
            if (isChoice) {
              for (const choice of question.choices || []) paragraphs.push({ text: choice, indentLeft: 240, spaceAfter: 0 });
              paragraphs.push({ text: "", spaceAfter: 120 });
            } else {
              paragraphs.push({ text: "คำตอบ", bold: true, keepNext: true, spaceAfter: 40 });
              for (let line = 0; line < 4; line++) paragraphs.push({ text: "________________________________________________________________________________", spaceAfter: 120 });
            }
          }
          start = end;
        }
      }
    } else {
      if (material.kind === "document" && material.documentType === "ใบงาน") {
        paragraphs.push(
          { text: material.title, bold: true, align: "center", fontSize: 22, spaceAfter: 0 },
          { text: `เรื่อง ${material.topic}`, align: "center", fontSize: 16, spaceAfter: 180 },
          { text: `ชื่อ-นามสกุล ................................................................................... ชั้น ${material.gradeLevel}/........ เลขที่ ...........`, align: "center", fontSize: 16, spaceAfter: 220 },
        );
      } else {
        paragraphs.push(
          { text: material.title, style: "Title" },
          { text: `วิชา ${material.subject} | ระดับชั้น ${material.gradeLevel}`, bold: true },
          { text: `หัวข้อ: ${material.topic}` },
        );
      }
      if (content.overview && !(material.kind === "document" && material.documentType === "ใบงาน")) paragraphs.push({ text: content.overview });
      if (!(material.kind === "document" && material.documentType === "ใบงาน")) {
        for (const objective of content.learningObjectives || []) paragraphs.push({ text: objective });
      }
      if (content.instructions) paragraphs.push({ text: `คำชี้แจง ${content.instructions}`, bold: true, spaceAfter: 160 });
      for (const section of content.sections || []) {
        paragraphs.push({ text: section.heading, bold: true, fontSize: 16, spaceBefore: 160, spaceAfter: 80 });
        if (section.body) paragraphs.push({ text: section.body, spaceAfter: 100 });
        for (const [index, item] of (section.items || []).entries()) {
          paragraphs.push({ text: `${index + 1}. ${item}`, keepNext: true, spaceAfter: 40 });
          for (let line = 0; line < Math.min(12, Math.max(0, section.responseLines ?? 3)); line++) {
            paragraphs.push({ text: "........................................................................................................................", spaceAfter: 40 });
          }
        }
      }
    }
    const exportParagraphs = material.kind === "exam" || material.kind === "document"
      ? paragraphs.map((paragraph) => ({ ...paragraph, fontFamily: "TH SarabunPSK", fontSize: paragraph.fontSize ?? 16, lineSpacing: 1, spaceBefore: paragraph.spaceBefore ?? 0, spaceAfter: paragraph.spaceAfter ?? 0 }))
      : paragraphs;
    const buffer = createDocx(exportParagraphs, material.kind === "document" && material.documentType === "ใบงาน" ? { margin: 1440 } : undefined);
    const answerKey = new URL(request.url).searchParams.get("version") === "answer-key";
    const fileTitle = material.kind === "exam" && answerKey ? `เฉลย-${material.title}` : material.title;
    const safeTitle = fileTitle.replace(/[\\/:*?"<>|]/g, "-").slice(0, 120);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${safeTitle}.docx`)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) { return aiErrorResponse(error); }
}
