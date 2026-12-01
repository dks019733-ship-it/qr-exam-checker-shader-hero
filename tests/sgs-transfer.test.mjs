import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../extensions/sgs-chrome/transfer-core.js", import.meta.url), "utf8");
const sandbox = {};
sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox);
const core = sandbox.SgsTransferCore;

test("normalizes Thai/Arabic digits, Unicode compatibility forms and whitespace", () => {
  assert.equal(core.normalizeIdentifier(" ๑๒๓๔๕ "), "12345");
  assert.equal(core.normalizeIdentifier("١٢٣٤٥"), "12345");
  assert.equal(core.normalizeIdentifier(" 12  345 "), "12345");
});

test("normalizes exact student names without fuzzy matching", () => {
  assert.equal(core.normalizeName("  เด็กหญิง  ตัวอย่าง  "), "เด็กหญิง ตัวอย่าง");
  assert.equal(core.normalizeName("ＡＢＣ"), "abc");
});

test("matches names exactly and returns SGS row indexes even when row order differs", () => {
  const students = [{ name: "นักเรียน ก" }, { name: "นักเรียน ข" }];
  const rows = [["นักเรียน ข"], ["นักเรียน ก"]];
  const result = core.matchStudentsByExactName(students, rows, 0);
  assert.equal(result.status, "matched");
  assert.deepEqual(Array.from(result.rowIndexes), [1, 0]);
  assert.equal(core.matchStudentsByExactName(students, [["นักเรียน ก"], ["นักเรียน ข"]], 1).status, "missing-target-name");
});

test("rejects duplicate source names and duplicate names in the SGS table", () => {
  assert.equal(core.matchStudentsByExactName(
    [{ name: "นักเรียน ก" }, { name: " นักเรียน  ก " }],
    [["นักเรียน ก"], ["นักเรียน ข"]], 0
  ).status, "duplicate-source-name");
  assert.equal(core.matchStudentsByExactName(
    [{ name: "นักเรียน ก" }, { name: "นักเรียน ข" }],
    [["นักเรียน ก"], ["นักเรียน ก"]], 0
  ).status, "duplicate-target-name");
});

test("rejects missing, extra and blank SGS roster rows", () => {
  const students = [{ name: "นักเรียน ก" }, { name: "นักเรียน ข" }];
  assert.equal(core.matchStudentsByExactName(students, [["นักเรียน ก"]], 0).status, "not-found");
  assert.equal(core.matchStudentsByExactName(students, [["นักเรียน ก"], ["นักเรียน ค"]], 0).status, "not-found");
  assert.equal(core.matchStudentsByExactName(students, [["นักเรียน ก"], [""]], 0).status, "missing-target-name");
});

test("matches only the teacher-selected identity column", () => {
  const rows = [["1", "12345", "นักเรียน ก"], ["2", "67890", "นักเรียน ข"]];
  assert.deepEqual({ ...core.matchStudentRow({ studentNo: "12345" }, rows, "studentNo", 1) },
    { status: "matched", rowIndex: 0, matchedBy: "studentNo" });
  assert.equal(core.matchStudentRow({ studentNo: "12345" }, rows, "studentNo", 0).status, "not-found");
});

test("supports exact roll-number matching when that identity column is selected", () => {
  const rows = [["๑", "12345"], ["๒", "67890"]];
  assert.deepEqual({ ...core.matchStudentRow({ rollNo: "1" }, rows, "rollNo", 0) },
    { status: "matched", rowIndex: 0, matchedBy: "rollNo" });
});

test("rejects duplicate identifiers in the selected SGS column", () => {
  const rows = [["12345", "ก"], ["12345", "ข"]];
  assert.equal(core.matchStudentRow({ studentNo: "12345" }, rows, "studentNo", 0).status, "ambiguous");
});

test("rejects invalid identity fields and missing identifiers", () => {
  assert.equal(core.matchStudentRow({ studentNo: "1" }, [["1"]], "name", 0).status, "invalid-field");
  assert.equal(core.matchStudentRow({ studentNo: "1" }, [["1"]], "studentNo", -1).status, "invalid-column");
  assert.equal(core.matchStudentRow({ studentNo: "" }, [["1"]], "studentNo", 0).status, "missing-key");
});

test("only permits finite selected scores from 0 through 10", () => {
  assert.equal(core.isUsableScore(0), true);
  assert.equal(core.isUsableScore(10), true);
  assert.equal(core.isUsableScore(4.25), true);
  assert.equal(core.isUsableScore(null), false);
  assert.equal(core.isUsableScore(undefined), false);
  assert.equal(core.isUsableScore("5"), false);
  assert.equal(core.isUsableScore(Infinity), false);
  assert.equal(core.isUsableScore(-0.01), false);
  assert.equal(core.isUsableScore(10.01), false);
});

test("validates payload schema, period, identifiers and all score slots", () => {
  const base = {
    schema: "ngankhongkhru.sgs-transfer.v1",
    period: "MIDTERM",
    subjectId: "subject-1",
    subjectLabel: "ส23101 สังคมศึกษาพื้นฐาน",
    students: [{ studentNo: "12345", rollNo: "1", name: "นักเรียน ก", scores: { slot1: 5, slot2: 6, slot3: 7 } }]
  };
  assert.equal(core.validatePayload(base), null);
  assert.match(core.validatePayload({ ...base, period: "UNKNOWN" }), /ภาคเรียน/);
  assert.match(core.validatePayload({ ...base, subjectId: "all" }), /หนึ่งรายวิชา/);
  assert.match(core.validatePayload({ ...base, students: [{ ...base.students[0], studentNo: "", rollNo: "" }] }), /ไม่มีทั้งรหัส/);
  assert.match(core.validatePayload({ ...base, students: [{ ...base.students[0], scores: { slot1: 5, slot2: 6 } }] }), /ครบทั้ง 3/);
  assert.match(core.validatePayload({ ...base, students: [{ ...base.students[0], scores: { slot1: "5", slot2: 6, slot3: 7 } }] }), /0–10/);
});

test("rejects duplicate student numbers and duplicate roll numbers independently", () => {
  const first = { studentNo: "12345", rollNo: "1", name: "ก", scores: { slot1: 5, slot2: 6, slot3: 7 } };
  const secondSameId = { ...first, rollNo: "2", name: "ข" };
  const secondSameRoll = { ...first, studentNo: "67890", name: "ข" };
  const base = { schema: "ngankhongkhru.sgs-transfer.v1", period: "MIDTERM", subjectId: "subject-1", subjectLabel: "ส23101 สังคมศึกษาพื้นฐาน", students: [first] };
  assert.match(core.validatePayload({ ...base, students: [first, secondSameId] }), /รหัสนักเรียนซ้ำ/);
  assert.match(core.validatePayload({ ...base, students: [first, secondSameRoll] }), /เลขที่ซ้ำ/);
});

test("rejects scores outside 0 to 10 and non-finite scores", () => {
  const student = { studentNo: "12345", rollNo: "1", name: "ก", scores: { slot1: 5, slot2: 6, slot3: 7 } };
  const base = { schema: "ngankhongkhru.sgs-transfer.v1", period: "MIDTERM", subjectId: "subject-1", subjectLabel: "ส23101 สังคมศึกษาพื้นฐาน", students: [student] };
  assert.match(core.validatePayload({ ...base, students: [{ ...student, scores: { ...student.scores, slot1: 11 } }] }), /0–10/);
  assert.match(core.validatePayload({ ...base, students: [{ ...student, scores: { ...student.scores, slot1: Infinity } }] }), /0–10/);
});

test("extension manifest is valid and restricted to SGS", async () => {
  const manifestText = await readFile(new URL("../extensions/sgs-chrome/manifest.json", import.meta.url), "utf8");
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.host_permissions.includes("https://sgs.bopp-obec.info/sgs/*"));
  assert.deepEqual(manifest.permissions, []);
  assert.deepEqual(manifest.content_scripts[0].js, ["transfer-core.js", "content.js"]);
});
