import { afterEach, describe, it, expect, vi } from 'vitest';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { encodeBase64 } from '../src/utils.js';

const app = createApp({ kv: new MemoryKVAdapter(), assetFetcher: null, logger: console, config: {} });

const BACK = [
    'socks5://user:secret@disp.example.com:8001#back-socks',
    'vless://11111111-1111-1111-1111-111111111111@1.2.3.4:443?type=tcp&security=tls&sni=example.com#back-vless'
].join('\n');

const FRONT = 'ss://YWVzLTEyOC1nY206cGFzcw==@front.example.com:8443#front-ss';

async function parse(body) {
    const res = await app.request('http://x/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return { res, json: res.ok ? await res.json() : null };
}

describe('POST /parse', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('lists parsed nodes with the fields the UI needs', async () => {
        const { res, json } = await parse({ config: BACK });

        expect(res.status).toBe(200);
        const names = json.proxies.map(p => p.tag);
        expect(names).toEqual(['back-socks', 'back-vless']);

        const socks = json.proxies.find(p => p.tag === 'back-socks');
        expect(socks).toMatchObject({
            type: 'socks',
            server: 'disp.example.com',
            port: 8001
        });
    });

    it('leaves role empty outside chain mode', async () => {
        const { json } = await parse({ config: BACK });

        expect(json.proxies.every(p => p.role === null)).toBe(true);
    });

    it('never exposes credentials', async () => {
        const { json } = await parse({ config: BACK });

        const serialized = JSON.stringify(json);
        expect(serialized).not.toContain('secret');
        expect(serialized).not.toContain('11111111-1111-1111-1111-111111111111');
        expect(serialized).not.toContain('YWVzLTEyOC1nY206cGFzcw');
    });

    it('marks front and back nodes in chain mode', async () => {
        const { json } = await parse({ config: BACK, chain: FRONT });

        const front = json.proxies.filter(p => p.role === 'front');
        const back = json.proxies.filter(p => p.role === 'back');

        expect(front.map(p => p.tag)).toEqual(['front-ss']);
        expect(back.map(p => p.tag)).toEqual(['back-socks', 'back-vless']);
    });

    it('rejects a request without config', async () => {
        const res = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });

        expect(res.status).toBe(400);
    });

    it('returns an empty list for input with no nodes', async () => {
        const { res, json } = await parse({ config: 'not a node' });

        expect(res.status).toBe(200);
        expect(json.proxies).toEqual([]);
    });

    it('reports the source line for a line-per-node list', async () => {
        const { json } = await parse({ config: BACK });

        expect(json.proxies.map(p => p.line)).toEqual([0, 1]);
    });

    it('reports no line when the input is not a plain list', async () => {
        const yamlConfig = `proxies:
  - name: yaml-node
    type: ss
    server: 1.2.3.4
    port: 443
    cipher: aes-128-gcm
    password: p`;
        const { json } = await parse({ config: yamlConfig });

        expect(json.proxies).toHaveLength(1);
        expect(json.proxies[0].line).toBeNull();
    });

    it('matches the line of an encoded node name', async () => {
        const encoded = 'vless://11111111-1111-1111-1111-111111111111@1.2.3.4:443?type=tcp&security=tls#My%20Node';
        const { json } = await parse({ config: encoded });

        expect(json.proxies[0].tag).toBe('My Node');
        expect(json.proxies[0].line).toBe(0);
    });

    it('returns raw links only when includeRaw is requested', async () => {
        const parsed = await parse({ config: BACK, includeRaw: true });

        expect(parsed.res.status).toBe(200);
        expect(parsed.json.proxies.find(p => p.tag === 'back-socks').raw)
            .toBe('socks5://user:secret@disp.example.com:8001#back-socks');
        expect(parsed.json.proxies.find(p => p.tag === 'back-vless').raw)
            .toContain('vless://11111111-1111-1111-1111-111111111111@1.2.3.4:443');

        const withoutRaw = await parse({ config: BACK });
        expect(withoutRaw.json.proxies.every(p => p.raw === undefined)).toBe(true);
    });

    it('returns the original link for a directly pasted hysteria2 link', async () => {
        const link = 'hysteria2://vps_hy2_password_2026@38.47.105.5:8443?sni=bing.com&insecure=1#VMISS-hysteria2';
        const { res, json } = await parse({
            config: link,
            extra: 'trojan://pass@example.com:443?sni=a.com#extra-trojan',
            overrides: { 'VMISS-hysteria2': 'hy2://pass@1.2.3.4:8443?sni=b.com#replaced' },
            includeRaw: true
        });

        expect(res.status).toBe(200);
        const hysteria = json.proxies.find(p => p.tag === 'VMISS-hysteria2');
        expect(hysteria.raw).toBe('hy2://pass@1.2.3.4:8443?sni=b.com#replaced');
        expect(json.proxies.find(p => p.tag === 'extra-trojan').raw)
            .toBe('trojan://pass@example.com:443?sni=a.com#extra-trojan');

        const plain = await parse({ config: link, includeRaw: true });
        expect(plain.json.proxies[0]).toMatchObject({
            tag: 'VMISS-hysteria2',
            type: 'hysteria2',
            server: '38.47.105.5',
            port: 8443,
            raw: link
        });
    });

    it('returns original links for nodes from a subscription URL', async () => {
        const remoteLines = [
            'vless://11111111-1111-1111-1111-111111111111@1.2.3.4:443?type=tcp&security=tls#Remote%20A',
            'ss://YWVzLTEyOC1nY206cGFzcw==@remote.example.com:8388#Remote%20B'
        ].join('\n');
        vi.stubGlobal('fetch', vi.fn(async () => new Response(encodeBase64(remoteLines), { status: 200 })));

        const { res, json } = await parse({ config: 'https://sub.example.com/link', includeRaw: true });

        expect(res.status).toBe(200);
        expect(json.proxies.map(p => p.tag)).toEqual(['Remote A', 'Remote B']);
        // The subscription body is URL-decoded as a whole before line parsing,
        // so the fragment keeps the decoded name.
        expect(json.proxies[0].raw).toBe('vless://11111111-1111-1111-1111-111111111111@1.2.3.4:443?type=tcp&security=tls#Remote A');
        expect(json.proxies[1].raw).toBe('ss://YWVzLTEyOC1nY206cGFzcw==@remote.example.com:8388#Remote B');
    });
});
