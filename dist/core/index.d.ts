export declare const STATUSES: readonly ["Todo", "Success", "Failure", "Deferred"];
export type Status = (typeof STATUSES)[number];
export declare function validDate(value: unknown): value is string;
export declare function validSlot(value: unknown): value is string;
export declare function validStatus(value: unknown): value is Status;
/** One time token in any human form: '9', '09', '9:30', '930' (=9:30), '0930'. Returns null when invalid (h<=23, m<=59). */
export declare function parseTimeToken(tok: string): {
    h: number;
    m: number;
} | null;
/** '9' + '930' -> '09:00-09:30'; null when either token or the order is invalid. */
export declare function slotFromTokens(a: string, b: string): string | null;
/** One time token -> a bare point slot '06:47' (no end); null when invalid. */
export declare function pointFromToken(tok: string): string | null;
/** True for a point slot ('06:45', one-line status task), false for ranges. */
export declare function isPointSlot(value: unknown): value is string;
/** Normalize a loosely-typed time range ('9-10', '9:30–10', '09:00-10:30', '9-930') into HH:MM-HH:MM. */
export declare function normalizeSlot(value: unknown): string | null;
/** One task row as stored by the consuming apps (generic shape, no schema assumptions). */
export type TaskRow = {
    id: string;
    user_id: string;
    day: string;
    time_slot: string;
    title: string;
    status: Status;
    notes: string | null;
    created_at: string;
    created_from_recurring?: string | null;
    reminder_at?: string | null;
    notified?: boolean;
};
/** Per-day counts for summary chips. */
export declare function summarize(rows: TaskRow[]): {
    total: number;
    Todo: number;
    Success: number;
    Failure: number;
    Deferred: number;
};
