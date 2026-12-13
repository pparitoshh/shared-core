export type QuickCreate = {
    title: string;
    slot: string;
};
/** 'add gym 18-19' / '9 to 930 gym' / '9:30-10 bf' / 'wake up 645' / 'call mom 9:17' -> { title, slot }; null when not a quick-add. */
export declare function parseQuickCreate(text: string): QuickCreate | null;
export type RecurringPhrase = {
    title: string;
    slot: string;
    pattern: 'daily' | 'weekdays' | 'weekly';
    weekday: number | null;
};
/** 'gym 18-19 every day' / 'study ML 9-10 weekdays' / 'clean 10-11 every sunday' / 'wake up 645 every day' -> template fields; else null. */
export declare function parseRecurringPhrase(message: string): RecurringPhrase | null;
