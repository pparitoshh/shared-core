export type QueryKind = 'daySummary' | 'leftToday' | 'weekGoing' | 'journalWeek';
export type Query = {
    kind: QueryKind;
    day: string;
};
export declare function dayFromText(text: string, today: string): string;
/** Deterministic query detector — fast path, no AI. Returns null when not a known question. */
export declare function detectQuery(message: string, today?: string): Query | null;
/** Free-tier AI classification for everything the deterministic patterns miss (typo-tolerant). */
export declare function classifyQuery(message: string, today?: string): Promise<Query | null>;
/** Let the free-tier AI phrase the verified facts — but fall back to the deterministic text. */
export declare function phraseReply(question: string, facts: string[], base: string): Promise<string>;
/**
 * Pure fact computation for 'how is my week going' — given raw (day,status)
 * rows. Returns the fact lines and week totals (streak, success rate); the
 * caller phrases its own base reply and may pass facts to `phraseReply`.
 */
export type PerDayCount = {
    total: number;
    success: number;
    judged: number;
};
export declare function weekFacts(rows: Array<{
    day: string;
    status: string;
}>, today: string): {
    facts: string[];
    totals: PerDayCount & {
        streak: number;
    };
};
