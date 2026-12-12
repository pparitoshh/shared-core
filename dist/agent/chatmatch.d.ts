import { TaskRow } from '../core/index.js';
export type ChatAction = {
    action: 'create' | 'update' | 'move' | 'delete' | 'none';
    day?: string | null;
    time_slot?: string | null;
    from_slot?: string | null;
    title?: string | null;
    status?: string | null;
    notes?: string | null;
};
export declare function titleMatch(task: TaskRow, title: string): boolean;
export declare function findTask(rows: TaskRow[], a: ChatAction): TaskRow | null;
