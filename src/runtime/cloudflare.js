import { CloudflareKVAdapter } from '../adapters/kv/cloudflareKv.js';

function parseOptionalTtl(value) {
    if (value === undefined || value === null || value === '') return undefined;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) return undefined;
    const seconds = Math.floor(parsed);
    // Cloudflare KV rejects expirationTtl values below 60 seconds.
    return seconds > 0 ? Math.max(seconds, 60) : 0;
}

export function createCloudflareRuntime(env) {
    const shortLinkTtlSeconds = parseOptionalTtl(env?.SHORT_LINK_TTL_SECONDS);
    return {
        kv: env?.SUBLINK_KV ? new CloudflareKVAdapter(env.SUBLINK_KV) : null,
        assetFetcher: env?.ASSETS ? (request) => env.ASSETS.fetch(request) : null,
        logger: console,
        config: {
            configTtlSeconds: parseOptionalTtl(env?.CONFIG_TTL_SECONDS),
            shortLinkTtlSeconds: shortLinkTtlSeconds || null
        }
    };
}
