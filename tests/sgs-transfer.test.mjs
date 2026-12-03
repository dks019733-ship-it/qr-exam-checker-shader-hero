import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../extensions/sgs-chrome/transfer-core.js", import.meta.url), "utf8");
const sandbox = {};
sandbox.globalThis = sandbox;
sandbox.URL = URL;
vm.runInNewContext(source, sandbox);
const core = sandbox.SgsTransferCore;
const mockOrigin = "https://ngankhongkhru-git-feature-sgs-chrome-e-c8def5-dks019733-ship-it.vercel.app";

test("normalizes Unicode compatibility forms, zero-width characters and whitespace", () => {
  assert.equal(core.normalizeName("  เด็กหญิง\u200B  ตัวอย่าง  "), "เด็กหญิง ตัวอย่าง");
  assert.equal(core.normalizeName("ＡＢＣ"), "abc");
});

test("matches exact names and returns row indexes even when target row order differs", () => {
  const students = [{ name: "นักเรียน ก" }, { name: "นักเรียน ข" }];
  const rows = [["นักเรียน ข"], ["นักเรียน ก"]];
  const result = core.matchStudentsByExactName(students, rows, 0);
  assert.equal(result.status, "matched");
  assert.deepEqual(Array.from(result.rowIndexes), [1, 0]);
});

test("does not fuzzy-match names with different characters", () => {
  assert.equal(core.matchStudentsByExactName([{ name: "นักเรียน ก" }], [["นักเรียน ก."]], 0).status, "not-found");
});

test("rejects duplicate names in the copied score list", () => {
  assert.equal(core.matchStudentsByExactName(
    [{ name: "นักเรียน ก" }, { name: " นักเรียน  ก " }],
    [["นักเรียน ก"], ["นักเรียน ข"]], 0
  ).status, "duplicate-source-name");
});

test("rejects duplicate names in the target table", () => {
  assert.equal(core.matchStudentsByExactName(
    [{ name: "นักเรียน ก" }, { name: "นักเรียน ข" }],
    [["นักเรียน ก"], ["นักเรียน ก"]], 0
  ).status, "duplicate-target-name");
});

test("rejects missing, extra and blank target rows", () => {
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

test("allows only the real SGS entry origin and the exact Preview Mock route", () => {
  assert.equal(core.isAllowedTargetUrl("https://sgs.bopp-obec.info/sgs/teacher/score"), true);
  assert.equal(core.isAllowedTargetUrl("http://sgs.bopp-obec.info/sgs/teacher/score"), false);
  assert.equal(core.isAllowedTargetUrl("https://sgs.bopp-obec.info.evil.test/sgs/teacher/score"), false);
  assert.equal(core.isAllowedTargetUrl(mockOrigin + "/dashboard/gradebook/sgs/mock"), true);
  assert.equal(core.isAllowedTargetUrl(mockOrigin + "/dashboard/gradebook/sgs/mock?case=normal"), true);
  assert.equal(core.isAllowedTargetUrl(mockOrigin + "/dashboard/gradebook/sgs/mock-evil"), false);
  assert.equal(core.isAllowedTargetUrl("https://another-project.vercel.app/dashboard/gradebook/sgs/mock"), false);
});

test("manifest permissions and content-script matches are limited to SGS and the exact Preview Mock path", async () => {
  const manifest = JSON.parse(await readFile(new URL("../extensions/sgs-chrome/manifest.json", import.meta.url), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, []);
  assert.deepEqual(manifest.host_permissions, [
    "https://sgs.bopp-obec.info/sgs/*",
    mockOrigin + "/dashboard/gradebook/sgs/mock*"
  ]);
  assert.deepEqual(manifest.content_scripts[0].matches, manifest.host_permissions);
  assert.deepEqual(manifest.content_scripts[0].js, ["transfer-core.js", "content.js"]);
});

test("Mock Lab uses synthetic data and does not call a score-writing API", async () => {
  const page = await readFile(new URL("../components/sgs-mock-lab.tsx", import.meta.url), "utf8");
  assert.match(page, /นักเรียนทดสอบ ก/);
  assert.match(page, /navigator\.clipboard\.writeText/);
  assert.match(page, /ข้อมูลจำลองเท่านั้น/);
  assert.doesNotMatch(page, /fetch\s*\(/);
  assert.doesNotMatch(page, /api\/gradebook\/scores/);
  assert.match(page, /disabled=\{scenario === "disabled" && index === 3\}/);
  assert.match(page, /colSpan=\{scenario === "merged" && index === 0 \? 2 : 1\}/);
});
test("Mock Lab route is server-restricted to the owner account", async () => {
  const route = await readFile(new URL("../app/(dashboard)/dashboard/gradebook/sgs/mock/page.tsx", import.meta.url), "utf8");
  assert.ok(route.includes("SgsMockLab"));
  assert.ok(route.includes("await auth()"));
  assert.ok(route.includes("session?.user?.email?.trim().toLowerCase()"));
  assert.ok(route.includes("email !== ALLOWED_EMAIL"));
  assert.ok(route.includes("notFound()"));
  assert.doesNotMatch(route, /FeatureAvailabilityGate/);
});

test("SGS Test Lab link is hidden unless the server grants owner access", async () => {
  const page = await readFile(new URL("../components/sgs-score-prep.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("canAccessTestLab = false"));
  assert.ok(page.includes('canAccessTestLab && <Link href="/dashboard/gradebook/sgs/mock"'));
});
