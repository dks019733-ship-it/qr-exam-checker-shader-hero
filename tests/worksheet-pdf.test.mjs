import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { createWorksheetPdfBytes } from "../lib/worksheet-pdf-renderer.ts";

test("the worksheet renderer embeds TH SarabunPSK and paginates Thai student answers", async () => {
  const [regularBytes, boldBytes] = await Promise.all([
    readFile(new URL("../public/fonts/THSarabunPSK-Regular.ttf", import.meta.url)),
    readFile(new URL("../public/fonts/THSarabunPSK-Bold.ttf", import.meta.url)),
  ]);
  assert.ok(regularBytes.length > 50_000);
  assert.ok(boldBytes.length > 50_000);
  assert.equal(fontkit.create(regularBytes).familyName, "TH SarabunPSK");
  assert.equal(fontkit.create(boldBytes).familyName, "TH SarabunPSK");

  const sections = [
    "ตอนที่ 1 เลือกสถานการณ์ที่สนใจ",
    "ตอนที่ 2 วิเคราะห์ปัญหา",
    "ตอนที่ 3 วางแผนแก้ปัญหา",
    "ตอนที่ 4 อธิบายเหตุผล",
    "ตอนที่ 5 สรุปความคิดของฉัน",
  ].map((heading, index) => ({
    heading,
    body: "สถานการณ์ตัวอย่างสำหรับให้นักเรียนวิเคราะห์และเชื่อมโยงกับชุมชน",
    items: [
      "อธิบายสิ่งที่สังเกตเห็นและเลือกแนวทางที่เหมาะสม",
      "เสนอเหตุผลและผลที่คาดว่าจะเกิดขึ้นจากแนวทางที่เลือก",
    ],
  }));
  const answers = Object.fromEntries(
    sections.flatMap((section, sectionIndex) => section.items.map((_, itemIndex) => [
      sectionIndex + "_" + itemIndex,
      "นักเรียนตัวอย่างตอบคำถามเป็นภาษาไทย พร้อมอธิบายเหตุผลและยกตัวอย่างจากชีวิตประจำวัน\nบรรทัดที่สองเพื่อทดสอบการตัดบรรทัดและการสร้าง PDF หลายหน้า ".repeat(5),
    ])),
  );

  const bytes = await createWorksheetPdfBytes({
    revision: 2,
    studentName: "นักเรียนตัวอย่าง",
    studentNo: "65000001",
    rollNo: "11",
    classroomName: "ม.4/11",
    subjectCode: "ส32101",
    subjectName: "สังคมศึกษา",
    materialTitle: "ใบงานที่ 3",
    topic: "การจัดการทรัพยากรในชุมชน",
    content: {
      instructions: "อ่านสถานการณ์ให้ครบถ้วน แล้วตอบคำถามโดยใช้เหตุผลประกอบ",
      sections,
    },
    answers,
    submittedAt: new Date("2026-12-11T08:00:00.000Z"),
  });

  assert.equal(Buffer.from(bytes.slice(0, 5)).toString("ascii"), "%PDF-");
  assert.ok(bytes.length > 10_000);
  const document = await PDFDocument.load(bytes);
  assert.ok(document.getPageCount() >= 2);
  assert.match(document.getTitle() ?? "", /ใบงานที่ 3/);
});
