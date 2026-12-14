export type SectionWithItems = { items?: string[] };

export function countSectionItems(sections: SectionWithItems[]): number {
  return sections.reduce((total, section) => total + (section.items?.length ?? 0), 0);
}

/**
 * Keep the requested number of student-facing prompts while preserving section order.
 * Excess prompts are removed from the end; missing prompts are never fabricated.
 */
export function capSectionItems<T extends SectionWithItems>(
  sections: T[],
  expectedCount: number,
): T[] {
  let remaining = expectedCount;
  return sections.map((section) => {
    const items = section.items ?? [];
    const keptItems = items.slice(0, Math.max(0, remaining));
    remaining -= keptItems.length;
    return { ...section, items: keptItems };
  });
}
