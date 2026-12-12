/** Pull the first JSON object out of a model reply (handles fences, prose, think blocks). */
export declare function parseJSON<T = unknown>(text: string): T;
/** Text prompt -> JSON (Groq first). */
export declare function askJSON<T = unknown>(system: string, user: string, budgetMs?: number): Promise<T>;
/** Raw message-array entry point for callers that need full control over the messages. */
export declare function askChain<T = unknown>(messages: Array<{
    role: string;
    content: string;
}>, budgetMs?: number, jsonMode?: boolean): Promise<T>;
