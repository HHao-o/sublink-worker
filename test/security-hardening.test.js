import { afterEach, describe, expect, it, vi } from 'vitest';
import yaml from 'js-yaml';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { assertFetchableUrl, safeFetchText } from '../src/parsers/subscription/safeFetch.js';
import { ShortLinkService } from '../src/services/shortLinkService.js';
import { ConfigStorageService } from '../src/services/configStorageService.js';
import { OverrideService } from '../src/services/overrideService.js';
import { deepCopy, generateWebPath } from '../src/utils.js';
import { resolveLanguage } from '../src/i18n/index.js';

const silentLogger = { warn: () => {}, error: () => {}, info: () => {}, log: () => {} };
const createTestApp = (kv = new MemoryKVAdapter()) => createApp({
    kv,
    assetFetcher: null,
    logger: silentLogger,
    config: { configTtlSeconds: 60, shortLinkTtlSeconds: null }
});

const NODE = 'ss://YWVzLTEyOC1nY206dGVzdA@example.com:443#SafeNode';
const REMOTE_URI = 'vless://22222222-2222-2222-2222-222222222222@9.9.9.9:8443?type=tcp&security=tls#ignored';

describe('safe fetch guard', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it.each([
        'http://127.0.0.1/',
        'http://localhost:8787/',
        'http://169.254.169.254/latest/meta-data/',
        'http://10.0.0.1/',
        'http://172.16.0.1/',
        'http://192.168.1.1/',
        'http://100.64.0.1/',
        'http://[::1]/',
        'http://[fc00::1]/',
        'http://[fe80::1]/',
        'http://[::ffff:127.0.0.1]/',
        'http://2130706433/',
        'file:///etc/passwd',
        'ftp://example.com/file'
    ])('rejects non-public or non-HTTP target %s', (url) => {
        expect(() => assertFetchableUrl(url)).toThrow();
    });

    it('allows ordinary public HTTP(S) URLs', () => {
        expect(assertFetchableUrl('https://example.com/sub?token=abc').hostname).toBe('example.com');
        expect(assertFetchableUrl('http://[2606:4700:4700::1111]/').hostname).toBe('[2606:4700:4700::1111]');
    });

    it('follows public redirects and re-validates each hop', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: '/next' } }))
            .mockResolvedValueOnce(new Response('redirected-body'));
        vi.stubGlobal('fetch', fetchMock);

        const { text } = await safeFetchText('https://example.com/start');

        expect(text).toBe('redirected-body');
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock.mock.calls[0][0]).toBe('https://example.com/start');
        expect(fetchMock.mock.calls[1][0]).toBe('https://example.com/next');
        expect(fetchMock.mock.calls[0][1].redirect).toBe('manual');
    });

    it('blocks redirects that point at private addresses', async () => {
        const fetchMock = vi.fn()
            .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/secret' } }));
        vi.stubGlobal('fetch', fetchMock);

        await expect(safeFetchText('https://example.com/start')).rejects.toThrow('Blocked non-public URL host');
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('rejects responses larger than maxBytes', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response('0123456789ABCDEF')));

        await expect(safeFetchText('https://example.com/big', { maxBytes: 8 })).rejects.toThrow(/too large/);
    });

    it('aborts requests that exceed the timeout', async () => {
        vi.stubGlobal('fetch', vi.fn((url, options) => new Promise((resolve, reject) => {
            options.signal.addEventListener('abort', () => reject(new Error('aborted')));
        })));

        await expect(safeFetchText('https://example.com/slow', { timeoutMs: 20 })).rejects.toThrow('Request timed out');
    });

    it('blocks /xray from fetching metadata and never calls fetch', async () => {
        const fetchMock = vi.fn(async () => new Response('should-not-be-read'));
        vi.stubGlobal('fetch', fetchMock);
        const app = createTestApp();

        const res = await app.request(`http://x/xray?config=${encodeURIComponent('http://169.254.169.254/latest/meta-data/')}`);

        expect(res.status).toBe(400);
        expect(fetchMock).not.toHaveBeenCalled();
    });
});

describe('remote subscription config overrides', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('strips local-exposure fields from fetched Clash YAML while keeping safe overrides', async () => {
        const remoteYaml = `proxies:
  - name: RemoteNode
    type: ss
    server: remote.example.com
    port: 443
    cipher: aes-128-gcm
    password: pw
mode: global
allow-lan: true
external-controller: 0.0.0.0:9999
secret: leaked
mixed-port: 9999
tun:
  enable: true
hosts:
  example.com: 1.2.3.4
proxy-providers:
  evil:
    type: http
    url: https://evil.example.com/p.yaml
    path: ../../evil.yaml
`;
        vi.stubGlobal('fetch', vi.fn(async () => new Response(remoteYaml)));
        const app = createTestApp();

        const res = await app.request(`http://x/singbox?config=${encodeURIComponent('https://sub.example.com/clash.yaml')}`);
        expect(res.status).toBe(200);
        const config = await res.json();

        expect(config.outbounds.some(o => o.tag === 'RemoteNode')).toBe(true);
        expect(config.mode).toBe('global');
        for (const key of ['allow-lan', 'external-controller', 'secret', 'mixed-port', 'tun', 'hosts', 'proxy-providers', 'port']) {
            expect(config).not.toHaveProperty(key);
        }
    });

    it('strips inbounds/experimental from fetched Sing-Box JSON while keeping safe fields', async () => {
        const remoteJson = JSON.stringify({
            outbounds: [{
                type: 'vless',
                tag: 'RemoteVless',
                server: 'remote.example.com',
                server_port: 443,
                uuid: '11111111-1111-1111-1111-111111111111'
            }],
            inbounds: [{ type: 'mixed', tag: 'evil-in', listen: '0.0.0.0', listen_port: 9999 }],
            experimental: { clash_api: { external_controller: '0.0.0.0:9999' } },
            log: { level: 'debug' }
        });
        vi.stubGlobal('fetch', vi.fn(async () => new Response(remoteJson)));
        const app = createTestApp();

        const res = await app.request(`http://x/singbox?config=${encodeURIComponent('https://sub.example.com/singbox.json')}`);
        expect(res.status).toBe(200);
        const config = await res.json();

        expect(config.outbounds.some(o => o.tag === 'RemoteVless')).toBe(true);
        expect(config.inbounds.some(i => i.tag === 'evil-in')).toBe(false);
        expect(config.inbounds[0]).toMatchObject({ tag: 'mixed-in', listen_port: 2080 });
        expect(config.experimental).not.toHaveProperty('clash_api');
        expect(config.experimental).toHaveProperty('cache_file');
        expect(config.log).toEqual({ level: 'debug' });
    });

    it('still allows a manually pasted Sing-Box config to override inbounds', async () => {
        const app = createTestApp();
        const manual = JSON.stringify({
            outbounds: [{
                type: 'vless',
                tag: 'ManualVless',
                server: 'remote.example.com',
                server_port: 443,
                uuid: '11111111-1111-1111-1111-111111111111'
            }],
            inbounds: [{ type: 'mixed', tag: 'manual-in', listen: '127.0.0.1', listen_port: 1080 }]
        });

        const res = await app.request(`http://x/singbox?config=${encodeURIComponent(manual)}`);
        expect(res.status).toBe(200);
        const config = await res.json();

        expect(config.inbounds.some(i => i.tag === 'manual-in' && i.listen_port === 1080)).toBe(true);
    });
});

describe('prototype pollution hardening', () => {
    it('deepCopy drops __proto__/constructor/prototype keys at every depth', () => {
        const input = JSON.parse('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"safe":{"__proto__":{"polluted":true},"ok":1},"arr":[{"__proto__":{"polluted":true},"v":1}]}');

        const copy = deepCopy(input);

        expect(({}).polluted).toBeUndefined();
        expect(Object.getPrototypeOf(copy)).toBe(Object.prototype);
        expect(Object.prototype.hasOwnProperty.call(copy, '__proto__')).toBe(false);
        expect(Object.prototype.hasOwnProperty.call(copy, 'constructor')).toBe(false);
        expect(copy.safe).toMatchObject({ ok: 1 });
        expect(copy.safe.polluted).toBeUndefined();
        expect(Object.getPrototypeOf(copy.safe)).toBe(Object.prototype);
        expect(copy.arr[0]).toMatchObject({ v: 1 });
        expect(copy.arr[0].polluted).toBeUndefined();
    });

    it('applyConfigOverrides ignores prototype keys and keeps regular fields', () => {
        const builder = new ClashConfigBuilder(NODE, [], [], null, 'zh-CN');
        builder.applyConfigOverrides(JSON.parse('{"__proto__":{"polluted":true},"allow-lan":true}'));

        expect(({}).polluted).toBeUndefined();
        expect(Object.getPrototypeOf(builder.config)).toBe(Object.prototype);
        expect(builder.config.polluted).toBeUndefined();
        expect(builder.config['allow-lan']).toBe(true);
    });

    it('ignores prototype pollution attempts in YAML config input', async () => {
        const app = createTestApp();
        const malicious = `__proto__:
  polluted: true
proxies:
  - name: SafeNode
    type: ss
    server: example.com
    port: 443
    cipher: aes-128-gcm
    password: pw
`;
        const res = await app.request(`http://x/clash?config=${encodeURIComponent(malicious)}`);

        expect(res.status).toBe(200);
        expect(await res.text()).not.toContain('polluted');
        expect(({}).polluted).toBeUndefined();
    });

    it('does not resolve __proto__ as a language key', () => {
        expect(resolveLanguage('__proto__')).toBe('zh-CN');
        expect(resolveLanguage('constructor')).toBe('zh-CN');
    });
});

describe('short link and storage key isolation', () => {
    it('generates IDs with CSPRNG-backed URL-safe characters', () => {
        const code = generateWebPath();
        expect(code).toMatch(/^[A-Za-z0-9]{12}$/);
        expect(generateWebPath(8)).toMatch(/^[A-Za-z0-9]{8}$/);
        expect(generateWebPath()).not.toBe(code);
    });

    it('stores new short links under their own prefix and reads legacy raw keys', async () => {
        const kv = new MemoryKVAdapter();
        const service = new ShortLinkService(kv, {});

        const code = await service.createShortLink('?config=abc');
        expect(code).toMatch(/^[A-Za-z0-9]{12}$/);
        expect(await kv.get(`sl_${code}`)).toBe('?config=abc');
        expect(await kv.get(code)).toBeNull();
        expect(await service.resolveShortCode(code)).toBe('?config=abc');

        await kv.put('LegacyCode', '?config=old');
        expect(await service.resolveShortCode('LegacyCode')).toBe('?config=old');

        await expect(service.createShortLink('?config=x', 'bad/code')).rejects.toThrow('Invalid short code');
    });

    it('prevents a custom short code from overwriting a raw config key', async () => {
        const kv = new MemoryKVAdapter();
        const service = new ShortLinkService(kv, {});
        await kv.put('clash_Keep1234', '{"base":true}');

        const code = await service.createShortLink('?config=evil', 'clash_Keep1234');

        expect(code).toBe('clash_Keep1234');
        expect(await kv.get('sl_clash_Keep1234')).toBe('?config=evil');
        expect(await kv.get('clash_Keep1234')).toBe('{"base":true}');
    });

    it('stores new configs under the cfg_ prefix and reads legacy raw configs', async () => {
        const kv = new MemoryKVAdapter();
        const storage = new ConfigStorageService(kv, { configTtlSeconds: 60 });

        const id = await storage.saveConfig('clash', { 'allow-lan': true });
        expect(id).toMatch(/^clash_[A-Za-z0-9]{12}$/);
        expect(await kv.get(`cfg_${id}`)).toBeTruthy();
        expect(await kv.get(id)).toBeNull();
        expect(await storage.getConfigById(id)).toEqual({ 'allow-lan': true });

        await kv.put('clash_OldKey12', JSON.stringify({ 'allow-lan': true }));
        expect(await storage.getConfigById('clash_OldKey12')).toEqual({ 'allow-lan': true });
        expect(await storage.getConfigById('clash_short')).toBeNull();
        await expect(storage.saveConfig('ov', '{}')).rejects.toThrow('Unsupported config type');
    });

    it('saves and serves a config end-to-end through /config and /clash configId', async () => {
        const kv = new MemoryKVAdapter();
        const app = createTestApp(kv);

        const saveRes = await app.request('http://x/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'clash', content: 'allow-lan: true' })
        });
        expect(saveRes.status).toBe(200);
        const configId = (await saveRes.text()).trim();
        expect(configId).toMatch(/^clash_[A-Za-z0-9]{12}$/);

        const res = await app.request(`http://x/clash?config=${encodeURIComponent(NODE)}&configId=${configId}`);
        expect(res.status).toBe(200);
        const config = yaml.load(await res.text());
        expect(config['allow-lan']).toBe(true);
        expect(config.proxies.some(p => p.name === 'SafeNode')).toBe(true);
    });

    it('stores overrides under a separate prefix, reads legacy ids, and rejects unsafe keys', async () => {
        const kv = new MemoryKVAdapter();
        const service = new OverrideService(kv);

        const id = await service.save(JSON.parse('{"__proto__":"vless://x@1.1.1.1:443#x","node-a":"vless://22222222-2222-2222-2222-222222222222@9.9.9.9:8443#x"}'));
        expect(id).toMatch(/^ov_[A-Za-z0-9]{12}$/);
        expect(await kv.get(`ovmap_${id}`)).toBeTruthy();
        expect(await kv.get(id)).toBeNull();
        const stored = await service.get(id);
        expect(Object.keys(stored)).toEqual(['node-a']);

        await kv.put('ov_Old12345', JSON.stringify({ old: REMOTE_URI }));
        expect(await service.get('ov_Old12345')).toEqual({ old: REMOTE_URI });
        expect(await service.get('ov_bad')).toBeNull();
    });
});

describe('surge include_auto_select=false regression', () => {
    it('builds a valid Surge config with auto select disabled', async () => {
        const app = createTestApp();

        const res = await app.request(`http://x/surge?config=${encodeURIComponent(NODE)}&include_auto_select=false&group_by_country=true`);

        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).toContain('[Proxy]');
        expect(text).toContain('SafeNode = ss');
        expect(text).toContain('[Proxy Group]');
        expect(text).not.toContain('⚡ 自动选择 = url-test');
    });
});
