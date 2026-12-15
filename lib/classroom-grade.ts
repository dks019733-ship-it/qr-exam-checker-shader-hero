export function gradeLevelFromClassName(className: string) {
  const match = className.trim().match(/^(ป\.|ม\.|อ\.)\s*(\d+)/);
  return match ? `${match[1].replace(/\s/g, "")}${match[2]}` : "";
}
