(() => {
  "use strict";

  function normalizeName(value) {
    return String(value ?? "").normalize("NFKC")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\s+/gu, " ").trim().toLocaleLowerCase("th");
  }

  function matchStudentsByExactName(students, rows, columnIndex) {
    if (!Array.isArray(students) || !Array.isArray(rows) || students.length === 0 || rows.length === 0) {
      return { status: "invalid-input" };
    }
    if (!Number.isInteger(columnIndex) || columnIndex < 0) return { status: "invalid-column" };

    const sourceNames = students.map((student) => normalizeName(student?.name));
    if (sourceNames.some((name) => !name)) return { status: "missing-source-name" };
    const sourceSet = new Set(sourceNames);
    if (sourceSet.size !== sourceNames.length) return { status: "duplicate-source-name" };

    const targetNames = rows.map((row) => normalizeName(row?.[columnIndex]));
    const missingRow = targetNames.findIndex((name) => !name);
    if (missingRow !== -1) return { status: "missing-target-name", rowIndex: missingRow };

    const targetMap = new Map();
    for (let index = 0; index < targetNames.length; index += 1) {
      const name = targetNames[index];
      if (targetMap.has(name)) return { status: "duplicate-target-name", rowIndex: index, name };
      targetMap.set(name, index);
    }

    const missing = sourceNames.filter((name) => !targetMap.has(name));
    if (missing.length) return { status: "not-found", names: missing };
    const extra = targetNames.filter((name) => !sourceSet.has(name));
    if (extra.length) return { status: "unexpected-name", names: extra };
    if (students.length !== rows.length) return { status: "count-mismatch" };

    return {
      status: "matched",
      rowIndexes: sourceNames.map((name) => targetMap.get(name))
    };
  }

  globalThis.SgsTransferCore = Object.freeze({
    normalizeName,
    matchStudentsByExactName
  });
})();
