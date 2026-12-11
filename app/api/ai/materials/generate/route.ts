import { prisma } from "@/lib/prisma";
import { aiErrorResponse, requireAIUser } from "@/lib/ai-server";
import { generateMaterialContent, toMaterialDto, type GenerateMaterialInput } from "@/lib/ai-materials";

export async function POST(request: Request) {
  try {
    const ownerId = await requireAIUser();
    const body = await request.json().catch(() => ({})) as GenerateMaterialInput;
    if (body.kind === "document" && body.documentType === "ใบงาน") {
      const subjectCode = typeof body.subjectCode === "string" ? body.subjectCode.trim().toUpperCase() : "";
      const subject = subjectCode ? await prisma.subject.findFirst({ where: { ownerId, code: subjectCode }, select: { code: true, name: true } }) : null;
      if (!subject) return Response.json({ error: "ไม่พบรหัสวิชานี้ในรายวิชาที่ครูรับผิดชอบ" }, { status: 404 });
      body.subjectCode = subject.code;
      body.subject = subject.name;
    }
    const content = await generateMaterialContent(body);
    const title = body.kind === "google_form" ? `แบบทดสอบออนไลน์ ${body.subject} — ${body.topic}` : body.kind === "exam" ? `ข้อสอบ ${body.subject}` : `${body.documentType || "เอกสาร"} ${body.subject} — ${body.topic}`;
    const row = await prisma.generatedMaterial.create({
      data: {
        ownerId,
        kind: body.kind,
        title: title.slice(0, 200),
        subject: body.subject.trim(),
        gradeLevel: body.gradeLevel.trim(),
        topic: body.topic.trim(),
        learningObjectives: body.learningObjectives?.trim() || "",
        documentType: body.kind === "document" ? body.documentType || "เอกสารประกอบการสอน" : null,
        subjectCode: body.kind === "document" ? body.subjectCode || null : null,
        content: content as any,
        status: "pending_review",
      },
    });
    return Response.json({ material: toMaterialDto(row) }, { status: 201 });
  } catch (error) { return aiErrorResponse(error); }
}
