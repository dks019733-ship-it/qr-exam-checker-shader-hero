(() => {
  "use strict";

  const SGS_ORIGIN = "https://sgs.bopp-obec.info";
  const MOCK_ORIGIN = "https://ngankhongkhru-git-feature-sgs-chrome-e-c8def5-dks019733-ship-it.vercel.app";
  const MOCK_PATH = "/dashboard/gradebook/sgs/mock";

  function normalizeName(value) {
    return String(value ?? "").normalize("NFKC")
      .replace(/[\\u200B-\\u200D\\uFEFF]/g, "")
      .replace(/\\s+/gu, " ").trim().toLocaleLowerCase("th");
  }

  function isMockTargetUrl(value) {
    try {
      const url = new URL(String(value));
      return url.origin === MOCK_ORIGIN &&
        (url.pathname === MOCK_PATH || url.pathname.startsWith(MOCK_PATH + "/"));
    } catch {
      return false;
    }
  }

  function isAllowedTargetUrl(value) {
    try {
      const url = new URL(String(value));
      if (url.protocol !== "https:") return false;
      if (url.origin === SGS_ORIGIN) return url.pathname.startsWith("/sgs/");
      return isMockTargetUrl(url.href);
    } catch {
      return false;
    }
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
    isMockTargetUrl,
    isAllowedTargetUrl,
    matchStudentsByExactName
  });
})();
