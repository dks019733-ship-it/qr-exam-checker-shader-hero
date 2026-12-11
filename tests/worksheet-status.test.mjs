import test from "node:test";
import assert from "node:assert/strict";
import { resolveLinkedSubmissionStatus, worksheetGradebookCellStatus } from "../lib/worksheet-status.ts";

test("RETURNED takes precedence over an existing gradebook score", () => {
  assert.equal(resolveLinkedSubmissionStatus("RETURNED", true), "RETURNED");
  assert.equal(worksheetGradebookCellStatus(true, "RETURNED", true), "ส่งกลับแก้ไข");
});

test("submitted work without an approved score is shown as submitted", () => {
  assert.equal(resolveLinkedSubmissionStatus("SUBMITTED", false), "PENDING_GRADEBOOK");
  assert.equal(worksheetGradebookCellStatus(true, "SUBMITTED", false), "ส่งแล้ว");
});

test("an approved score is shown instead of a status label", () => {
  assert.equal(resolveLinkedSubmissionStatus("SUBMITTED", true), "REVIEWED");
  assert.equal(worksheetGradebookCellStatus(true, "REVIEWED", true), null);
});

test("work with no submission is not submitted", () => {
  assert.equal(resolveLinkedSubmissionStatus(null, false), null);
  assert.equal(worksheetGradebookCellStatus(true, null, false), "ยังไม่ส่ง");
});

test("non-worksheet grade columns keep their existing manual score UI", () => {
  assert.equal(worksheetGradebookCellStatus(false, "SUBMITTED", false), null);
});
