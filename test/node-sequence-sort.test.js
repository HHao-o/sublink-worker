import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { decodeBase64, getNodeSequenceTokens, sortNodesBySequence, sortRawLinksBySequence } from '../src/utils.js';

const runtime = () => ({ kv: new MemoryKVAdapter(), assetFetcher: null, logger: console, config: {} });

const TROJAN = (server, tag) => `trojan://pass@${server}:443?sni=a.com#${tag}`;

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

function selection({ back }) {
    return `b:${encodeIndices(back.selected, back.total)}`;
}

describe('node sequence sorting', () => {
    it('sorts numbered nodes naturally without moving unnumbered names', () => {
        const items = [
            { tag: '美国-55' },
            { tag: '日本-东京' },
            { tag: '美国-04' },
            { tag: '美国-50' },
            { tag: '美国-16' }
        ];
        expect(sortNodesBySequence(items).map(item => item.tag)).toEqual([
            '美国-04',
            '日本-东京',
            '美国-16',
            '美国-50',
            '美国-55'
        ]);
    });

    it('compares multiple numbers and ignores digits inside ASCII words', () => {
        expect(getNodeSequenceTokens('V2Ray')).toEqual([]);
        expect(getNodeSequenceTokens('Hysteria2')).toEqual([]);
        expect(getNodeSequenceTokens('美国-04')).toEqual(['04']);

        const items = [
            { tag: '节点-2-10' },
            { tag: '节点-10-1' },
            { tag: '节点-2-2' },
            { tag: '节点-1-99' }
        ];
        expect(sortNodesBySequence(items).map(item => item.tag)).toEqual([
            '节点-1-99',
            '节点-2-2',
            '节点-2-10',
            '节点-10-1'
        ]);
    });

    it('keeps raw Xray links sorted in the same order', () => {
        const lines = [
            'trojan://pass@1.1.1.1:443?sni=a.com#美国-55',
            'trojan://pass@2.2.2.2:443?sni=a.com#美国-04',
            'trojan://pass@3.3.3.3:443?sni=a.com#美国-16'
        ];
        expect(sortRawLinksBySequence(lines).map(line => line.split('#')[1])).toEqual([
            '美国-04',
            '美国-16',
            '美国-55'
        ]);
    });

    it('returns /parse nodes sorted and keeps selection indexes aligned with every builder', async () => {
        const app = createApp(runtime());
        const config = [
            TROJAN('1.1.1.1', '美国-55'),
            TROJAN('2.2.2.2', '美国-04'),
            TROJAN('3.3.3.3', '美国-50'),
            TROJAN('4.4.4.4', '美国-16')
        ].join('\n');

        const parseRes = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config, includeRaw: true })
        });
        expect(parseRes.status).toBe(200);
        const parsed = await parseRes.json();
        expect(parsed.proxies.map(node => node.tag)).toEqual(['美国-04', '美国-16', '美国-50', '美国-55']);
        expect(parsed.proxies[0].raw).toBe(TROJAN('2.2.2.2', '美国-04'));

        const encodedConfig = encodeURIComponent(config);
        const selected = encodeURIComponent(selection({ back: { selected: [0], total: 4 } }));

        const clashRes = await app.request(`http://x/clash?config=${encodedConfig}`);
        expect(clashRes.status).toBe(200);
        const clash = yaml.load(await clashRes.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['美国-04', '美国-16', '美国-50', '美国-55']);

        const clashSelectedRes = await app.request(`http://x/clash?config=${encodedConfig}&selected=${selected}`);
        expect(clashSelectedRes.status).toBe(200);
        const clashSelected = yaml.load(await clashSelectedRes.text());
        expect(clashSelected.proxies.map(proxy => proxy.name)).toEqual(['美国-04']);

        const singboxRes = await app.request(`http://x/singbox?config=${encodedConfig}`);
        expect(singboxRes.status).toBe(200);
        const singbox = await singboxRes.json();
        expect(singbox.outbounds.filter(outbound => outbound.server).map(outbound => outbound.tag)).toEqual([
            '美国-04',
            '美国-16',
            '美国-50',
            '美国-55'
        ]);

        const surgeRes = await app.request(`http://x/surge?config=${encodedConfig}`);
        expect(surgeRes.status).toBe(200);
        const surge = await surgeRes.text();
        const order = ['美国-04', '美国-16', '美国-50', '美国-55'].map(name => surge.indexOf(`${name} =`));
        expect(order.every(index => index >= 0)).toBe(true);
        expect([...order].sort((a, b) => a - b)).toEqual(order);

        const xrayRes = await app.request(`http://x/xray?config=${encodedConfig}`);
        expect(xrayRes.status).toBe(200);
        expect(decodeBase64(await xrayRes.text()).split('\n')).toEqual([
            TROJAN('2.2.2.2', '美国-04'),
            TROJAN('4.4.4.4', '美国-16'),
            TROJAN('3.3.3.3', '美国-50'),
            TROJAN('1.1.1.1', '美国-55')
        ]);
    });

    it('sorts extra and chain nodes within their own groups', async () => {
        const app = createApp(runtime());
        const config = TROJAN('1.1.1.1', '美国-55');
        const extra = TROJAN('2.2.2.2', '美国-04');
        const chain = [TROJAN('3.3.3.3', '前置-2'), TROJAN('4.4.4.4', '前置-1')].join('\n');

        const parseRes = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config, extra, chain })
        });
        expect(parseRes.status).toBe(200);
        const parsed = await parseRes.json();
        expect(parsed.proxies.map(node => `${node.role}:${node.tag}`)).toEqual([
            'front:前置-1',
            'front:前置-2',
            'back:美国-04',
            'back:美国-55'
        ]);
    });
});
