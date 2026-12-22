// Types for ./test-host-p10.mjs (F91), for the hermetic test that runs it.
export declare const P10_ORDERS: string;
export declare const P10_PROBE: string;
export declare const P10_PROSE_URL: string;
export declare function p10Page(origin: string, path: string): string | undefined;
export declare function p10PageAt(url: unknown): string | undefined;
export declare function p10Fixture(request: Request): Response | null;
export declare const P10_BRAVE_HOST: string;
export declare const P10_BRAVE_KEY: string;
export declare const P10_FIGURE: string;
export declare const P10_SOURCE: string;
export declare const P10_OPEN: { title: string; address: string };
export declare const P10_CLOSED: { title: string; address: string };
export declare function p10Places(now: number): { results: unknown[] };
export declare function p10Brave(url: string, headers: HeadersInit | undefined, now?: number): Response | null;
