import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../extensions/sgs-chrome/transfer-core.js", import.meta.url), "utf8");
const sandbox = {};
sandbox.globalThis = sandbox;
vm.runInNewContext(source, sandbox);
const core = sandbox.SgsTransferCore;

test("normalizes Unicode compatibility forms, zero-width characters and whitespace", () => {
  assert.equal(core.normalizeName("  เด็กหญิง\u200B  ตัวอย่าง  "), "เด็กหญิง ตัวอย่าง");
  assert.equal(core.normalizeName("ＡＢＣ"), "abc");
});

test("matches exact names and returns row indexes even when SGS row order differs", () => {
  const students = [{ name: "นักเรียน ก" }, { name: "นักเรียน ข" }];
  const rows = [["นักเรียน ข"], ["นักเรียน ก"]];
  const result = core.matchStudentsByExactName(students, rows, 0);
  assert.equal(result.status, "matched");
  assert.deepEqual(Array.from(result.rowIndexes), [1, 0]);
});

test("does not fuzzy-match names with different characters", () => {
  const students = [{ name: "นักเรียน ก" }];
  assert.equal(core.matchStudentsByExactName(students, [["นักเรียน ก."]], 0).status, "not-found");
});

test("rejects duplicate names in the copied score list", () => {
  assert.equal(core.matchStudentsByExactName(
    [{ name: "นักเรียน ก" }, { name: " นักเรียน  ก " }],
    [["นักเรียน ก"], ["นักเรียน ข"]], 0
  ).status, "duplicate-source-name");
});

test("rejects duplicate names in the SGS table", () => {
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

test("rejects invalid input and invalid name-column indexes", () => {
  assert.equal(core.matchStudentsByExactName([], [["นักเรียน ก"]], 0).status, "invalid-input");
  assert.equal(core.matchStudentsByExactName([{ name: "" }], [["นักเรียน ก"]], 0).status, "missing-source-name");
  assert.equal(core.matchStudentsByExactName([{ name: "นักเรียน ก" }], [["นักเรียน ก"]], -1).status, "invalid-column");
});

test("extension manifest is permission-minimal and restricted to SGS", async () => {
  const manifestText = await readFile(new URL("../extensions/sgs-chrome/manifest.json", import.meta.url), "utf8");
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, []);
  assert.deepEqual(manifest.host_permissions, ["https://sgs.bopp-obec.info/sgs/*"]);
  assert.deepEqual(manifest.content_scripts[0].matches, ["https://sgs.bopp-obec.info/sgs/*"]);
  assert.deepEqual(manifest.content_scripts[0].js, ["transfer-core.js", "content.js"]);
});
