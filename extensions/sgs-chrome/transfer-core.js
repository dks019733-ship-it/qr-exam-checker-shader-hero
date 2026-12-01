(() => {
  "use strict";

  function normalizeDigits(value) {
    return String(value ?? "")
      .replace(/[๐-๙]/g, (digit) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(digit)))
      .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)));
  }

  function normalizeIdentifier(value) {
    return normalizeDigits(value).normalize("NFKC").trim().replace(/\s+/gu, "");
  }

  function normalizeName(value) {
    return String(value ?? "").normalize("NFKC")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\s+/gu, " ").trim().toLocaleLowerCase("th");
  }

  function matchStudentRow(student, rows, field, columnIndex) {
    if (field !== "studentNo" && field !== "rollNo") return { status: "invalid-field" };
    if (!Number.isInteger(columnIndex) || columnIndex < 0) return { status: "invalid-column" };
    const key = normalizeIdentifier(student?.[field]);
    if (!key) return { status: "missing-key" };
    const matches = [];
    rows.forEach((row, index) => {
      if (normalizeIdentifier(row?.[columnIndex]) === key) matches.push(index);
    });
    if (matches.length > 1) return { status: "ambiguous" };
    if (matches.length === 0) return { status: "not-found" };
    return { status: "matched", rowIndex: matches[0], matchedBy: field };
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

  function isUsableScore(score) {
    return typeof score === "number" && Number.isFinite(score) && score >= 0 && score <= 10;
  }

  function validatePayload(payload) {
    if (!payload || payload.schema !== "ngankhongkhru.sgs-transfer.v1" ||
        !Array.isArray(payload.students) || payload.students.length === 0 ||
        payload.students.length > 1000) return "รูปแบบชุดคะแนนไม่ถูกต้อง";
    if (payload.period !== "MIDTERM" && payload.period !== "AFTER_MIDTERM") {
      return "ไม่พบข้อมูลภาคเรียนที่ถูกต้องในชุดคะแนน";
    }
    if (typeof payload.subjectId !== "string" || !payload.subjectId.trim() ||
        payload.subjectId === "all" || typeof payload.subjectLabel !== "string" || !payload.subjectLabel.trim()) {
      return "ต้องเลือกเพียงหนึ่งรายวิชาก่อนส่งคะแนนเข้า SGS";
    }

    const studentNos = new Set();
    const rollNos = new Set();
    for (const student of payload.students) {
      if (!student || typeof student !== "object" ||
          typeof student.name !== "string" || !student.name.trim() ||
          !student.scores || typeof student.scores !== "object") {
        return "ข้อมูลนักเรียนไม่ครบถ้วน";
      }

      const studentNo = normalizeIdentifier(student.studentNo);
      const rollNo = normalizeIdentifier(student.rollNo);
      if (!studentNo && !rollNo) return "พบนักเรียนที่ไม่มีทั้งรหัสนักเรียนและเลขที่";
      if (studentNo && studentNos.has(studentNo)) return "พบรหัสนักเรียนซ้ำในชุดข้อมูล";
      if (rollNo && rollNos.has(rollNo)) return "พบเลขที่ซ้ำในชุดข้อมูล";
      if (studentNo) studentNos.add(studentNo);
      if (rollNo) rollNos.add(rollNo);

      for (const key of ["slot1", "slot2", "slot3"]) {
        if (!Object.prototype.hasOwnProperty.call(student.scores, key)) {
          return "ข้อมูลคะแนนไม่ครบทั้ง 3 ชุด";
        }
        const score = student.scores[key];
        if (score !== null && score !== undefined &&
            (typeof score !== "number" || !Number.isFinite(score) || score < 0 || score > 10)) {
          return "พบคะแนนที่ไม่อยู่ในช่วง 0–10";
        }
      }
    }
    return null;
  }

  globalThis.SgsTransferCore = Object.freeze({
    normalizeDigits,
    normalizeIdentifier,
    normalizeName,
    matchStudentRow,
    matchStudentsByExactName,
    isUsableScore,
    validatePayload
  });
})();
