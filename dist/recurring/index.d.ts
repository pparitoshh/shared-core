/** Weekday convention 0=Sunday..6=Saturday (matches JS Date.getDay()). */
export declare const WEEKDAY_NAMES: readonly ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export declare const PATTERNS: readonly ["daily", "weekdays", "weekly"];
export type Pattern = (typeof PATTERNS)[number];
export declare function validPattern(value: unknown): value is Pattern;
export declare function validWeekday(value: unknown): value is number;
export type RecurringRow = {
    id: string;
    user_id: string;
    title: string;
    time_slot: string;
    notes: string | null;
    pattern: Pattern;
    weekday: number | null;
    active: boolean;
    created_at: string;
};
/** Does this template match the given day's weekday? */
export declare function matchesDay(t: Pick<RecurringRow, 'pattern' | 'weekday'>, day: string): boolean;
/** The subset of templates that fire on `day` (active + pattern match). */
export declare function matchingTemplates<T extends Pick<RecurringRow, 'pattern' | 'weekday' | 'active'>>(templates: T[], day: string): T[];
export type RecurringTaskRow = {
    user_id: string;
    day: string;
    time_slot: string;
    title: string;
    notes: string | null;
    status: 'Todo';
    created_from_recurring: string;
};
/**
 * Pure materialization plan: which task rows should be upserted for `day`.
 * `skippedIds` are the recurring ids explicitly deleted for that day (one-day
 * skip); the caller keeps all DB I/O, including the deduping unique index that
 * lets a manually filled slot win over these rows.
 */
export declare function buildRecurringRows(templates: RecurringRow[], day: string, userId: string, skippedIds: Iterable<string> | undefined, isSlotValid: (slot: string) => boolean): RecurringTaskRow[];
