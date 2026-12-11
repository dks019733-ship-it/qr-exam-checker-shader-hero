import { deflateRawSync } from "node:zlib";

export interface DocxParagraph {
  text: string;
  style?: "Title" | "Heading1" | "Heading2";
  bold?: boolean;
  align?: "left" | "center" | "right";
  fontSize?: number;
  fontFamily?: string;
  lineSpacing?: number;
  pageBreakBefore?: boolean;
  keepNext?: boolean;
  spaceBefore?: number;
  spaceAfter?: number;
  indentLeft?: number;
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries: Array<{ name: string; content: string }>) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const raw = Buffer.from(entry.content, "utf8");
    const compressed = deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    name.copy(local, 30);

    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    name.copy(central, 46);

    localParts.push(local, compressed);
    centralParts.push(central);
    offset += local.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

export function createDocx(paragraphs: DocxParagraph[], options: { margin?: number } = {}) {
  const body = paragraphs.map((paragraph) => {
    const pPr = [
      paragraph.style ? `<w:pStyle w:val="${paragraph.style}"/>` : "",
      paragraph.keepNext ? "<w:keepNext/>" : "",
      paragraph.pageBreakBefore ? "<w:pageBreakBefore/>" : "",
      paragraph.spaceBefore !== undefined || paragraph.spaceAfter !== undefined || paragraph.lineSpacing !== undefined
        ? `<w:spacing${paragraph.spaceBefore !== undefined ? ` w:before="${paragraph.spaceBefore}"` : ""}${paragraph.spaceAfter !== undefined ? ` w:after="${paragraph.spaceAfter}"` : ""}${paragraph.lineSpacing !== undefined ? ` w:line="${Math.round(paragraph.lineSpacing * 240)}" w:lineRule="auto"` : ""}/>`
        : "",
      paragraph.indentLeft !== undefined ? `<w:ind w:left="${paragraph.indentLeft}"/>` : "",
      paragraph.align ? `<w:jc w:val="${paragraph.align}"/>` : "",
    ].filter(Boolean).join("");
    const pProperties = pPr ? `<w:pPr>${pPr}</w:pPr>` : "";
    const runProps = [
      paragraph.fontFamily ? `<w:rFonts w:ascii="${escapeXml(paragraph.fontFamily)}" w:hAnsi="${escapeXml(paragraph.fontFamily)}" w:eastAsia="${escapeXml(paragraph.fontFamily)}" w:cs="${escapeXml(paragraph.fontFamily)}"/>` : "",
      paragraph.bold ? "<w:b/>" : "",
      paragraph.fontSize ? `<w:sz w:val="${paragraph.fontSize * 2}"/><w:szCs w:val="${paragraph.fontSize * 2}"/>` : "",
    ].filter(Boolean).join("");
    const runProperties = runProps ? `<w:rPr>${runProps}</w:rPr>` : "";
    const text = escapeXml(paragraph.text).replace(/\n/g, "</w:t><w:br/><w:t xml:space=\"preserve\">");
    return `<w:p>${pProperties}<w:r>${runProperties}<w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  }).join("");
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${options.margin ?? 1134}" w:right="${options.margin ?? 1134}" w:bottom="${options.margin ?? 1134}" w:left="${options.margin ?? 1134}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial"/><w:lang w:val="th-TH"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style></w:styles>`;
  return zip([
    { name: "[Content_Types].xml", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>` },
    { name: "_rels/.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: "word/document.xml", content: documentXml },
    { name: "word/styles.xml", content: stylesXml },
    { name: "word/_rels/document.xml.rels", content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
  ]);
}
