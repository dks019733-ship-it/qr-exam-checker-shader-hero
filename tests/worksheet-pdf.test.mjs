import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

test("TH SarabunPSK fonts embed Thai worksheet text in a valid PDF", async () => {
  const [regularBytes, boldBytes] = await Promise.all([
    readFile(new URL("../public/fonts/THSarabunPSK-Regular.ttf", import.meta.url)),
    readFile(new URL("../public/fonts/THSarabunPSK-Bold.ttf", import.meta.url)),
  ]);
  assert.ok(regularBytes.length > 50_000);
  assert.ok(boldBytes.length > 50_000);
  assert.equal(fontkit.create(regularBytes).familyName, "TH SarabunPSK");
  assert.equal(fontkit.create(boldBytes).familyName, "TH SarabunPSK");

  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  const regular = await document.embedFont(regularBytes, { subset: true });
  const bold = await document.embedFont(boldBytes, { subset: true });
  const page = document.addPage([595.28, 841.89]);
  page.drawText("ใบงานที่ 3 เรื่อง การเปลี่ยนแปลงทางสังคม", { x: 72, y: 720, size: 18, font: bold });
  page.drawText("ชื่อ-นามสกุล นักเรียนตัวอย่าง ชั้น ม.4/11 เลขที่ 1", { x: 72, y: 690, size: 16, font: regular });

  const bytes = await document.save({ useObjectStreams: true });
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString("ascii"), "%PDF-");
  assert.ok(bytes.length > 10_000);
});
