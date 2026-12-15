import test from "node:test";
import assert from "node:assert/strict";
import { canShowWorksheetScore, resolveLinkedSubmissionStatus, worksheetGradebookCellStatus } from "../lib/worksheet-status.ts";
import { gradeLevelFromClassName } from "../lib/classroom-grade.ts";
import { WORKSHEET_SECTION_HEADINGS } from "../lib/worksheet-template.ts";

test("RETURNED takes precedence over an existing gradebook score", () => {
  assert.equal(resolveLinkedSubmissionStatus("RETURNED", true), "RETURNED");
  assert.equal(worksheetGradebookCellStatus(true, "RETURNED", true), "ส่งกลับแก้ไข");
});

test("submitted work without an approved score is shown as submitted", () => {
  assert.equal(resolveLinkedSubmissionStatus("SUBMITTED", false), "PENDING_GRADEBOOK");
  assert.equal(worksheetGradebookCellStatus(true, "SUBMITTED", false), "ส่งแล้ว");
});

test("an approved score is shown instead of a status label", () => {
  assert.equal(resolveLinkedSubmissionStatus("REVIEWED", true), "REVIEWED");
  assert.equal(resolveLinkedSubmissionStatus("SUBMITTED", true), "PENDING_GRADEBOOK");
  assert.equal(worksheetGradebookCellStatus(true, "REVIEWED", true), null);
});

test("work with no submission is not submitted", () => {
  assert.equal(resolveLinkedSubmissionStatus(null, false), null);
  assert.equal(worksheetGradebookCellStatus(true, null, false), "ยังไม่ส่ง");
});

test("non-worksheet grade columns keep their existing manual score UI", () => {
  assert.equal(worksheetGradebookCellStatus(false, "SUBMITTED", false), null);
});

test("classroom parser binds grade level from room names", () => {
  assert.equal(gradeLevelFromClassName("ม.4/11"), "ม.4");
  assert.equal(gradeLevelFromClassName("ป.6/2"), "ป.6");
  assert.equal(gradeLevelFromClassName("อ.3/1"), "อ.3");
  assert.equal(gradeLevelFromClassName("ห้องพิเศษ"), "");
});

test("worksheet document keeps the five sections from the supplied sample", () => {
  assert.deepEqual(WORKSHEET_SECTION_HEADINGS, [
    "ตอนที่ 1 เลือกสถานการณ์ที่สนใจ",
    "ตอนที่ 2 วิเคราะห์ปัญหา",
    "ตอนที่ 3 วางแผนแก้ปัญหา",
    "ตอนที่ 4 อธิบายเหตุผล",
    "ตอนที่ 5 สรุปความคิดของฉัน",
  ]);
});

test("worksheet grade scores are visible only after teacher approval", () => {
  assert.equal(canShowWorksheetScore(true, null), false);
  assert.equal(canShowWorksheetScore(true, "SUBMITTED"), false);
  assert.equal(canShowWorksheetScore(true, "RETURNED"), false);
  assert.equal(canShowWorksheetScore(true, "REVIEWED"), true);
  assert.equal(canShowWorksheetScore(false, null), true);
});

import { isPrismaMissingColumnError, isPrismaSchemaMismatchError } from "../lib/prisma-errors.ts";
import { withLegacyWorksheetSchemaFallback } from "../lib/gradebook-schema.ts";

test("Prisma missing-column errors are identified without exposing other database failures", () => {
  assert.equal(isPrismaMissingColumnError({ code: "P2022", meta: { column: "Assignment.worksheetMaterialId" } }, "worksheetMaterialId"), true);
  assert.equal(isPrismaMissingColumnError({ code: "P2022", meta: { column: "GeneratedMaterial.subjectCode" } }, "worksheetMaterialId"), false);
  assert.equal(isPrismaMissingColumnError({ code: "P2002", meta: { target: ["id"] } }), false);
});

test("Prisma missing-table and missing-column errors are classified as schema mismatches", () => {
  assert.equal(isPrismaSchemaMismatchError({ code: "P2021" }), true);
  assert.equal(isPrismaSchemaMismatchError({ code: "P2022" }), true);
  assert.equal(isPrismaSchemaMismatchError({ code: "P2002" }), false);
  assert.equal(isPrismaSchemaMismatchError(new Error("ordinary failure")), false);
});

test("gradebook retries with legacy columns only when worksheetMaterialId is missing", async () => {
  let legacyQueryCalls = 0;
  const result = await withLegacyWorksheetSchemaFallback(
    async () => { throw { code: "P2022", meta: { column: "Assignment.worksheetMaterialId" } }; },
    async () => {
      legacyQueryCalls += 1;
      return [{ id: "column-1" }];
    },
  );
  assert.deepEqual(result, [{ id: "column-1" }]);
  assert.equal(legacyQueryCalls, 1);

  const unrelatedError = { code: "P2022", meta: { column: "GeneratedMaterial.subjectCode" } };
  await assert.rejects(
    withLegacyWorksheetSchemaFallback(async () => { throw unrelatedError; }, async () => {
      legacyQueryCalls += 1;
      return [];
    }),
    (error) => error === unrelatedError,
  );
  assert.equal(legacyQueryCalls, 1);
});
