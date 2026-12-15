import test from "node:test";
import assert from "node:assert/strict";
import { capSectionItems, countSectionItems } from "../lib/ai-material-count.ts";

test("caps excess AI activities to the teacher-selected count across sections", () => {
  const sections = [
    { heading: "ตอนที่ 1", items: ["ก", "ข", "ค"] },
    { heading: "ตอนที่ 2", items: ["ง", "จ", "ฉ", "ช"] },
    { heading: "ตอนที่ 3", items: ["ซ", "ฌ", "ญ", "ฎ"] },
  ];

  const normalized = capSectionItems(sections, 10);

  assert.equal(countSectionItems(normalized), 10);
  assert.deepEqual(normalized.map((section) => section.items.length), [3, 4, 3]);
  assert.equal(normalized[2].items.at(-1), "ญ");
});

test("keeps exact-count AI activities unchanged", () => {
  const sections = [{ heading: "แบบฝึกหัด", items: ["1", "2", "3"] }];
  assert.deepEqual(capSectionItems(sections, 3), sections);
});

test("does not invent missing AI activities", () => {
  const sections = [{ heading: "แบบฝึกหัด", items: ["1", "2"] }];
  const normalized = capSectionItems(sections, 3);
  assert.equal(countSectionItems(normalized), 2);
});
