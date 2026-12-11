export function canShowWorksheetScore(isWorksheet: boolean, storedStatus: string | null | undefined): boolean {
  return !isWorksheet || storedStatus === "REVIEWED";
}

export function resolveLinkedSubmissionStatus(
  storedStatus: string | null | undefined,
  hasGradebookScore: boolean,
): "RETURNED" | "REVIEWED" | "PENDING_GRADEBOOK" | null {
  if (storedStatus === "RETURNED") return "RETURNED";
  if (storedStatus === "REVIEWED" && hasGradebookScore) return "REVIEWED";
  return storedStatus ? "PENDING_GRADEBOOK" : null;
}

export function worksheetGradebookCellStatus(
  isWorksheet: boolean,
  storedStatus: string | null | undefined,
  hasGradebookScore: boolean,
): "ยังไม่ส่ง" | "ส่งแล้ว" | "ส่งกลับแก้ไข" | null {
  if (!isWorksheet) return null;
  if (storedStatus === "RETURNED") return "ส่งกลับแก้ไข";
  if (hasGradebookScore) return null;
  return storedStatus ? "ส่งแล้ว" : "ยังไม่ส่ง";
}
