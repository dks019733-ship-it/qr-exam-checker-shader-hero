(() => {
  "use strict";
  if (globalThis.__sgsPasteHelperInstalled) return;
  globalThis.__sgsPasteHelperInstalled = true;

  const core = globalThis.SgsTransferCore;

  function visible(element) {
    return Boolean(element && element.getClientRects().length);
  }

  function getInput(cell) {
    if (!cell) return null;
    const controls = [...cell.querySelectorAll("input,textarea")].filter(visible);
    if (controls.length !== 1) return null;
    const input = controls[0];
    if (input.disabled || input.readOnly) return null;
    if (input.tagName !== "TEXTAREA" &&
        !["text", "number", "tel", "search"].includes((input.type || "text").toLowerCase())) return null;
    return input;
  }

  function show(message, error = false) {
    let node = document.getElementById("sgs-paste-helper-status");
    if (!node) {
      node = document.createElement("div");
      node.id = "sgs-paste-helper-status";
      node.style.cssText = "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:min(520px,calc(100vw - 32px));padding:12px 16px;border-radius:10px;background:#20372a;color:white;font:14px/1.5 system-ui,sans-serif;box-shadow:0 8px 30px #0004";
      document.documentElement.appendChild(node);
    }
    node.style.background = error ? "#8b3028" : "#20372a";
    node.textContent = message;
    clearTimeout(node._hideTimer);
    node._hideTimer = setTimeout(() => node.remove(), 9000);
  }

  function parseClipboard(text) {
    const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    if (lines[lines.length - 1] === "") lines.pop();
    if (lines.length < 2 || lines.some((line) => !line.trim())) {
      throw new Error("ข้อมูลที่คัดลอกไม่ครบ กรุณาคัดลอกคะแนนพร้อมชื่อจากหน้าเตรียมคะแนนอีกครั้ง");
    }

    const rows = lines.map((line) => line.split("\t"));
    const header = rows[0].map((value) => core.normalizeName(value));
    const hasHeader = header.length === 2 &&
      ["ชื่อนักเรียน", "ชื่อ", "name"].includes(header[0]) &&
      ["คะแนน", "score"].includes(header[1]);
    if (!hasHeader) throw new Error("รูปแบบข้อมูลไม่ถูกต้อง กรุณาใช้ปุ่มคัดลอกคะแนนพร้อมชื่อจากเว็บสมุดคะแนน");

    const data = rows.slice(1);
    if (!data.length || data.some((row) => row.length !== 2 || !core.normalizeName(row[0]) || !row[1].trim())) {
      throw new Error("พบแถวข้อมูลที่ชื่อหรือคะแนนไม่ครบ ระบบไม่ได้กรอกคะแนน");
    }
    if (data.some((row) => !Number.isFinite(Number(row[1])) || Number(row[1]) < 0 || Number(row[1]) > 10)) {
      throw new Error("พบคะแนนที่ไม่ใช่ตัวเลขหรืออยู่นอกช่วง 0–10 ระบบไม่ได้กรอกคะแนน");
    }

    const source = data.map(([name, score]) => ({
      name: name.trim(),
      key: core.normalizeName(name),
      score: String(Number(score))
    }));
    const sourceCheck = core.matchStudentsByExactName(source, source.map((item) => [item.key]), 0);
    if (sourceCheck.status === "duplicate-source-name") {
      throw new Error("พบชื่อนักเรียนซ้ำในข้อมูลที่คัดลอก ระบบหยุดเพื่อป้องกันการลงคะแนนผิดคน");
    }
    return source;
  }

  function getVisibleDataRows(table) {
    const bodyRows = [...table.tBodies].flatMap((body) => [...body.rows]);
    const candidates = bodyRows.length
      ? bodyRows
      : [...table.rows].filter((row) => row.parentElement === table);
    const rows = candidates.filter((row) => visible(row) &&
      [...row.cells].some((cell) => cell.tagName === "TD"));
    if (!rows.length) throw new Error("ไม่พบแถวข้อมูลนักเรียนในตารางที่เลือก");

    const cellCounts = new Set(rows.map((row) => row.cells.length));
    if (cellCounts.size !== 1 || rows.some((row) =>
      [...row.cells].some((cell) => cell.colSpan !== 1 || cell.rowSpan !== 1))) {
      throw new Error("ตารางมีการรวมช่องหรือจำนวนคอลัมน์ไม่สม่ำเสมอ ระบบหยุดเพื่อป้องกันการลงคะแนนผิดช่อง");
    }
    return rows;
  }

  function findNameColumn(source, rows) {
    const values = rows.map((row) =>
      [...row.cells].map((cell) => (cell.innerText || cell.textContent || "").trim())
    );
    const matches = [];
    for (let column = 0; column < rows[0].cells.length; column += 1) {
      const result = core.matchStudentsByExactName(source, values, column);
      if (result.status === "matched") matches.push({ column, rowIndexes: result.rowIndexes });
    }
    if (matches.length !== 1) {
      throw new Error(matches.length > 1
        ? "พบคอลัมน์ชื่อที่ตรงกันมากกว่าหนึ่งคอลัมน์ ระบบหยุดเพื่อให้ตรวจตาราง SGS"
        : "จับคู่รายชื่อใน SGS ไม่ครบ หรือพบแถวชื่อซ้ำ/แถวที่ไม่ใช่นักเรียน ระบบไม่ได้กรอกคะแนน");
    }
    return matches[0];
  }

  function revalidateBeforeWrite(table, rows, plan, targetColumn) {
    if (!table.isConnected || !core.isAllowedTargetUrl(location.href)) {
      throw new Error("หน้า SGS เปลี่ยนไประหว่างยืนยัน กรุณาเริ่มขั้นตอนใหม่");
    }
    const currentRows = getVisibleDataRows(table);
    if (currentRows.length !== rows.length || currentRows.some((row, index) => row !== rows[index])) {
      throw new Error("ตารางหรือจำนวนแถวเปลี่ยนไประหว่างยืนยัน ระบบไม่ได้กรอกคะแนน");
    }
    for (const item of plan) {
      const cell = item.row.cells[targetColumn];
      const currentName = core.normalizeName(
        item.row.cells[item.nameColumn]?.innerText || item.row.cells[item.nameColumn]?.textContent || ""
      );
      if (!item.row.isConnected || cell !== item.cell || !item.input.isConnected ||
          getInput(cell) !== item.input || currentName !== item.key ||
          String(item.input.value ?? "") !== item.oldValue) {
        throw new Error("ข้อมูลแถวหรือช่องคะแนนเปลี่ยนไประหว่างยืนยัน ระบบไม่ได้กรอกคะแนน");
      }
    }
  }

  function applyPaste(active, source) {
    const targetCell = active?.closest?.("td,th");
    const table = targetCell?.closest("table");
    if (!table || !getInput(targetCell) || getInput(targetCell) !== active) {
      throw new Error("กรุณาคลิกช่องคะแนนที่แก้ไขได้ในแถวแรกของตาราง SGS ก่อนกด Ctrl+V");
    }

    const rows = getVisibleDataRows(table);
    if (rows[0] !== targetCell.parentElement) {
      throw new Error("กรุณาคลิกช่องคะแนนแถวแรกของคอลัมน์ปลายทางก่อนกด Ctrl+V");
    }
    const targetColumn = targetCell.cellIndex;
    if (targetColumn < 0 || rows.some((row) => !row.cells[targetColumn])) {
      throw new Error("คอลัมน์คะแนนที่เลือกไม่ตรงกันทุกแถว ระบบไม่ได้กรอกคะแนน");
    }

    const nameMatch = findNameColumn(source, rows);
    if (nameMatch.column === targetColumn) {
      throw new Error("ช่องที่คลิกเป็นคอลัมน์ชื่อ ไม่ใช่ช่องคะแนน กรุณาคลิกคอลัมน์คะแนน");
    }

    const plan = source.map((item, index) => {
      const row = rows[nameMatch.rowIndexes[index]];
      const cell = row.cells[targetColumn];
      const input = getInput(cell);
      if (!input) throw new Error("แถวของ " + item.name + " ไม่มีช่องคะแนนที่แก้ไขได้ ระบบไม่ได้กรอกคะแนน");
      return {
        ...item,
        row,
        cell,
        input,
        oldValue: String(input.value ?? ""),
        nameColumn: nameMatch.column
      };
    });

    const summary = plan.slice(0, 5)
      .map((item) => item.name + ": " + (item.oldValue || "ว่าง") + " → " + item.score)
      .join("\n");
    const more = plan.length > 5 ? "\nและอีก " + (plan.length - 5) + " คน" : "";
    const confirmed = window.confirm(
      "ตรวจสอบการวางคะแนน " + plan.length + " คน\nคอลัมน์คะแนนที่คลิก: " + (targetColumn + 1) +
      "\n\n" + summary + more + "\n\nยืนยันกรอกคะแนนลงในตารางนี้หรือไม่?"
    );
    if (!confirmed) return;

    revalidateBeforeWrite(table, rows, plan, targetColumn);

    for (const item of plan) {
      const input = item.input;
      if (!table.isConnected || !input.isConnected || input.closest("table") !== table) {
        show("หน้า SGS เปลี่ยนระหว่างกรอก อาจมีบางแถวถูกกรอกแล้ว โปรดตรวจทุกแถวก่อนทำซ้ำ", true);
        return;
      }
      const prototype = input.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (setter) setter.call(input, item.score);
      else input.value = item.score;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.dispatchEvent(new Event("blur", { bubbles: true }));
      if (!input.isConnected || input.closest("table") !== table ||
          String(input.value ?? "") !== item.score) {
        show("หน้า SGS เปลี่ยนหรือรับคะแนนไม่ครบระหว่างกรอก อาจมีบางแถวถูกกรอกแล้ว โปรดตรวจทุกแถวก่อนทำซ้ำ", true);
        return;
      }
    }

    const accepted = table.isConnected && plan.every((item) =>
      item.input.isConnected && item.input.closest("table") === table &&
      String(item.input.value ?? "") === item.score
    );
    if (!accepted) {
      show("เบราว์เซอร์รับคะแนนไม่ครบ โปรดตรวจทุกแถวด้วยตนเองก่อนดำเนินการต่อ", true);
      return;
    }
    if (core.isMockTargetUrl(location.href)) {\n      show("Mock Test ผ่าน: ใส่คะแนนในตารางจำลองครบ " + plan.length + " คนแล้ว ข้อมูลนี้ไม่ถูกบันทึกและจะหายเมื่อรีเฟรช");\n    } else {\n      show("ใส่คะแนนในหน้าเว็บครบ " + plan.length + " คนแล้ว โปรดรอ SGS บันทึกและตรวจอีกครั้งหลังรีเฟรช");\n    }
  }

  document.addEventListener("paste", (event) => {
    if (!core?.isAllowedTargetUrl(location.href)) return;
    const text = event.clipboardData?.getData("text/plain");
    if (!text || !text.includes("\t")) return;

    const active = document.activeElement;
    if (!active?.closest?.("table")) return;

    event.preventDefault();
    try {
      if (!core) throw new Error("ส่วนขยายโหลดโมดูลตรวจสอบไม่สำเร็จ กรุณาโหลดส่วนขยายใหม่");
      const source = parseClipboard(text);
      applyPaste(active, source);
    } catch (error) {
      show(error instanceof Error ? error.message : "ไม่สามารถจับคู่รายชื่อได้", true);
    }
  }, true);
})();
