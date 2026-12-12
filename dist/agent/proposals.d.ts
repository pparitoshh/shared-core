import { Status, TaskRow } from '../core/index.js';
/** The user's wall-clock now: {day, "HH:MM"} computed from the client's UTC offset. */
export declare function userNow(tzOffsetMin: number | null): {
    day: string;
    hhmm: string;
};
export declare function slotEnd(slot: string): string;
/** Free-tier models write 'Failed'/'Done'/'Postponed' — normalize to the ledger's statuses. */
export declare function normalizeStatus(v: unknown): Status | null;
/** Last-resort: read the outcome straight from the user's message for creates. */
export declare function sniffStatus(message: string): Status | null;
export declare function numList(rows: TaskRow[]): string;
export declare const mergeNotes: (cur: string | null, add: string | null) => string | null;
/** The authoritative row list for the day in question, with past-slot markers. Pure given the rows. */
export declare function formatDayList(rows: TaskRow[], day: string, now: {
    day: string;
    hhmm: string;
}): string;
export type Proposal = {
    kind?: string;
    day?: string | null;
    time_slot?: string | null;
    from_slot?: string | null;
    title?: string | null;
    status?: string | null;
    notes?: string | null;
    reason?: string | null;
};
/** Normalize free-tier kind spellings ('update'/'add'/'remove') onto the canonical kinds. */
export declare function normalizeKind(kind: unknown): string;
/** Pure pre-validation of one proposal against the day's rows, before any DB write. */
export type Precheck = {
    kind: 'update_status';
    targetDay: string;
    status: Status;
    name: string;
    notes: string | null;
    slot: string | null;
    pastSlot: boolean;
} | {
    kind: 'create';
    targetDay: string;
    status: Status | null;
    name: string;
    notes: string | null;
    slot: string;
    pastSlot: boolean;
} | {
    kind: 'move';
    targetDay: string;
    name: string;
    notes: string | null;
    slot: string | null;
    fromSlot: string | null;
    pastSlot: boolean;
} | {
    kind: 'delete';
    targetDay: string;
    name: string;
    notes: string | null;
    slot: string | null;
    fromSlot: string | null;
    pastSlot: boolean;
} | {
    kind: 'unresolved';
};
export declare function precheckProposal(a: Proposal, refDay: string, now: {
    day: string;
    hhmm: string;
}): Precheck;
export declare function emptyDayReply(day: string): string;
