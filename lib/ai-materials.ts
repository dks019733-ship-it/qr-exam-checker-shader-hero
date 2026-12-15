import { AIRequestError, generateWithGemini } from "@/lib/ai-server";
import { WORKSHEET_SECTION_HEADINGS } from "@/lib/worksheet-template";
import { capSectionItems, countSectionItems } from "@/lib/ai-material-count";

export type MaterialKind = "exam" | "document" | "google_form";
export type MaterialStatus = "pending_review" | "approved";

export interface ExamQuestion {
  number: number;
  type: string;
  prompt: string;
  choices?: string[];
  answer: string;
  rationale?: string;
  points: number;
}

export interface MaterialContent {
  overview?: string;
  instructions?: string;
  worksheetStyle?: "cute" | "editable";
  learningObjectives?: string[];
  totalPoints?: number;
  semester?: string;
  academicYear?: string;
  questions?: ExamQuestion[];
  sections?: { heading: string; body: string; items?: string[]; responseLines?: number }[];
}

export interface GenerateMaterialInput {
  kind: MaterialKind;
  subject: string;
  subjectCode?: string;
  gradeLevel: string;
  topic: string;
  learningObjectives?: string;
  questionCount?: number;
  questionTypes?: string[];
  difficulty?: string;
  documentType?: string;
  worksheetStyle?: "cute" | "editable";
  semester?: string;
  academicYear?: string;
}

export function normalizeContent(kind: MaterialKind, value: unknown, documentType?: string, expectedItemCount?: number): MaterialContent {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new AIRequestError("เนื้อหาที่สร้างไม่ถูกต้อง กรุณาลองใหม่", 502);
  const raw = value as Record<string, any>;
  const content: MaterialContent = {
    overview: typeof raw.overview === "string" ? raw.overview.slice(0, 12000) : "",
    learningObjectives: Array.isArray(raw.learningObjectives) ? raw.learningObjectives.filter((item: unknown): item is string => typeof item === "string").slice(0, 30).map((item: string) => item.slice(0, 1000)) : [],
  };
  if (raw.worksheetStyle === "cute" || raw.worksheetStyle === "editable") content.worksheetStyle = raw.worksheetStyle;
  if (typeof raw.semester === "string" && ["1", "2"].includes(raw.semester)) content.semester = raw.semester;
  if (typeof raw.academicYear === "string" && /^25[0-9]{2}$/.test(raw.academicYear)) content.academicYear = raw.academicYear;
  if (kind !== "document") {
    if (!Array.isArray(raw.questions) || raw.questions.length === 0 || raw.questions.length > 40) throw new AIRequestError("AI ไม่ได้สร้างรายการข้อสอบที่ถูกต้อง กรุณาลองใหม่", 502);
    content.instructions = typeof raw.instructions === "string" ? raw.instructions : "";
    content.questions = raw.questions.map((item: any, index: number) => {
      if (!item || typeof item.prompt !== "string" || !item.prompt.trim() || item.prompt.length > 5000 || typeof item.answer !== "string" || item.answer.length > 2000) throw new AIRequestError("AI สร้างคำถามหรือเฉลยไม่ครบ กรุณาลองใหม่", 502);
      return {
        number: Number.isInteger(Number(item.number)) ? Number(item.number) : index + 1,
        type: typeof item.type === "string" ? item.type : "คำถาม",
        prompt: item.prompt,
        choices: Array.isArray(item.choices) ? item.choices.filter((choice: unknown): choice is string => typeof choice === "string").slice(0, 10).map((choice: string) => choice.slice(0, 1000)) : [],
        answer: item.answer,
        rationale: typeof item.rationale === "string" ? item.rationale.slice(0, 5000) : "",
        points: 1,
      };
    });
    content.totalPoints = content.questions.length;
  } else {
    const rawSectionRows = Array.isArray(raw.sections) ? raw.sections : [];
    const hasDocumentSectionShape = rawSectionRows.length > 0 && rawSectionRows.every((section: any) =>
      section && (typeof section.heading === "string" || typeof section.title === "string")
      && (typeof section.body === "string" || typeof section.content === "string"),
    );
    const exerciseQuestionSource = documentType === "แบบฝึกหัด"
      ? [
          ...(Array.isArray(raw.questions) ? raw.questions : []),
          ...(Array.isArray(raw.activities) ? raw.activities : []),
          ...(!hasDocumentSectionShape ? rawSectionRows : []),
        ]
      : [];
    const exerciseQuestions = exerciseQuestionSource
      .map((item: any) => typeof item === "string" ? item : item?.prompt ?? item?.question ?? item?.text)
      .filter((item: unknown): item is string => typeof item === "string");
    const sourceSections = hasDocumentSectionShape
      ? rawSectionRows
      : exerciseQuestions.length
        ? [{ heading: "แบบฝึกหัด", body: "โจทย์เรียงจากพื้นฐานไปสู่การประยุกต์ใช้", items: exerciseQuestions, responseLines: 3 }]
        : null;
    if (!sourceSections || sourceSections.length > 40) throw new AIRequestError("AI ไม่ได้สร้างส่วนเอกสารหรือรายการโจทย์ที่ถูกต้อง กรุณาตรวจหัวข้อแล้วลองใหม่", 502);
    content.instructions = typeof raw.instructions === "string" ? raw.instructions.slice(0, 4000) : "";
    if (kind === "document" && documentType === "ใบงาน" && sourceSections.length !== WORKSHEET_SECTION_HEADINGS.length) {
      throw new AIRequestError("ใบงานต้องมีโครงสร้าง 5 ตอนตามเอกสารตัวอย่าง กรุณากดสร้างใหม่", 502);
    }
    content.sections = sourceSections.map((section: any, index: number) => {
      const rawHeading = typeof section?.heading === "string" ? section.heading : typeof section?.title === "string" ? section.title : "";
      const rawBody = typeof section?.body === "string" ? section.body : typeof section?.content === "string" ? section.content : "";
      const heading = rawHeading.trim() || (documentType === "แบบฝึกหัด" ? "แบบฝึกหัด" : "");
      const body = rawBody.trim() || (documentType === "แบบฝึกหัด" ? "โจทย์เรียงจากพื้นฐานไปสู่การประยุกต์ใช้" : "");
      if (!section || !heading || heading.length > 200 || !body || body.length > 12000) throw new AIRequestError("AI สร้างหัวข้อหรือเนื้อหาเอกสารไม่ครบ กรุณาลองใหม่", 502);
      const sectionItems = Array.isArray(section.items) ? section.items : Array.isArray(section.questions) ? section.questions : Array.isArray(section.activities) ? section.activities : index === 0 ? exerciseQuestions : [];
      const normalizedSectionItems = sectionItems
        .map((item: any) => typeof item === "string" ? item : item?.prompt ?? item?.question ?? item?.text)
        .filter((item: unknown): item is string => typeof item === "string");
      const hasOnlyExercisePlaceholders = documentType === "แบบฝึกหัด"
        && normalizedSectionItems.length > 0
        && normalizedSectionItems.every((item: string) => /^โจทย์ข้อ\s*\d+$/u.test(item.trim()));
      const selectedItems = documentType === "แบบฝึกหัด" && exerciseQuestions.length > 0
        && (normalizedSectionItems.length === 0 || hasOnlyExercisePlaceholders)
        ? exerciseQuestions
        : normalizedSectionItems;
      return {
        heading: kind === "document" && documentType === "ใบงาน" ? WORKSHEET_SECTION_HEADINGS[index] : heading,
        body,
        items: selectedItems.slice(0, 40).map((item: string) => item.slice(0, 2000)),
        responseLines: Number.isInteger(section.responseLines) ? Math.min(12, Math.max(0, section.responseLines)) : 3,
      };
    });
    if (expectedItemCount !== undefined) {
      const actualItemCount = countSectionItems(content.sections);
      if (actualItemCount > expectedItemCount) {
        content.sections = capSectionItems(content.sections, expectedItemCount);
      } else if (actualItemCount < expectedItemCount) {
        throw new AIRequestError(`AI สร้างกิจกรรมได้ ${actualItemCount} จาก ${expectedItemCount} ข้อ กรุณาลองสร้างใหม่อีกครั้ง`, 502);
      }
    }
  }
  return content;
}

export async function generateMaterialContent(input: GenerateMaterialInput) {
  if (!input || !["exam", "document", "google_form"].includes(input.kind)) throw new AIRequestError("ประเภทชิ้นงานไม่ถูกต้อง", 400);
  for (const [label, value] of [["วิชา", input.subject], ["ระดับชั้น", input.gradeLevel], ["หัวข้อ", input.topic]] as const) {
    if (typeof value !== "string" || !value.trim() || value.length > 160) throw new AIRequestError(`กรุณากรอก${label} (ไม่เกิน 160 ตัวอักษร)`, 400);
  }
  if (input.kind === "exam" && (!['1', '2'].includes(input.semester || '') || !/^25[0-9]{2}$/.test(input.academicYear || ''))) throw new AIRequestError("กรุณาระบุภาคเรียนและปีการศึกษา", 400);
  if (input.learningObjectives !== undefined && (typeof input.learningObjectives !== "string" || input.learningObjectives.length > 3000)) throw new AIRequestError("ตัวชี้วัดหรือจุดประสงค์ไม่ถูกต้อง", 400);
  if (input.difficulty !== undefined && (typeof input.difficulty !== "string" || input.difficulty.length > 160)) throw new AIRequestError("รายละเอียดความยากไม่ถูกต้อง", 400);
  if (input.documentType !== undefined && (typeof input.documentType !== "string" || input.documentType.length > 100)) throw new AIRequestError("ประเภทเอกสารไม่ถูกต้อง", 400);
  const supportedDocumentTypes = ["ใบงาน", "แผนการจัดการเรียนรู้", "เอกสารประกอบการสอน", "ใบความรู้", "แบบฝึกหัด", "สรุปบทเรียน", "แผนการวัดและประเมินผล"];
  if (input.kind === "document" && !supportedDocumentTypes.includes(input.documentType || "เอกสารประกอบการสอน")) throw new AIRequestError("ไม่รองรับประเภทเอกสารนี้", 400);
  if (input.worksheetStyle !== undefined && !["cute", "editable"].includes(input.worksheetStyle)) throw new AIRequestError("รูปแบบใบงานไม่ถูกต้อง", 400);
  if ((input.kind !== "document" || input.documentType === "ใบงาน" || input.documentType === "แบบฝึกหัด") && (!Number.isInteger(input.questionCount ?? 10) || (input.questionCount ?? 10) < 1 || (input.questionCount ?? 10) > 40)) throw new AIRequestError("จำนวนข้อหรือกิจกรรมต้องอยู่ระหว่าง 1 ถึง 40", 400);
  if (input.kind === "document" && input.documentType === "ใบงาน" && (typeof input.subjectCode !== "string" || !input.subjectCode.trim() || input.subjectCode.length > 40)) throw new AIRequestError("กรุณาเลือกรหัสวิชาจากรายวิชาที่มีอยู่", 400);
  if (input.questionTypes !== undefined && (!Array.isArray(input.questionTypes) || input.questionTypes.length > 5 || input.questionTypes.some((type) => typeof type !== "string" || type.length > 50))) throw new AIRequestError("รูปแบบข้อสอบไม่ถูกต้อง", 400);
  const objectives = input.learningObjectives?.trim() || "ให้สอดคล้องกับหัวข้อและระดับชั้น";
  const documentStyle = input.documentType !== "ใบงาน"
    ? "เรียบง่าย เป็นระเบียบ ใช้สอนจริง"
    : input.worksheetStyle === "editable"
      ? "ยึดรูปแบบเอกสาร Word ตัวอย่างที่แนบ: กระดาษ A4 เรียบง่าย เป็นระเบียบ ใช้ฟอนต์ TH SarabunPSK หัวเรื่องกึ่งกลาง มีบรรทัดชื่อ-นามสกุล ชั้น และเลขที่ ไม่มีกราฟิกตกแต่ง"
      : "น่ารัก สดใส เหมาะกับนักเรียน โดยเว็บจะวางข้อความจริงและจัดหน้าเพื่อบันทึกเป็น PDF";
  const countBasedDocument = input.documentType === "ใบงาน" || input.documentType === "แบบฝึกหัด";
  const documentSections = input.documentType === "ใบงาน" ? [
    { heading: "ตอนที่ 1 เลือกสถานการณ์ที่สนใจ", body: "สถานการณ์หรือกรณีศึกษาให้เลือก", items: ["สถานการณ์ที่ฉันเลือก คือ ..."], responseLines: 2 },
    { heading: "ตอนที่ 2 วิเคราะห์ปัญหา", body: "ข้อมูลประกอบการวิเคราะห์", items: ["คำถามวิเคราะห์ผลกระทบ"], responseLines: 4 },
    { heading: "ตอนที่ 3 วางแผนแก้ปัญหา", body: "ตัวเลือก วิธีดำเนินการ และข้อจำกัด", items: ["แผนหรือวิธีแก้ปัญหาที่เลือก"], responseLines: 4 },
    { heading: "ตอนที่ 4 อธิบายเหตุผล", body: "คำชี้นำให้เชื่อมโยงเหตุผลกับผลลัพธ์", items: ["เหตุผลประกอบการตัดสินใจ"], responseLines: 4 },
    { heading: "ตอนที่ 5 สรุปความคิดของฉัน", body: "สรุปและสะท้อนการนำไปใช้", items: ["สิ่งที่ได้เรียนรู้และนำไปใช้"], responseLines: 3 },
  ] : input.documentType === "แบบฝึกหัด" ? [
    { heading: "แบบฝึกหัด", body: "โจทย์เรียงจากพื้นฐานไปสู่การประยุกต์ใช้", items: Array.from({ length: input.questionCount ?? 10 }, (_, index) => "โจทย์ข้อ " + (index + 1)), responseLines: 3 },
  ] : input.documentType === "ใบความรู้" ? [
    { heading: "สาระสำคัญ", body: "อธิบายแนวคิดหลักอย่างถูกต้องและเหมาะกับวัย", items: [], responseLines: 0 },
    { heading: "เนื้อหาและตัวอย่าง", body: "อธิบายเนื้อหาเป็นลำดับพร้อมตัวอย่าง", items: [], responseLines: 0 },
    { heading: "สรุปและคำศัพท์สำคัญ", body: "สรุปประเด็นและคำศัพท์ที่ควรรู้", items: [], responseLines: 0 },
  ] : input.documentType === "สรุปบทเรียน" ? [
    { heading: "ประเด็นสำคัญ", body: "สรุปแนวคิดหลักของบทเรียน", items: [], responseLines: 0 },
    { heading: "ความเชื่อมโยงและตัวอย่าง", body: "เชื่อมโยงเนื้อหากับตัวอย่างจริง", items: [], responseLines: 0 },
    { heading: "ทบทวนความเข้าใจ", body: "สรุปสิ่งที่ผู้เรียนควรเข้าใจหลังเรียน", items: [], responseLines: 0 },
  ] : input.documentType === "แผนการวัดและประเมินผล" ? [
    { heading: "จุดประสงค์และหลักฐานการเรียนรู้", body: "ระบุพฤติกรรมหรือผลลัพธ์ที่สังเกตได้", items: [], responseLines: 0 },
    { heading: "วิธีการและเครื่องมือประเมิน", body: "จับคู่จุดประสงค์ วิธีเก็บหลักฐาน และเครื่องมือ", items: [], responseLines: 0 },
    { heading: "เกณฑ์การให้คะแนนและระดับคุณภาพ", body: "กำหนดเกณฑ์ชัดเจน ตรวจสอบได้ และเหมาะกับระดับชั้น", items: [], responseLines: 0 },
  ] : input.documentType === "แผนการจัดการเรียนรู้" ? [
    { heading: "ข้อมูลทั่วไปและสาระสำคัญ", body: "ระบุเฉพาะข้อมูลรายวิชา ระดับชั้น หัวข้อ และสาระสำคัญที่ได้รับ ห้ามแต่งข้อมูลที่ไม่ได้ระบุ", items: [], responseLines: 0 },
    { heading: "จุดประสงค์การเรียนรู้", body: "จุดประสงค์เชิงพฤติกรรมที่สังเกตและประเมินได้", items: ["จุดประสงค์การเรียนรู้ที่สอดคล้องกับตัวชี้วัด/จุดประสงค์ที่ครูให้"], responseLines: 0 },
    { heading: "กิจกรรมการเรียนรู้", body: "ลำดับกิจกรรมการเรียนรู้", items: ["ขั้นนำเข้าสู่บทเรียน", "ขั้นจัดกิจกรรมการเรียนรู้", "ขั้นสรุปและสะท้อนการเรียนรู้"], responseLines: 0 },
    { heading: "สื่อและแหล่งเรียนรู้", body: "สื่อและแหล่งเรียนรู้ที่เหมาะกับหัวข้อและระดับชั้น", items: [], responseLines: 0 },
    { heading: "การวัดและประเมินผล", body: "เชื่อมโยงจุดประสงค์ วิธีวัด เครื่องมือ และเกณฑ์ให้สอดคล้องกัน", items: [], responseLines: 0 },
  ] : input.documentType === "เอกสารประกอบการสอน" ? [
    { heading: "สาระสำคัญ", body: "แนวคิดหลักและขอบเขตของเนื้อหา", items: [], responseLines: 0 },
    { heading: "เนื้อหาประกอบการเรียน", body: "คำอธิบายเนื้อหาอย่างเป็นลำดับ ใช้ภาษาวิชาการเหมาะกับระดับชั้น", items: [], responseLines: 0 },
    { heading: "ตัวอย่างและกรณีศึกษา", body: "ตัวอย่างหรือกรณีศึกษาที่สอดคล้องกับหัวข้อและข้อเท็จจริง", items: [], responseLines: 0 },
    { heading: "สรุปประเด็นสำคัญ", body: "สรุปสาระที่ผู้เรียนควรจดจำและนำไปใช้", items: [], responseLines: 0 },
  ] : [{ heading: "เนื้อหา", body: "เนื้อหาสำหรับนำไปใช้จริง", items: [], responseLines: 0 }];
  const documentOutputShape = JSON.stringify({
    overview: "เป้าหมายสั้นๆ สำหรับครู/นักเรียน",
    instructions: "คำชี้แจงที่ใช้ได้จริง",
    learningObjectives: ["ผลการเรียนรู้ที่สังเกตได้"],
    sections: documentSections,
    worksheetStyle: input.worksheetStyle === "editable" ? "editable" : "cute",
  });
  const documentPrompt = [
    `จัดทำ${input.documentType || "เอกสารประกอบการสอน"}ภาษาไทยสำหรับครู โดยออกแบบให้ครูนำไปใช้สอนจริง ไม่ใช่เรียงความหรือข้อความทั่วไป`,
    `วิชา: ${input.subject}`,
    `ระดับชั้น: ${input.gradeLevel}`,
    `หัวข้อ: ${input.topic}`,
    `ตัวชี้วัด/จุดประสงค์ที่ครูให้มา: ${objectives}`,
    `รูปแบบ${input.documentType === "ใบงาน" ? "ใบงาน" : "เอกสาร"}: ${documentStyle}`,
    ...(countBasedDocument ? [`จำนวนกิจกรรม/คำถามรวมทั้งหมด: ${input.questionCount ?? 10} ข้อพอดี ห้ามขาดหรือเกิน โดยนับจำนวน item รวมทุก section`] : []),
    `บริบทเพิ่มเติมจากครู: ${input.difficulty || "เหมาะกับระดับชั้น"}`,
    "",
    "หลักการจัดเนื้อหาแบบครู:",
    ...(input.documentType === "ใบความรู้" ? ["- ใบความรู้ต้องอธิบายแนวคิด หลักการ ข้อเท็จจริง ตัวอย่าง และคำศัพท์สำคัญอย่างเป็นระบบ ไม่เขียนเป็นโจทย์หรือแผนการสอน"] : []),
    ...(input.documentType === "แผนการจัดการเรียนรู้" ? ["- แผนการจัดการเรียนรู้ต้องแสดงจุดประสงค์ กิจกรรมขั้นนำ-ขั้นสอน-ขั้นสรุป สื่อ และการวัดประเมินผลให้เชื่อมโยงกัน ห้ามแต่งมาตรฐาน/ตัวชี้วัดที่ครูไม่ได้ให้"] : []),
    ...(input.documentType === "เอกสารประกอบการสอน" ? ["- เอกสารประกอบการสอนต้องอธิบายสาระอย่างเป็นระบบ มีตัวอย่างหรือกรณีศึกษา และสรุปประเด็นสำคัญ ไม่เขียนเป็นแผนการสอนหรือใบงาน"] : []),
    ...(input.documentType === "แบบฝึกหัด" ? [
      "- แบบฝึกหัดต้องเป็นโจทย์ที่ตอบได้จริง หลากหลายระดับจากง่ายไปยาก มีพื้นที่ตอบเหมาะสม และไม่มีเฉลยปะปนในเอกสารนักเรียน",
      `- สร้าง sections เพียง 1 section ชื่อ “แบบฝึกหัด” และใส่โจทย์ทั้งหมดใน items จำนวน ${input.questionCount ?? 10} รายการพอดี`,
      "- ห้ามส่งรายการโจทย์ซ้ำใน questions ระดับบนสุด ให้ใช้ sections[0].items เท่านั้น",
    ] : []),
    ...(input.documentType === "สรุปบทเรียน" ? ["- สรุปบทเรียนต้องกระชับแต่ครบประเด็น จัดลำดับหัวข้อและแสดงความสัมพันธ์ของแนวคิด พร้อมตัวอย่างที่ช่วยทบทวน"] : []),
    ...(input.documentType === "แผนการวัดและประเมินผล" ? ["- แผนการวัดและประเมินผลต้องเชื่อมโยงจุดประสงค์ วิธีวัด เครื่องมือ หลักฐาน เกณฑ์คะแนน และระดับคุณภาพอย่างตรวจสอบได้ ห้ามกำหนดคะแนนรวมขัดแย้งกัน"] : []),
    "- ตั้งชื่อเอกสารและคำชี้แจงให้สั้น ชัดเจน ระบุวัตถุประสงค์และวิธีใช้ให้เหมาะกับประเภทเอกสาร",
    "- เรียงกิจกรรมจากทบทวนความรู้ ไปสู่ฝึกทำ/ประยุกต์ และปิดท้ายสะท้อนความเข้าใจ โดยปรับให้เข้ากับหัวข้อนี้จริง",
    ...(input.documentType === "ใบงาน" ? [
      "ยึดรูปแบบเอกสารตัวอย่างที่แนบอย่างเคร่งครัด: ใบงาน A4 เรียบง่าย มีชื่อเรื่อง เรื่อง คำชี้แจง และโครงสร้าง 5 ตอนตามลำดับ ห้ามตัดหรือสลับตอน",
      "ตอนที่ 1 เลือกสถานการณ์ที่สนใจ: นำเสนอกรณีศึกษาหรือสถานการณ์จริง 2-3 ทางเลือกไว้ใน body และให้ item เป็นช่องเลือกสถานการณ์",
      "ตอนที่ 2 วิเคราะห์ปัญหา: ให้นักเรียนวิเคราะห์สาเหตุ ผลกระทบต่อสิ่งแวดล้อม/ทรัพยากร/สังคม/เศรษฐกิจตามหัวข้อ และผลที่จะเกิดหากไม่แก้ไข",
      "ตอนที่ 3 วางแผนแก้ปัญหา: ให้มีตัวเลือกหรือทรัพยากรและข้อจำกัดที่สมเหตุผล เช่น งบประมาณเฉพาะเมื่อหัวข้อเหมาะสม แล้วให้นักเรียนวางแผนและคำนวณ/จัดลำดับตามบริบท",
      "ตอนที่ 4 อธิบายเหตุผล: ให้อธิบายเหตุผลของการเลือก เชื่อมโยงผลต่อชุมชน ทรัพยากร หรือชีวิตประจำวัน",
      "ตอนที่ 5 สรุปความคิดของฉัน: ให้สรุปสิ่งที่เรียนรู้และแนวทางนำไปใช้จริง",
      "ต้องส่ง sections จำนวน 5 ตอนเท่านั้น โดยใช้หัวข้อตามลำดับนี้: " + WORKSHEET_SECTION_HEADINGS.join(" | "),
      "จำนวน item รวมทั้ง 5 ตอนต้องเท่ากับจำนวนที่ครูกำหนดพอดี แบ่งจำนวนข้อให้สมดุล และ item แต่ละข้อเป็นคำถาม/ช่องให้ตอบที่ชัดเจน",
    ] : []),
    "- ใช้คำถาม/คำสั่งหลากหลายและตรงวัย หลีกเลี่ยงคำถามกว้างๆ ซ้ำกัน คำเกริ่นฟุ่มเฟือย หรือถ้อยคำบอกว่า AI สร้าง",
    "- ไม่แต่งตัวชี้วัด เลขมาตรฐาน ชื่อโรงเรียน หรือข้อเท็จจริงที่ครูไม่ได้ให้มา",
    ...(countBasedDocument ? ["- จำนวน item รวมทุก section ต้องเท่ากับจำนวนกิจกรรม/คำถามที่ครูกำหนดพอดี ห้ามขาดหรือเกิน"] : []),
    ...(countBasedDocument ? ["- แยกกิจกรรมแต่ละข้อเป็น item สั้นๆ ไม่ใส่เลขนำหน้าใน item เพราะหน้าเอกสารจะเรียงเลขให้เอง และกำหนด responseLines 2-6 ตามพื้นที่เขียนที่ต้องใช้"] : ["- ใช้ sections แบ่งหัวข้อหลัก และใส่เนื้อหาที่มีสาระครบถ้วนใน body; ไม่สร้าง item เป็นโจทย์โดยไม่จำเป็น"]),
    ...(countBasedDocument ? ["- ไม่ใส่เฉลยในเอกสารนักเรียน; เนื้อหาทุกส่วนต้องสอดคล้องกับวิชา ระดับชั้น และหัวข้อจริง"] : ["- เนื้อหาต้องสอดคล้องกับวิชา ระดับชั้น และหัวข้อจริง ใช้ถ้อยคำทางวิชาการที่ครูนำไปใช้ได้"]),
    `ตอบ JSON เท่านั้น รูปแบบ ${documentOutputShape}`,
  ].join("\n");
  const prompt = input.kind === "document"
    ? documentPrompt
    : `สร้าง${input.kind === "google_form" ? "แบบทดสอบออนไลน์สำหรับ Google Forms" : "ข้อสอบสำหรับพิมพ์เป็นข้อสอบกระดาษ"} ภาษาไทย โดยยึดข้อมูลนี้
วิชา: ${input.subject}
ระดับชั้น: ${input.gradeLevel}
หัวข้อ: ${input.topic}
ตัวชี้วัด/จุดประสงค์: ${objectives}
จำนวนข้อ: ${input.questionCount ?? 10}
รูปแบบข้อ: ${(input.questionTypes || ["ปรนัย", "อัตนัยสั้น"]).join(", ")}
ความยาก: ${input.difficulty || "ปานกลาง"}
${input.kind === "google_form" ? "เน้นคำถามที่ตอบบนโทรศัพท์ได้ชัดเจน ใช้ตัวเลือกที่ไม่กำกวม และเฉลยต้องตรงกับตัวเลือกทุกข้อ" : "ออกแบบข้อสอบให้อ่านและเขียนคำตอบบนกระดาษได้สะดวก"}
ตอบเป็น JSON เท่านั้น ใช้รูปแบบ {"overview":"...","instructions":"...","learningObjectives":["..."],"questions":[{"number":1,"type":"ปรนัย","prompt":"...","choices":["ก. ...","ข. ...","ค. ...","ง. ..."],"answer":"...","rationale":"...","points":1}]}. ให้คะแนนทุกข้อข้อละ 1 คะแนน และระบุว่าเป็นร่างที่ครูต้องตรวจสอบก่อนใช้`;
  const text = await generateWithGemini([{ role: "user", parts: [{ text: prompt }] }], { json: true, temperature: 0.35 });
  let parsed: unknown;
  try { parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")); }
  catch { throw new AIRequestError("AI สร้างเนื้อหาไม่เป็นรูปแบบที่ต้องการ กรุณาลองใหม่", 502); }
  const content = normalizeContent(input.kind, parsed, input.documentType, input.kind === "document" && countBasedDocument ? input.questionCount ?? 10 : undefined);
  if (input.kind === "exam") {
    content.semester = input.semester;
    content.academicYear = input.academicYear;
  }
  if (input.kind === "document" && input.documentType === "ใบงาน") {
    content.worksheetStyle = input.worksheetStyle || "cute";
  }
  if (input.kind !== "document" && content.questions?.length !== (input.questionCount ?? 10)) throw new AIRequestError("AI สร้างจำนวนข้อไม่ครบตามที่เลือก กรุณาลองใหม่", 502);
  if (input.kind === "document" && countBasedDocument) {
    const generatedItemCount = countSectionItems(content.sections || []);
    if (generatedItemCount !== (input.questionCount ?? 10)) throw new AIRequestError(`AI สร้างกิจกรรมได้ ${generatedItemCount} จาก ${input.questionCount ?? 10} ข้อ กรุณาลองสร้างใหม่อีกครั้ง`, 502);
  }
  return content;
}

export function toMaterialDto(material: any) {
  return {
    id: material.id,
    kind: material.kind,
    title: material.title,
    subject: material.subject,
    subject_code: material.subjectCode || null,
    grade_level: material.gradeLevel,
    topic: material.topic,
    learning_objectives: material.learningObjectives,
    document_type: material.documentType,
    content: material.content,
    status: material.status,
    review_notes: material.reviewNotes,
    google_form: material.googleForm ? {
      form_id: material.googleForm.formId,
      edit_url: material.googleForm.editUrl,
      responder_url: material.googleForm.responderUrl,
    } : null,
    created_at: material.createdAt.toISOString(),
    updated_at: material.updatedAt.toISOString(),
  };
}
