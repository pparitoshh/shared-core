import { TaskRow, Status } from '../core/index.js';
export declare const STATUS_ICON: Record<Status, string>;
export declare function lev(a: string, b: string): number;
/** Fix common status-word typos by snapping to the nearest known word. */
export declare function correct(tok: string): string;
export type StatusUpdate = {
    status: Status;
    name: string;
    slot: string | null;
    day: string;
    bare: boolean;
    notes: string | null;
};
/**
 * Parse a message into a status update, or null when it is not one. Consumed by
 * the app's chat fast path before any AI call.
 */
export declare function detectStatusUpdate(message: string, refDay: string): StatusUpdate | null;
/** 0..100+ similarity between a name phrase and a task title (substring beats fuzzy tokens). */
export declare function nameScore(row: TaskRow, name: string): number;
/** All tasks matching a name phrase and/or slot, best first. */
export declare function resolveTargets(rows: TaskRow[], name: string, slot: string | null): TaskRow[];
/** One formatted task line for day listings. */
export declare function taskLine(r: TaskRow): string;
