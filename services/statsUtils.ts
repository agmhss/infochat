export interface AppStats {
  visitorCount: number;
  replyCount: number;
}

export type StatCounterField = 'visitorCount' | 'replyCount';

/**
 * Safely normalizes raw Firestore document data into non-negative integer counters.
 */
export function parseAppStats(raw: unknown): AppStats {
  if (!raw || typeof raw !== 'object') {
    return { visitorCount: 0, replyCount: 0 };
  }
  const record = raw as Record<string, unknown>;
  const visitorCount =
    typeof record.visitorCount === 'number' && Number.isFinite(record.visitorCount) && record.visitorCount >= 0
      ? Math.floor(record.visitorCount)
      : 0;
  const replyCount =
    typeof record.replyCount === 'number' && Number.isFinite(record.replyCount) && record.replyCount >= 0
      ? Math.floor(record.replyCount)
      : 0;
  return { visitorCount, replyCount };
}

/**
 * Builds an initial stats document payload matching firebase-blueprint.json
 * and the hardened firestore.rules create constraints.
 */
export function buildInitialStatsPayload<T>(
  field: StatCounterField,
  updatedAt: T
): { visitorCount: number; replyCount: number; updatedAt: T } {
  return {
    visitorCount: field === 'visitorCount' ? 1 : 0,
    replyCount: field === 'replyCount' ? 1 : 0,
    updatedAt,
  };
}
