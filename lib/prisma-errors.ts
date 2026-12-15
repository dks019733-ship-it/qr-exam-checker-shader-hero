export function isPrismaMissingColumnError(error: unknown, columnName?: string): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; meta?: { column?: unknown } };
  if (candidate.code !== "P2022") return false;
  if (!columnName) return true;
  return typeof candidate.meta?.column === "string" && candidate.meta.column.includes(columnName);
}

export function isPrismaSchemaMismatchError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  return code === "P2021" || code === "P2022";
}
