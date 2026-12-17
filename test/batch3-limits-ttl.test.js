import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { ConfigStorageService } from '../src/services/configStorageService.js';
import { ShortLinkService } from '../src/services/shortLinkService.js';
import { OverrideService } from '../src/services/overrideService.js';
import { createCloudflareRuntime } from '../src/runtime/cloudflare.js';

const silentLogger = { warn: () => {}, error: () => {}, info: () => {}, log: () => {} };
const createTestApp = (config = {}, kv = new MemoryKVAdapter()) => createApp({
    kv,
    assetFetcher: null,
    logger: silentLogger,
    config
});
const NODE = 'ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#SafeNode';

function createRecordingKv() {
    const calls = [];
    return {
        calls,
        kv: {
            get: vi.fn(async () => null),
            put: vi.fn(async (key, value, options) => {
                calls.push({ key, value, options });
            }),
            delete: vi.fn(async () => {})
        }
    };
}

describe('request and parameter limits', () => {
    it('rejects oversized query parameters with 414 and keeps hardening headers', async () => {
        const app = createTestApp();

        const res = await app.request(`http://x/clash?config=${encodeURIComponent(NODE)}&ua=${'a'.repeat(513)}`);

        expect(res.status).toBe(414);
        expect(await res.text()).toBe('ua parameter is too long');
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('rejects oversized config fields in POST /parse', async () => {
        const app = createTestApp();

        const res = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config: 'x'.repeat(2 * 1024 * 1024 + 1) })
        });

        expect(res.status).toBe(413);
        expect(await res.text()).toBe('config is too long');
    });

    it('rejects request bodies larger than 5 MB', async () => {
        const app = createTestApp();

        const res = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: 'x'.repeat(5 * 1024 * 1024 + 1)
        });

        expect(res.status).toBe(413);
        expect(await res.text()).toBe('Payload Too Large');
    });

    it('caps stored configs, short-link queries and override tables', async () => {
        const kv = new MemoryKVAdapter();
        const storage = new ConfigStorageService(kv, { configTtlSeconds: 60 });
        await expect(storage.saveConfig('singbox', 'x'.repeat(2 * 1024 * 1024 + 1)))
            .rejects.toThrow('Config content is too large');

        const links = new ShortLinkService(kv, {});
        await expect(links.createShortLink(`?a=${'x'.repeat(2 * 1024 * 1024)}`))
            .rejects.toThrow('Short link query is too long');

        const overrides = new OverrideService(kv);
        await expect(overrides.save({ 'node-a': `vless://${'x'.repeat(8192)}` }))
            .rejects.toThrow('Override URI is too long');

        const many = {};
        for (let i = 0; i < 2001; i++) many[`node-${i}`] = 'vless://x';
        await expect(overrides.save(many)).rejects.toThrow('Too many overrides');
    });
});

describe('optional TTL support on Cloudflare runtime', () => {
    it('reads optional TTL variables and clamps KV minimum', () => {
        const binding = new MemoryKVAdapter();
        const configured = createCloudflareRuntime({
            SUBLINK_KV: binding,
            CONFIG_TTL_SECONDS: '120',
            SHORT_LINK_TTL_SECONDS: '30'
        });
        expect(configured.config).toEqual({ configTtlSeconds: 120, shortLinkTtlSeconds: 60 });

        const defaults = createCloudflareRuntime({ SUBLINK_KV: binding });
        expect(defaults.config).toEqual({ configTtlSeconds: undefined, shortLinkTtlSeconds: null });

        const disabled = createCloudflareRuntime({
            SUBLINK_KV: binding,
            CONFIG_TTL_SECONDS: '0',
            SHORT_LINK_TTL_SECONDS: '0'
        });
        expect(disabled.config).toEqual({ configTtlSeconds: 0, shortLinkTtlSeconds: null });
    });

    it('applies short-link TTL and keeps overrides alive longer', async () => {
        const { calls, kv } = createRecordingKv();
        const app = createTestApp({ configTtlSeconds: 3600, shortLinkTtlSeconds: 300 }, kv);

        const shortRes = await app.request(`http://x/shorten-v2?url=${encodeURIComponent('http://example.com/?a=1')}&shortCode=ttltest`);
        expect(shortRes.status).toBe(200);
        expect(calls.find(entry => entry.key === 'sl_ttltest')?.options).toEqual({ expirationTtl: 300 });

        const overrideRes = await app.request('http://x/overrides', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ overrides: { 'node-a': 'vless://22222222-2222-2222-2222-222222222222@9.9.9.9:8443#x' } })
        });
        expect(overrideRes.status).toBe(200);
        const overridePut = calls.find(entry => entry.key.startsWith('ovmap_'));
        expect(overridePut?.options).toEqual({ expirationTtl: 600 });
    });

    it('keeps no TTL by default when short-link expiry is not configured', async () => {
        const { calls, kv } = createRecordingKv();
        const app = createTestApp({}, kv);

        await app.request(`http://x/shorten-v2?url=${encodeURIComponent('http://example.com/?a=1')}&shortCode=notll`);
        await app.request('http://x/overrides', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ overrides: { 'node-a': 'vless://22222222-2222-2222-2222-222222222222@9.9.9.9:8443#x' } })
        });

        expect(calls.find(entry => entry.key === 'sl_notll')?.options).toBeUndefined();
        expect(calls.find(entry => entry.key.startsWith('ovmap_'))?.options).toBeUndefined();
    });

    it('wires Cloudflare env TTL settings through createApp', async () => {
        const { calls, kv } = createRecordingKv();
        const runtime = createCloudflareRuntime({
            SUBLINK_KV: kv,
            CONFIG_TTL_SECONDS: '120',
            SHORT_LINK_TTL_SECONDS: '300'
        });
        const app = createApp({ ...runtime, assetFetcher: null, logger: silentLogger });

        const res = await app.request('http://x/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'singbox', content: '{}' })
        });

        expect(res.status).toBe(200);
        expect(calls[0]?.key).toMatch(/^cfg_singbox_/);
        expect(calls[0]?.options).toEqual({ expirationTtl: 120 });
    });
});
