export declare const MAX_BYTES: number;
export declare const CONNECT_TIMEOUT_MS: number;
export declare const TOTAL_TIMEOUT_MS: number;
export declare const MAX_URL_LENGTH: number;
export declare function isPrivateHost(hostname: string): boolean;
export declare function handleFetchProxy(request: Request, options?: { fetch?: typeof fetch; allowLocal?: boolean; connectTimeoutMs?: number; totalTimeoutMs?: number }): Promise<Response>;
