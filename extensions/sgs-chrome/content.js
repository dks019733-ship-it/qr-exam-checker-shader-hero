(() => {
  "use strict";
  if (globalThis.__sgsScoreTransferInstalled) return;
  const core = globalThis.SgsTransferCore;
  if (!core) return;
  globalThis.__sgsScoreTransferInstalled = true;
  let panelHost = null;

  function editableInput(cell) {
    return [...cell.querySelectorAll("input,textarea")].find((input) => {
      const supportedType = input.tagName === "TEXTAREA" ||
        ["text", "number", "tel", "search"].includes(String(input.type || "text").toLowerCase());
      return supportedType && !input.disabled && !input.readOnly &&
        input.getAttribute("aria-hidden") !== "true" && input.getClientRects().length > 0;
    }) || null;
  }

  function directRows(table) {
    return [
      ...table.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr, :scope > tr")
    ].filter((row) => row.getClientRects().length > 0);
  }

  function findTables() {
    return [...document.querySelectorAll("table")].map((table) => {
      const rows = directRows(table);
      const inputRows = rows.filter((row) => [...row.cells].some((cell) => editableInput(cell)));
      const headerRows = rows.filter((row) => row.querySelector(":scope > th"));
      const header = headerRows.sort((a, b) => b.cells.length - a.cells.length)[0] || null;
      return { table, rows, inputRows, header };
    }).filter((item) => item.inputRows.length > 0);
  }

  function make(tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function readCell(cell) {
    if (!cell) return "";
    const text = (cell.innerText || cell.textContent || "").trim();
    if (text) return text;
    const control = editableInput(cell);
    return control ? String(control.value || "").trim() : "";
  }

  function getColumns(found) {
    const maxCells = Math.max(
      found.header ? found.header.cells.length : 0,
      ...found.inputRows.map((row) => row.cells.length)
    );
    const simpleHeader = Boolean(found.header) &&
      [...found.header.cells].every((cell) => cell.colSpan === 1 && cell.rowSpan === 1) &&
      found.header.cells.length === maxCells;
    const all = [];
    const destinations = [];
    for (let index = 0; index < maxCells; index += 1) {
      const header = simpleHeader ? readCell(found.header.cells[index]) : "";
      const label = (header || ("คอลัมน์ " + (index + 1) + " — โปรดตรวจตำแหน่งกับตารางจริง")).slice(0, 70);
      all.push({ index, label });
      if (found.inputRows.some((row) => editableInput(row.cells[index]))) destinations.push({ index, label });
    }
    return { all, destinations };
  }

  function closePanel() {
    if (panelHost) panelHost.remove();
    panelHost = null;
  }

  function showPanel(payload) {
    closePanel();
    const validationError = core.validatePayload(payload);
    if (validationError) {
      window.alert(validationError);
      return;
    }

    const tables = findTables();
    if (!tables.length) {
      window.alert("ไม่พบตารางที่มีช่องกรอกคะแนนที่มองเห็นได้ ระบบจะไม่แก้ไขข้อมูล");
      return;
    }

    const shadowHost = document.createElement("div");
    shadowHost.id = "sgs-score-transfer-host";
    shadowHost.style.cssText = "position:fixed;z-index:2147483647;inset:12px 12px auto auto;";
    document.documentElement.appendChild(shadowHost);
    panelHost = shadowHost;
    const root = shadowHost.attachShadow({ mode: "open" });
    const style = make("style");
    style.textContent = ":host{all:initial}.panel{font:13px/1.45 system-ui,sans-serif;color:#233128;background:#fff;border:1px solid #cfd8cf;border-radius:12px;box-shadow:0 12px 42px #0003;width:min(560px,calc(100vw - 24px));max-height:86vh;display:flex;flex-direction:column;overflow:hidden}.top{padding:13px 15px;background:#edf2ec;border-bottom:1px solid #dce4dc}.top strong{font-size:15px}.top p{margin:4px 0 0;color:#58665b;font-size:11px}.body{padding:13px 15px;overflow:auto}.field{display:grid;gap:5px;margin-bottom:10px}.field label{font-weight:700;font-size:12px}.field select{padding:8px;border:1px solid #cbd5cb;border-radius:7px;background:#fff;color:#243128;max-width:100%}.summary{font-size:11px;color:#58665b;margin:5px 0 10px}.list{max-height:220px;overflow:auto;border:1px solid #e0e5df;border-radius:8px}.item{display:grid;grid-template-columns:1fr auto;gap:8px;padding:7px 9px;border-bottom:1px solid #edf0ec}.item:last-child{border:0}.name{font-weight:600}.detail{font-size:10px;color:#667368}.score{font-variant-numeric:tabular-nums;font-weight:700}.warning{margin:10px 0;padding:9px;border-radius:7px;background:#fff5df;color:#77571c;font-size:11px}.error{background:#fff0ee;color:#8d3024}.success{background:#edf6ee;color:#285b35}.actions{display:flex;gap:8px;padding:12px 15px;border-top:1px solid #e2e7e1}.actions button{border:0;border-radius:8px;padding:9px 12px;font-weight:700;cursor:pointer}.apply{background:#385b43;color:white;flex:1}.cancel{background:#edf0ec;color:#334137}.apply:disabled{opacity:.45;cursor:not-allowed}";
    root.append(style);

    const panel = make("section", undefined, "panel");
    const top = make("div", undefined, "top");
    top.append(make("strong", "ตรวจสอบก่อนกรอกคะแนน SGS"));
    top.append(make("p", (payload.className || "ไม่ระบุห้อง") + " · " + (payload.subjectLabel || "ไม่ระบุวิชา") +
      " · " + payload.students.length + " คน · " + (payload.periodLabel || payload.period || "")));
    panel.append(top);

    const body = make("div", undefined, "body");
    const tableField = make("div", undefined, "field");
    tableField.append(make("label", "1. เลือกตารางคะแนนใน SGS"));
    const tableSelect = make("select");
    tableSelect.setAttribute("aria-label", "เลือกตารางคะแนน SGS");
    const tablePlaceholder = make("option", "— เลือกตารางคะแนน —");
    tablePlaceholder.value = "";
    tablePlaceholder.disabled = true;
    tableSelect.append(tablePlaceholder);
    tables.forEach((candidate, index) => {
      const heading = (candidate.table.caption?.innerText || candidate.header?.innerText || "")
        .trim().replace(/\s+/g, " ").slice(0, 55);
      const option = make("option", "ตาราง " + (index + 1) + " · " + candidate.inputRows.length + " แถว · " + (heading || "ไม่พบชื่อ"));
      option.value = String(index);
      tableSelect.append(option);
    });
    tableField.append(tableSelect);
    body.append(tableField);

    const identityTypeField = make("div", undefined, "field");
    identityTypeField.append(make("label", "2. คอลัมน์นี้เก็บข้อมูลชนิดใด"));
    const identityType = make("select");
    identityType.setAttribute("aria-label", "ชนิดรหัสสำหรับจับคู่");
    const identityTypePlaceholder = make("option", "— เลือกชนิดรหัส —");
    identityTypePlaceholder.value = "";
    identityTypePlaceholder.disabled = true;
    identityType.append(identityTypePlaceholder);
    [["studentNo", "รหัสประจำตัวนักเรียน"], ["rollNo", "เลขที่นักเรียน"]].forEach(([value, label]) => {
      const option = make("option", label);
      option.value = value;
      identityType.append(option);
    });
    identityTypeField.append(identityType);
    body.append(identityTypeField);

    const identityColumnField = make("div", undefined, "field");
    identityColumnField.append(make("label", "3. เลือกคอลัมน์รหัสนักเรียนใน SGS"));
    const identityColumn = make("select");
    identityColumn.setAttribute("aria-label", "คอลัมน์รหัสนักเรียน SGS");
    identityColumnField.append(identityColumn);
    body.append(identityColumnField);

    const destinationField = make("div", undefined, "field");
    destinationField.append(make("label", "4. เลือกคอลัมน์คะแนนปลายทาง"));
    const destinationSelect = make("select");
    destinationSelect.setAttribute("aria-label", "คอลัมน์คะแนนปลายทาง SGS");
    destinationField.append(destinationSelect);
    body.append(destinationField);

    const slotField = make("div", undefined, "field");
    slotField.append(make("label", "5. เลือกชุดคะแนนจากเว็บสมุดคะแนน"));
    const slotSelect = make("select");
    const slotPlaceholder = make("option", "— เลือกชุดคะแนน —");
    slotPlaceholder.value = "";
    slotPlaceholder.disabled = true;
    slotSelect.append(slotPlaceholder);
    [["slot1", "คะแนนช่อง 1"], ["slot2", "คะแนนช่อง 2"], ["slot3", "คะแนนช่อง 3"]].forEach(([value, label]) => {
      const option = make("option", label);
      option.value = value;
      slotSelect.append(option);
    });
    slotField.append(slotSelect);
    body.append(slotField);

    const summary = make("p", "กำลังตรวจสอบตาราง", "summary");
    body.append(summary);
    const warning = make("div", "ตรวจสอบห้อง วิชา ภาคเรียน คอลัมน์รหัส และคอลัมน์คะแนนให้ตรงกันก่อนยืนยัน", "warning");
    body.append(warning);
    const list = make("div", undefined, "list");
    body.append(list);
    panel.append(body);

    const actions = make("div", undefined, "actions");
    const cancel = make("button", "ปิด", "cancel");
    cancel.type = "button";
    cancel.addEventListener("click", closePanel);
    const apply = make("button", "ยืนยันกรอกคะแนน", "apply");
    apply.type = "button";
    apply.disabled = true;
    actions.append(cancel, apply);
    panel.append(actions);
    root.append(panel);

    let found = null;
    let columnOptions = { all: [], destinations: [] };
    let plan = [];
    let reviewedRows = [];
    let reviewedIdentityValues = [];
    let reviewedHeaderValues = [];
    let reviewedIdentityIndex = -1;
    let reviewedDestinationIndex = -1;
    let hasBlockingIssue = true;

    function populateColumns() {
      found = tableSelect.value === "" ? null : tables[Number(tableSelect.value)];
      identityColumn.replaceChildren();
      destinationSelect.replaceChildren();
      const identityPlaceholder = make("option", "— เลือกคอลัมน์รหัส —");
      identityPlaceholder.value = "";
      identityPlaceholder.disabled = true;
      identityColumn.append(identityPlaceholder);
      const destinationPlaceholder = make("option", "— เลือกคอลัมน์คะแนน —");
      destinationPlaceholder.value = "";
      destinationPlaceholder.disabled = true;
      destinationSelect.append(destinationPlaceholder);
      columnOptions = found ? getColumns(found) : { all: [], destinations: [] };
      columnOptions.all.forEach((column) => {
        const option = make("option", column.label);
        option.value = String(column.index);
        identityColumn.append(option);
      });
      columnOptions.destinations.forEach((column) => {
        const option = make("option", column.label);
        option.value = String(column.index);
        destinationSelect.append(option);
      });
      if (!found) {
        summary.textContent = "กรุณาเลือกตารางคะแนนก่อน";
        apply.disabled = true;
      } else if (!columnOptions.destinations.length) {
        summary.textContent = "ตารางนี้ไม่มีช่องคะแนนที่แก้ไขได้";
        apply.disabled = true;
      }
    }

    function buildPlan() {
      plan = [];
      reviewedRows = [];
      reviewedIdentityValues = [];
      reviewedHeaderValues = [];
      reviewedIdentityIndex = -1;
      reviewedDestinationIndex = -1;
      list.replaceChildren();
      hasBlockingIssue = false;
      if (!found || !columnOptions.destinations.length ||
          identityType.value === "" || identityColumn.value === "" ||
          destinationSelect.value === "" || slotSelect.value === "") {
        hasBlockingIssue = true;
        summary.textContent = "กรุณาเลือกตาราง ชนิดและคอลัมน์รหัส คอลัมน์คะแนน และชุดคะแนนให้ครบ";
        warning.className = "warning";
        warning.textContent = "ระบบจะไม่เลือกตารางหรือคอลัมน์แทนครู";
        apply.disabled = true;
        return;
      }

      const identityIndex = Number(identityColumn.value);
      const destinationIndex = Number(destinationSelect.value);
      const identityField = identityType.value;
      const slot = slotSelect.value;
      if (identityIndex === destinationIndex) {
        hasBlockingIssue = true;
        summary.textContent = "คอลัมน์รหัสนักเรียนและคอลัมน์คะแนนต้องเป็นคนละคอลัมน์";
        warning.className = "warning error";
        warning.textContent = "เลือกคอลัมน์ปลายทางใหม่ ระบบจะไม่เขียนทับคอลัมน์รหัส";
        apply.disabled = true;
        return;
      }
      const rows = found.inputRows;
      const rowValues = rows.map((row) => [...row.cells].map(readCell));
      reviewedRows = rows.slice();
      reviewedIdentityValues = rowValues.map((row) => core.normalizeIdentifier(row[identityIndex]));
      reviewedHeaderValues = found.header ? [...found.header.cells].map(readCell) : [];
      reviewedIdentityIndex = identityIndex;
      reviewedDestinationIndex = destinationIndex;
      const seenRows = new Set();
      let unmatched = 0;
      let ambiguous = 0;
      let skipped = 0;

      payload.students.forEach((student) => {
        const match = core.matchStudentRow(student, rowValues, identityField, identityIndex);
        if (match.status !== "matched" || seenRows.has(match.rowIndex)) {
          if (match.status === "ambiguous" || seenRows.has(match.rowIndex)) ambiguous += 1;
          else unmatched += 1;
          const item = make("div", undefined, "item");
          item.append(make("span", student.name, "name"),
            make("span", match.status === "ambiguous" ? "รหัสซ้ำในตาราง" : "ไม่พบรหัสตรงกัน", "detail"));
          list.append(item);
          return;
        }
        seenRows.add(match.rowIndex);
        const score = student.scores[slot];
        if (score === null || score === undefined) {
          skipped += 1;
          hasBlockingIssue = true;
          const item = make("div", undefined, "item");
          item.append(make("span", student.name, "name"),
            make("span", "ไม่มีคะแนนในชุดนี้ — ต้องแก้ข้อมูลก่อน", "detail"));
          list.append(item);
          return;
        }
        const row = rows[match.rowIndex];
        const cell = row.cells[destinationIndex];
        const input = editableInput(cell);
        if (!input) {
          unmatched += 1;
          const item = make("div", undefined, "item");
          item.append(make("span", student.name, "name"), make("span", "ช่องคะแนนแก้ไขไม่ได้", "detail"));
          list.append(item);
          return;
        }
        const entry = {
          student,
          row,
          identityCell: row.cells[identityIndex],
          identityValue: readCell(row.cells[identityIndex]),
          input,
          oldValue: String(input.value ?? ""),
          value: String(score)
        };
        plan.push(entry);
        const item = make("div", undefined, "item");
        const details = make("div");
        details.append(make("div", student.name, "name"),
          make("div", "เลขที่ " + (student.rollNo || "-") + " · รหัส " + (student.studentNo || "-"), "detail"));
        item.append(details, make("span", (entry.oldValue || "ว่าง") + " → " + entry.value, "score"));
        list.append(item);
      });

      const expected = payload.students.length;
      const matched = seenRows.size;
      const tableIdentityCount = rowValues.filter((row) => core.normalizeIdentifier(row[identityIndex])).length;
      const extraRows = tableIdentityCount > expected;
      if (matched !== expected || tableIdentityCount !== expected || unmatched > 0 || ambiguous > 0) hasBlockingIssue = true;
      const sampleIds = rowValues.slice(0, 4)
        .map((row) => core.normalizeIdentifier(row[identityIndex]))
        .filter(Boolean).join(", ");
      summary.textContent = "จับคู่ด้วย " + (identityField === "studentNo" ? "รหัสนักเรียน" : "เลขที่") +
        " · ตัวอย่างในคอลัมน์: " + (sampleIds || "ไม่มีข้อมูล") +
        " · จับคู่ได้ " + matched + "/" + expected + " คน · เตรียมกรอก " + plan.length +
        " ช่อง · เว้นคะแนนว่าง " + skipped + " คน · ไม่พบ/แก้ไขไม่ได้ " + unmatched + " · รหัสซ้ำ/จับคู่ซ้ำ " + ambiguous +
        (extraRows ? " · พบแถวที่มีรหัสเกินชุดข้อมูล " + (tableIdentityCount - expected) : "");
      warning.className = "warning" + (hasBlockingIssue ? " error" : "");
      warning.textContent = hasBlockingIssue
        ? "จำนวนรายชื่อต้องตรงกัน จับคู่ได้ครบโดยไม่ซ้ำ และนักเรียนทุกคนต้องมีคะแนน ระบบจะไม่อนุญาตให้กรอกเมื่อข้อมูลไม่ครบ"
        : "ตรวจสอบรายการทุกคน รวมถึงค่าก่อนและหลังกรอก หากห้อง วิชา ภาคเรียน หรือคอลัมน์ไม่ตรง ห้ามยืนยัน";
      apply.disabled = hasBlockingIssue || plan.length === 0;
    }

    tableSelect.addEventListener("change", () => {
      populateColumns();
      buildPlan();
    });
    identityType.addEventListener("change", buildPlan);
    identityColumn.addEventListener("change", buildPlan);
    destinationSelect.addEventListener("change", buildPlan);
    slotSelect.addEventListener("change", buildPlan);
    populateColumns();
    buildPlan();

    apply.addEventListener("click", () => {
      if (apply.disabled || hasBlockingIssue || !plan.length) return;
      if (!window.location.href.startsWith("https://sgs.bopp-obec.info/sgs/") || !found.table.isConnected) {
        warning.className = "warning error";
        warning.textContent = "หน้า SGS หรือตารางเปลี่ยนไปแล้ว กรุณาเริ่มตรวจสอบใหม่";
        apply.disabled = true;
        return;
      }

      const currentRows = directRows(found.table).filter((row) =>
        [...row.cells].some((cell) => editableInput(cell))
      );
      const rowStructureChanged = currentRows.length !== reviewedRows.length ||
        currentRows.some((row, index) => row !== reviewedRows[index]);
      const identityValuesChanged = currentRows.some((row, index) =>
        core.normalizeIdentifier(readCell(row.cells[reviewedIdentityIndex])) !== reviewedIdentityValues[index]
      );
      const headerChanged = Boolean(found.header) && (
        !found.header.isConnected ||
        [...found.header.cells].map(readCell).some((value, index) => value !== reviewedHeaderValues[index]) ||
        found.header.cells.length !== reviewedHeaderValues.length
      );
      const stale = rowStructureChanged || identityValuesChanged || headerChanged ||
        Number(identityColumn.value) !== reviewedIdentityIndex ||
        Number(destinationSelect.value) !== reviewedDestinationIndex ||
        plan.some((entry) =>
          !entry.input.isConnected || !entry.row.isConnected ||
          !entry.row.cells[reviewedDestinationIndex]?.contains(entry.input) ||
          entry.row.cells[reviewedIdentityIndex] !== entry.identityCell ||
          entry.input.disabled || entry.input.readOnly ||
          readCell(entry.identityCell) !== entry.identityValue ||
          String(entry.input.value ?? "") !== entry.oldValue
        );
      if (stale) {
        warning.className = "warning error";
        warning.textContent = "ข้อมูลในตารางเปลี่ยนหลังตรวจสอบ กรุณาปิดแล้วเริ่มตรวจสอบใหม่เพื่อป้องกันการกรอกผิดคน";
        apply.disabled = true;
        return;
      }

      const selectedColumn = columnOptions.destinations.find((column) => column.index === Number(destinationSelect.value));
      const confirmText = "ยืนยันกรอก " + plan.length + " คน ลงใน " + (selectedColumn?.label || "คอลัมน์ที่เลือก") +
        " ใช่หรือไม่?\nห้ามยืนยันหากห้อง วิชา ภาคเรียน หรือคอลัมน์ไม่ตรง";
      if (!window.confirm(confirmText)) return;

      apply.disabled = true;
      let written = 0;
      let failed = 0;
      for (const entry of plan) {
        try {
          const input = entry.input;
          const prototype = input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
          const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
          if (setter) setter.call(input, entry.value);
          else input.value = entry.value;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
          input.dispatchEvent(new Event("blur", { bubbles: true }));
          if (String(input.value ?? "") !== entry.value) failed += 1;
          else written += 1;
        } catch {
          failed += 1;
        }
      }

      warning.className = "warning" + (failed ? " error" : " success");
      warning.textContent = failed
        ? "กรอกค่าในเบราว์เซอร์สำเร็จ " + written + " ช่อง และล้มเหลว " + failed +
          " ช่อง อาจมีการกรอกบางส่วนแล้ว กรุณาตรวจทุกแถวด้วยตนเอง"
        : "ใส่ค่าในช่องกรอกของเบราว์เซอร์ครบ " + written +
          " ช่องแล้วเท่านั้น ยังไม่ยืนยันว่า SGS บันทึกบนเซิร์ฟเวอร์ กรุณารอระบบและตรวจโดยรีเฟรช/เปิดข้อมูลใหม่";
      summary.textContent = "สิ้นสุดการกรอกหน้าเว็บ · " + written + " สำเร็จ · " + failed + " ล้มเหลว";
    });
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === "SGS_SCORE_TRANSFER_OPEN") showPanel(message.payload);
  });
})();
