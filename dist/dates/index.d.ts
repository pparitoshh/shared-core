/** Day keys are built from local time, never toISOString (that is UTC). */
export declare function localDate(d?: Date): string;
/** Shift a day key by n days. */
export declare function shiftDay(day: string, n: number): string;
/** '2026-12-12' -> 'Sat 12 Dec' (short, local). */
export declare function prettyDay(day: string): string;
/** Monday of the week containing `day` (weeks start Monday). */
export declare function weekStart(day: string): string;
/** '2026-12-07' -> '7 – 13 Dec' (short range, same month collapses the start). */
export declare function prettyWeekRange(start: string): string;
/** The year of the week range end, for the week header. */
export declare function prettyWeekYear(start: string): string;
/** Weekday of a day key: 0=Sunday..6=Saturday (matches JS Date.getDay()). */
export declare function dayWeekday(day: string): number;
