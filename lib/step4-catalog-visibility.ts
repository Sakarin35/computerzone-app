/** Read-only catalog presentation policy, not an engineering PASS. */
export type CatalogDisplayItem = { catalogScreening?: { status?: string } | null }

export function isSelectableCatalogItem(item: CatalogDisplayItem | null | undefined): boolean {
  const status = item?.catalogScreening?.status
  // Unknown screening must be resolved, rather than silently treating an accessory as a valid part.
  return status === 'candidate' || status === 'unverified'
}

export function selectCatalogItems<T extends CatalogDisplayItem>(items: readonly T[]): T[] {
  return items.filter(isSelectableCatalogItem)
}

export function selectCatalogByCategory<T extends CatalogDisplayItem>(
  input: Record<string, readonly T[]>,
): Record<string, T[]> {
  return Object.fromEntries(
    Object.entries(input).map(([category, items]) => [category, selectCatalogItems(items)]),
  )
}

/** Untrusted saved selections are reconciled with current canonical, selectable catalog rows. */
export function reconcileSelectedCatalog<K extends string, T extends { id: string }>(
  selected: Partial<Record<K, T>>,
  available: Partial<Record<K, readonly T[]>>,
): Partial<Record<K, T>> {
  const result: Partial<Record<K, T>> = {}
  for (const slot of Object.keys(selected ?? {}) as K[]) {
    const value = selected[slot]
    if (!value || typeof value.id !== 'string') continue
    const live = available[slot]?.find(item => item.id === value.id)
    if (live) result[slot] = live
  }
  return result
}
