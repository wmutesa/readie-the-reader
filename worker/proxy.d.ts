export declare const MAX_BYTES: number;
export declare function isPrivateHost(hostname: string): boolean;
export declare function handleFetchProxy(request: Request, options?: { fetch?: typeof fetch; allowLocal?: boolean }): Promise<Response>;
