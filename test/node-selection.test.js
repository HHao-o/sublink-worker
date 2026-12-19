import { afterEach, describe, expect, it, vi } from 'vitest';
import yaml from 'js-yaml';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { formLogicFn } from '../src/components/formLogic.js';
import { decodeBase64 } from '../src/utils.js';

const runtime = () => ({ kv: new MemoryKVAdapter(), assetFetcher: null, logger: console, config: {} });

const LINKS = [
    'vless://11111111-1111-1111-1111-111111111111@1.1.1.1:443?type=tcp&security=tls#node-a',
    'socks5://user:pass@2.2.2.2:1080#node-b',
    'trojan://pass@3.3.3.3:443?sni=a.com#node-c'
].join('\n');
const EXTRA = 'trojan://pass@4.4.4.4:443?sni=b.com#extra-node';
const FRONT = 'ss://YWVzLTEyOC1nY206cGFzcw==@front.example.com:8443#front-a';

function encodeIndices(indices, total) {
    const bytes = new Uint8Array(Math.ceil(total / 8));
    for (const index of indices) {
        bytes[index >> 3] |= 1 << (index & 7);
    }
    let binary = '';
    for (const byte of bytes) {
        binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function selection({ front, back }) {
    const parts = [];
    if (front) parts.push(`f:${encodeIndices(front.selected, front.total)}`);
    if (back) parts.push(`b:${encodeIndices(back.selected, back.total)}`);
    return parts.join(';');
}

function createData() {
    const fakeWindow = { APP_TRANSLATIONS: {}, PREDEFINED_RULE_SETS: { minimal: [] } };
    const fn = new Function('window', '(' + formLogicFn.toString() + ')(); return window;');
    return fn(fakeWindow).formData();
}

describe('node preview selection', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('filters every output format to the selected nodes', async () => {
        const app = createApp(runtime());
        const selected = encodeURIComponent(selection({ back: { selected: [2], total: 3 } }));
        const config = encodeURIComponent(LINKS);

        const clashRes = await app.request(`http://x/clash?config=${config}&selected=${selected}`);
        expect(clashRes.status).toBe(200);
        const clash = yaml.load(await clashRes.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['node-c']);

        const singboxRes = await app.request(`http://x/singbox?config=${config}&selected=${selected}`);
        expect(singboxRes.status).toBe(200);
        const singbox = await singboxRes.json();
        expect(singbox.outbounds.filter(outbound => outbound.server).map(outbound => outbound.tag)).toEqual(['node-c']);

        const surgeRes = await app.request(`http://x/surge?config=${config}&selected=${selected}`);
        expect(surgeRes.status).toBe(200);
        const surge = await surgeRes.text();
        expect(surge).toContain('node-c =');
        expect(surge).not.toContain('node-a =');
        expect(surge).not.toContain('node-b =');

        const xrayRes = await app.request(`http://x/xray?config=${config}&selected=${selected}`);
        expect(xrayRes.status).toBe(200);
        expect(decodeBase64(await xrayRes.text())).toBe('trojan://pass@3.3.3.3:443?sni=a.com#node-c');
    });

    it('keeps extra nodes in parse order when filtering', async () => {
        const app = createApp(runtime());
        const selected = encodeURIComponent(selection({ back: { selected: [1, 3], total: 4 } }));
        const url = `http://x/clash?config=${encodeURIComponent(LINKS)}&extra=${encodeURIComponent(EXTRA)}&selected=${selected}`;

        const res = await app.request(url);
        const clash = yaml.load(await res.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['node-b', 'extra-node']);

        const xrayRes = await app.request(`http://x/xray?config=${encodeURIComponent(LINKS)}&extra=${encodeURIComponent(EXTRA)}&selected=${selected}`);
        const lines = decodeBase64(await xrayRes.text()).split('\n');
        expect(lines).toHaveLength(2);
        expect(lines[0]).toContain('2.2.2.2:1080');
        expect(lines[1]).toContain('4.4.4.4:443');
    });

    it('treats front and back chain nodes as separate index spaces', async () => {
        const app = createApp(runtime());
        const selected = encodeURIComponent(selection({
            front: { selected: [0], total: 1 },
            back: { selected: [1], total: 2 }
        }));
        const config = encodeURIComponent(LINKS.split('\n').slice(0, 2).join('\n'));

        const clashRes = await app.request(`http://x/clash?config=${config}&chain=${encodeURIComponent(FRONT)}&selected=${selected}`);
        const clash = yaml.load(await clashRes.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['node-b', 'front-a']);
        expect(clash.proxies.some(proxy => proxy.name === 'node-a')).toBe(false);
        const frontGroup = clash['proxy-groups'].find(group => group.proxies?.includes('front-a'));
        expect(frontGroup.proxies).toEqual(['front-a']);
        expect(clash.proxies.find(proxy => proxy.name === 'node-b')['dialer-proxy']).toBe(frontGroup.name);

        // Sing-box ignores chain front nodes; its back selection still applies.
        const singboxRes = await app.request(`http://x/singbox?config=${config}&chain=${encodeURIComponent(FRONT)}&selected=${selected}`);
        const singbox = await singboxRes.json();
        expect(singbox.outbounds.filter(outbound => outbound.server).map(outbound => outbound.tag)).toEqual(['node-b']);
    });

    it('inlines selected nodes from a Clash provider subscription instead of keeping a provider', async () => {
        const remoteYaml = `proxies:
  - name: provider-one
    type: ss
    server: 1.1.1.1
    port: 443
    cipher: aes-128-gcm
    password: p
  - name: provider-two
    type: ss
    server: 2.2.2.2
    port: 443
    cipher: aes-128-gcm
    password: p`;
        vi.stubGlobal('fetch', vi.fn(async () => new Response(remoteYaml, { status: 200 })));
        const app = createApp(runtime());
        const selected = encodeURIComponent(selection({ back: { selected: [1], total: 2 } }));

        const res = await app.request(`http://x/clash?config=${encodeURIComponent('https://sub.example.com/clash')}&selected=${selected}`);
        expect(res.status).toBe(200);
        const clash = yaml.load(await res.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['provider-two']);
        expect(clash['proxy-providers']).toBeUndefined();
    });

    it('drops upstream groups that a node selection leaves empty', async () => {
        const remoteYaml = `proxies:
  - name: node-a
    type: ss
    server: 1.1.1.1
    port: 443
    cipher: aes-128-gcm
    password: p
  - name: node-b
    type: ss
    server: 2.2.2.2
    port: 443
    cipher: aes-128-gcm
    password: p
proxy-groups:
  - name: "🇭🇰 香港节点"
    type: url-test
    proxies:
      - node-b
  - name: "Mixed Group"
    type: url-test
    proxies:
      - node-a
      - node-b`;
        vi.stubGlobal('fetch', vi.fn(async () => new Response(remoteYaml, { status: 200 })));
        const app = createApp(runtime());
        const selected = encodeURIComponent(selection({ back: { selected: [0], total: 2 } }));

        const res = await app.request(`http://x/clash?config=${encodeURIComponent('https://sub.example.com/clash')}&selected=${selected}`);
        expect(res.status).toBe(200);
        const clash = yaml.load(await res.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['node-a']);
        expect(clash['proxy-groups'].find(group => group.name === '🇭🇰 香港节点')).toBeUndefined();
        const mixedGroup = clash['proxy-groups'].find(group => group.name === 'Mixed Group');
        expect(mixedGroup.proxies).toEqual(['node-a']);
    });

    it('ignores malformed selection and keeps all nodes when none is selected', async () => {
        const app = createApp(runtime());
        const config = encodeURIComponent(LINKS);

        for (const suffix of ['', '&selected=', '&selected=garbage', '&selected=b%3A%40%40']) {
            const res = await app.request(`http://x/clash?config=${config}${suffix}`);
            expect(res.status).toBe(200);
            const clash = yaml.load(await res.text());
            expect(clash.proxies.map(proxy => proxy.name)).toEqual(['node-a', 'node-b', 'node-c']);
        }
    });
});

describe('node selection client state', () => {
    it('toggles a node and emits a compact back bitset', () => {
        const data = createData();
        data.parsedNodes = [{ tag: 'a', role: null }, { tag: 'b', role: null }, { tag: 'c', role: null }];

        expect(data.hasNodeSelection()).toBe(false);
        expect(data.buildNodeSelectionParam()).toBe('');

        data.toggleNodeSelection(1);
        expect(data.isNodeSelected(1)).toBe(true);
        expect(data.hasNodeSelection()).toBe(true);
        expect(data.buildNodeSelectionParam()).toBe('b:Ag');

        data.toggleNodeSelection(1);
        expect(data.hasNodeSelection()).toBe(false);
        expect(data.buildNodeSelectionParam()).toBe('');
    });

    it('selects all and clears on a second click', () => {
        const data = createData();
        data.parsedNodes = [{ role: null }, { role: null }, { role: null }];

        data.toggleNodeSelection(0);
        data.toggleSelectAllNodes();
        expect(data.selectedNodeCount).toBe(3);
        expect(data.allNodesSelected()).toBe(true);
        expect(data.buildNodeSelectionParam()).toBe('');

        data.toggleSelectAllNodes();
        expect(data.selectedNodeCount).toBe(0);
        expect(data.allNodesSelected()).toBe(false);
        expect(data.hasNodeSelection()).toBe(false);
    });

    it('uses separate local indexes for chain front and back nodes', () => {
        const data = createData();
        data.parsedNodes = [
            { role: 'front' }, { role: 'front' },
            { role: 'back' }, { role: 'back' }, { role: null }
        ];

        data.toggleNodeSelection(1);
        data.toggleNodeSelection(2);
        expect(data.buildNodeSelectionParam()).toBe('f:Ag;b:AQ');
    });

    it('does not select when clicking node actions and skips single-node lists', () => {
        const data = createData();
        data.parsedNodes = [{ role: null }, { role: null }];

        data.toggleNodeSelection(0, { target: { closest: () => ({}) } });
        expect(data.selectedNodeCount).toBe(0);

        data.toggleNodeSelection(0, { target: { closest: () => null } });
        expect(data.selectedNodeCount).toBe(1);

        const single = createData();
        single.parsedNodes = [{ role: null }];
        single.toggleNodeSelection(0);
        expect(single.selectedNodeCount).toBe(0);
    });

    it('adds the selection parameter when generating links', () => {
        const src = formLogicFn.toString();
        expect(src).toContain("params.set('selected', selectionParam)");
        expect(src).toContain("params.delete('selected')");
    });
});
