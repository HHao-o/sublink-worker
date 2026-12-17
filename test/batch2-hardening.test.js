import { describe, expect, it, vi } from 'vitest';
import yaml from 'js-yaml';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { ProxyParser } from '../src/parsers/ProxyParser.js';
import {
    encodeBase64,
    decodeBase64,
    parseServerInfo,
    parseUrlParams,
    sanitizeProxyNode,
    buildCountryNameFilter,
    COUNTRY_DATA
} from '../src/utils.js';

const silentLogger = { warn: () => {}, error: () => {}, info: () => {}, log: () => {} };
const createTestApp = ({ kv = new MemoryKVAdapter(), logger = silentLogger } = {}) => createApp({
    kv,
    assetFetcher: null,
    logger,
    config: { configTtlSeconds: 60, shortLinkTtlSeconds: null }
});

const GOOD_NODE = 'vless://11111111-1111-1111-1111-111111111111@example.com:443?type=tcp&security=tls#GoodNode';
const BAD_PORT_NODE = 'vless://22222222-2222-2222-2222-222222222222@example.com:70000?type=tcp&security=tls#BadPort';
const MISSING_PORT_NODE = 'vless://33333333-3333-3333-3333-333333333333@example.com?type=tcp&security=tls#NoPort';

describe('error handling', () => {
    it('returns a generic 500 body and logs the internal error', async () => {
        const logger = { warn: vi.fn(), error: vi.fn(), info: vi.fn(), log: vi.fn() };
        const failingKv = {
            get: vi.fn(async () => null),
            put: vi.fn(async () => {
                throw new Error('internal kv detail /var/lib/secret');
            }),
            delete: vi.fn(async () => {})
        };
        const app = createTestApp({ kv: failingKv, logger });

        const res = await app.request(`http://x/shorten-v2?url=${encodeURIComponent('http://example.com/?config=abc')}&shortCode=validcode`);

        expect(res.status).toBe(500);
        const text = await res.text();
        expect(text).toBe('Internal Server Error');
        expect(text).not.toContain('internal kv detail');
        expect(logger.error).toHaveBeenCalled();
    });

    it('returns a 400 for malformed config JSON without internal messages', async () => {
        const app = createTestApp();

        const res = await app.request('http://x/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{bad'
        });

        expect(res.status).toBe(400);
        const text = await res.text();
        expect(text).toBe('Invalid JSON payload');
        expect(text).not.toContain('Unexpected');
    });

    it('returns a safe 400 for invalid YAML content', async () => {
        const app = createTestApp();

        const res = await app.request('http://x/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'clash', content: 'proxies: [unclosed' })
        });

        expect(res.status).toBe(400);
        const text = await res.text();
        expect(text).toBe('Invalid YAML config');
        expect(text).not.toContain('YAMLException');
    });

    it('returns 400 instead of 500 for missing or invalid config fields', async () => {
        const app = createTestApp();

        const missingFields = await app.request('http://x/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        expect(missingFields.status).toBe(400);

        const invalidContent = await app.request('http://x/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'singbox', content: 'not-valid-json' })
        });
        expect(invalidContent.status).toBe(400);
        expect(await invalidContent.text()).toBe('Config content is not valid JSON');
    });
});

describe('security response headers', () => {
    it('sets hardening headers on dynamic responses and marks them no-store', async () => {
        const app = createTestApp();

        const res = await app.request(`http://x/clash?config=${encodeURIComponent(GOOD_NODE)}`);

        expect(res.status).toBe(200);
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('referrer-policy')).toBe('no-referrer');
        expect(res.headers.get('x-frame-options')).toBe('DENY');
        expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
        expect(res.headers.get('cache-control')).toBe('no-store');
    });

    it('applies the same headers on the HTML page', async () => {
        const app = createTestApp();

        const res = await app.request('http://x/');

        expect(res.status).toBe(200);
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('x-frame-options')).toBe('DENY');
        expect(res.headers.get('cache-control')).toBe('no-store');
    });
});

describe('node parsing validation', () => {
    it('does not slice the host when a server has no port', () => {
        expect(parseServerInfo('example.com')).toEqual({ host: 'example.com', port: null });
        expect(parseServerInfo('example.com:0')).toEqual({ host: 'example.com', port: null });
        expect(parseServerInfo('example.com:70000')).toEqual({ host: 'example.com', port: null });
        expect(parseServerInfo('[2001:db8::1]:443')).toEqual({ host: '2001:db8::1', port: 443 });
        expect(parseServerInfo('example.com:443')).toEqual({ host: 'example.com', port: 443 });
    });

    it('reads a fragment even when the link has no query string', () => {
        expect(parseUrlParams('trojan://pass@example.com:443#NoQuery')).toEqual({
            addressPart: 'pass@example.com:443',
            params: {},
            name: 'NoQuery'
        });
        expect(parseUrlParams('vless://uuid@example.com:443?security=tls#WithQuery')).toMatchObject({
            addressPart: 'uuid@example.com:443',
            name: 'WithQuery'
        });
    });

    it('keeps a no-query link through the generic parser', async () => {
        const parsed = await ProxyParser.parse('trojan://pass@example.com:443#NoQuery');

        expect(parsed).toMatchObject({ tag: 'NoQuery', server: 'example.com', server_port: 443, type: 'trojan' });
    });

    it.each([
        BAD_PORT_NODE,
        MISSING_PORT_NODE,
        'vless://44444444-4444-4444-4444-444444444444@example.com:0?type=tcp&security=tls#ZeroPort',
        'vless://55555555-5555-5555-5555-555555555555@bad host:443?type=tcp&security=tls#SpaceHost'
    ])('drops nodes with invalid server or port: %s', async (uri) => {
        expect(await ProxyParser.parse(uri)).toBeUndefined();
    });

    it('sanitizes control characters in tags and normalizes server fields', () => {
        expect(sanitizeProxyNode({ type: 'vless', server: ' bad host', server_port: 443, tag: 'x' })).toBeNull();
        expect(sanitizeProxyNode({ type: 'vless', server: ' example.com ', server_port: '443', tag: ' Node\nName ' })).toEqual({
            type: 'vless',
            server: 'example.com',
            server_port: 443,
            tag: 'NodeName'
        });
    });

    it('keeps valid hysteria2 port-hopping ranges', async () => {
        const parsed = await ProxyParser.parse('hysteria2://pass@example.com:30000-30099/?sni=a.com#hop');

        expect(parsed).toMatchObject({ tag: 'hop', server: 'example.com', server_port: 30000, ports: '30000-30099' });
    });

    it('drops invalid nodes while keeping valid ones in Clash output', async () => {
        const builder = new ClashConfigBuilder([GOOD_NODE, BAD_PORT_NODE, MISSING_PORT_NODE].join('\n'), [], [], null, 'zh-CN');
        const config = yaml.load(await builder.build());

        expect(config.proxies.map(p => p.name)).toEqual(['GoodNode']);
    });

    it('filters invalid nodes from the /parse preview', async () => {
        const app = createTestApp();
        const res = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config: [GOOD_NODE, BAD_PORT_NODE, MISSING_PORT_NODE].join('\n') })
        });

        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.proxies.map(p => p.tag)).toEqual(['GoodNode']);
    });
});

describe('base64 and country grouping performance helpers', () => {
    it('round-trips UTF-8 and large texts through Base64', () => {
        expect(encodeBase64('')).toBe('');
        expect(encodeBase64('hello')).toBe('aGVsbG8=');
        expect(decodeBase64('')).toBe('');

        const large = `用戶:密碼😀\n${'ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#节点\n'.repeat(2000)}`;
        const encoded = encodeBase64(large);
        expect(decodeBase64(encoded)).toBe(large);
    });

    it('caches country filter regexes by country signature', () => {
        const first = buildCountryNameFilter(COUNTRY_DATA.HK);
        const second = buildCountryNameFilter({ emoji: COUNTRY_DATA.HK.emoji, aliases: [...COUNTRY_DATA.HK.aliases] });

        expect(first).toBe(second);
        expect(first).toContain('(?i)');
    });
});
