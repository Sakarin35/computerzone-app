/** Step 4: eligibility for automatic recommendations, NOT a guarantee of assembly compatibility. */
export type AutoRecommendationItem = {
  catalogScreening?: {
    status?: string
    autoRecommendationCandidate?: boolean
  } | null
}

/** Fail closed when screening is missing or inconsistent. */
export function isAutoRecommendationCandidate(item: AutoRecommendationItem | null | undefined): boolean {
  return item?.catalogScreening?.status === "candidate" &&
    item.catalogScreening.autoRecommendationCandidate === true
}

/** Canonical products must be read from Firestore first; never trust a client-provided status. */
export function nonCandidateSlots<T extends AutoRecommendationItem>(
  canonical: Record<string, T>,
): string[] {
  return Object.entries(canonical)
    .filter(([, part]) => !isAutoRecommendationCandidate(part))
    .map(([slot]) => slot)
}
