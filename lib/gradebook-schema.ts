import { isPrismaMissingColumnError } from "./prisma-errors.ts";

export async function withLegacyWorksheetSchemaFallback<T>(
  worksheetQuery: () => Promise<T>,
  legacyQuery: () => Promise<T>,
): Promise<T> {
  try {
    return await worksheetQuery();
  } catch (error) {
    if (!isPrismaMissingColumnError(error, "worksheetMaterialId")) throw error;
    console.error("[Gradebook] worksheet schema is not migrated; using legacy grade columns");
    return legacyQuery();
  }
}
