export declare const STATUSES: readonly ["Todo", "Success", "Failure", "Deferred"];
export type Status = (typeof STATUSES)[number];
export declare const STATUS_ICON: Record<Status, string>;
export declare function validDate(value: unknown): value is string;
export declare function validSlot(value: unknown): value is string;
export declare function validStatus(value: unknown): value is Status;
/** Normalize a loosely-typed time range ('9-10', '9:30–10', '09:00-10:30') into HH:MM-HH:MM. */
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
