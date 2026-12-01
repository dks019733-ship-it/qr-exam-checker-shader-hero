(() => {
  "use strict";
  if (globalThis.__sgsPasteHelperInstalled) return;
  globalThis.__sgsPasteHelperInstalled = true;

  const normalize = (value) => String(value ?? "").normalize("NFKC")
    .replace(/[๐-๙]/g, (digit) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/gu, " ").trim().toLocaleLowerCase("th");

  function visible(element) {
    return Boolean(element && element.getClientRects().length);
  }
  function getInput(cell) {
    return [...cell.querySelectorAll("input,textarea")].find((input) =>
      !input.disabled && !input.readOnly && visible(input) &&
      (input.tagName === "TEXTAREA" || ["text","number","tel","search"].includes((input.type || "text").toLowerCase()))
    ) || null;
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
    const lines = String(text || "").replace(/\r/g, "").split("\n").filter((line) => line.trim());
    if (lines.length < 2) return null;
    const rows = lines.map((line) => line.split("\t"));
    const header = rows[0].map(normalize);
    const hasHeader = header.length >= 2 &&
      (header[0] === "ชื่อนักเรียน" || header[0] === "ชื่อ" || header[0] === "name") &&
      (header[1] === "คะแนน" || header[1] === "score");
    const data = hasHeader ? rows.slice(1) : rows;
    if (!data.length || data.some((row) => row.length !== 2 || !normalize(row[0]) || row[1].trim() === "")) return null;
    if (data.some((row) => !Number.isFinite(Number(row[1])) || Number(row[1]) < 0 || Number(row[1]) > 10)) return null;
    const names = data.map((row) => normalize(row[0]));
    if (new Set(names).size !== names.length) throw new Error("พบชื่อนักเรียนซ้ำในข้อมูลที่คัดลอก ระบบหยุดเพื่อป้องกันการลงคะแนนผิดคน");
    return data.map(([name, score]) => ({ name: name.trim(), key: normalize(name), score: String(Number(score)) }));
  }

  function visibleTableRows(table) {
    return [...table.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr, :scope > tr")]
      .filter(visible);
  }

  function applyPaste(event, source) {
    const target = event.target;
    const targetCell = target?.closest?.("td,th");
    const table = targetCell?.closest("table");
    if (!table || !getInput(targetCell)) return false;
    const targetColumn = [...targetCell.parentElement.cells].indexOf(targetCell);
    const rows = visibleTableRows(table).filter((row) => [...row.cells].some((cell) => getInput(cell)));
    if (!rows.length) throw new Error("ไม่พบแถวคะแนนที่แก้ไขได้ในตารางนี้");

    const possibleNameColumns = [];
    const requiredNames = new Set(source.map((item) => item.key));
    const headerRows = visibleTableRows(table).filter((row) => row.querySelector(":scope > th"));
    const allRows = rows.map((row) => [...row.cells].map((cell) => (cell.innerText || cell.textContent || "").trim()));
    const maxColumns = Math.max(...allRows.map((row) => row.length));
    for (let column = 0; column < maxColumns; column += 1) {
      const values = allRows.map((row) => normalize(row[column]));
      const matched = values.filter((value) => requiredNames.has(value));
      if (matched.length === source.length && new Set(matched).size === source.length) {
        possibleNameColumns.push(column);
      }
    }
    if (possibleNameColumns.length !== 1) {
      throw new Error(possibleNameColumns.length
        ? "พบคอลัมน์ชื่อที่ตรงกันมากกว่าหนึ่งคอลัมน์ กรุณาตรวจตาราง SGS"
        : "จับคู่ชื่อใน SGS ไม่ครบ กรุณาตรวจว่าคัดลอกคะแนนของห้องเดียวกับที่เปิดอยู่");
    }
    const nameColumn = possibleNameColumns[0];
    if (nameColumn === targetColumn) throw new Error("ช่องที่คลิกเป็นคอลัมน์ชื่อ ไม่ใช่ช่องคะแนน กรุณาคลิกช่องคะแนนแถวแรก");
    const rowByName = new Map();
    rows.forEach((row, index) => {
      const key = normalize((row.cells[nameColumn]?.innerText || row.cells[nameColumn]?.textContent || "").trim());
      if (!key) return;
      if (rowByName.has(key)) rowByName.set(key, null);
      else rowByName.set(key, { row, index });
    });

    const plan = source.map((item) => {
      const match = rowByName.get(item.key);
      if (!match) throw new Error("ไม่พบชื่อหรือพบชื่อซ้ำใน SGS: " + item.name + " ระบบไม่ได้กรอกคะแนน");
      const input = getInput(match.row.cells[targetColumn]);
      if (!input) throw new Error("แถวของ " + item.name + " ไม่มีช่องคะแนนที่แก้ไขได้ในคอลัมน์ที่เลือก");
      return { ...item, row: match.row, input, oldValue: String(input.value ?? "") };
    });
    if (plan.length !== rows.length) {
      throw new Error("จำนวนรายชื่อที่คัดลอก (" + plan.length + ") ไม่ตรงกับแถวคะแนนใน SGS (" + rows.length + ") ระบบไม่ได้กรอกคะแนน");
    }
    const summary = plan.slice(0, 5).map((item) => item.name + ": " + (item.oldValue || "ว่าง") + " → " + item.score).join("\n");
    const more = plan.length > 5 ? "\nและอีก " + (plan.length - 5) + " คน" : "";
    if (!window.confirm("ตรวจสอบการวางคะแนน " + plan.length + " คน\nคอลัมน์คะแนนที่คลิก: " + (targetColumn + 1) +
      "\n\n" + summary + more + "\n\nยืนยันกรอกคะแนนลงในตารางนี้หรือไม่?")) return true;

    for (const item of plan) {
      const input = item.input;
      const prototype = input.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (setter) setter.call(input, item.score); else input.value = item.score;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.dispatchEvent(new Event("blur", { bubbles: true }));
    }
    show("ใส่คะแนนในหน้าเว็บครบ " + plan.length + " คนแล้ว โปรดรอ SGS บันทึกและตรวจอีกครั้งหลังรีเฟรช");
    return true;
  }

  document.addEventListener("paste", (event) => {
    if (!String(location.href).startsWith("https://sgs.bopp-obec.info/sgs/")) return;
    const text = event.clipboardData?.getData("text/plain");
    if (!text || !text.includes("\t")) return;
    let source;
    try { source = parseClipboard(text); }
    catch (error) {
      event.preventDefault();
      show(error instanceof Error ? error.message : "ข้อมูลที่คัดลอกไม่ถูกต้อง", true);
      return;
    }
    if (!source) return;
    const active = document.activeElement;
    if (!active?.closest?.("table")) return;
    event.preventDefault();
    try { applyPaste({ ...event, target: active }, source); }
    catch (error) { show(error instanceof Error ? error.message : "ไม่สามารถจับคู่รายชื่อได้", true); }
  }, true);
})();
