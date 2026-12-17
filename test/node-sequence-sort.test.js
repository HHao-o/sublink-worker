import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { decodeBase64, getNodeNameGroup, getNodeSequenceTokens, sortNodesBySequence, sortRawLinksBySequence } from '../src/utils.js';

const runtime = () => ({ kv: new MemoryKVAdapter(), assetFetcher: null, logger: console, config: {} });

const TROJAN = (server, tag, password = 'pass') => `trojan://${password}@${server}:443?sni=a.com#${encodeURIComponent(tag)}`;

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

describe('node sequence sorting', () => {
    it('sorts numbered nodes naturally within their naming group', () => {
        const items = [
            { tag: '美国-55' },
            { tag: '日本-东京' },
            { tag: '美国-04' },
            { tag: '美国-50' },
            { tag: '美国-16' }
        ];
        expect(sortNodesBySequence(items).map(item => item.tag)).toEqual([
            '美国-04',
            '美国-16',
            '美国-50',
            '美国-55',
            '日本-东京'
        ]);
    });

    it('keeps the same naming format together instead of interleaving by number', () => {
        const items = [
            { tag: '美国-01' },
            { tag: 'us 美国1' },
            { tag: '美国-02' },
            { tag: 'us 美国1v6' },
            { tag: '美国-03' }
        ];
        expect(getNodeNameGroup('美国-01')).toBe('美国');
        expect(getNodeNameGroup('us 美国1v6')).toBe('us 美国');
        expect(getNodeSequenceTokens('V2Ray')).toEqual([]);
        expect(getNodeNameGroup('V2Ray节点-01')).toBe('V2Ray节点');
        expect(sortNodesBySequence(items).map(item => item.tag)).toEqual([
            '美国-01',
            '美国-02',
            '美国-03',
            'us 美国1',
            'us 美国1v6'
        ]);
    });

    it('compares multiple numbers inside one naming group', () => {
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

    it('groups raw Xray links by their fragment naming format', () => {
        const lines = [
            'trojan://pass@1.1.1.1:443?sni=a.com#美国-03',
            'trojan://pass@2.2.2.2:443?sni=a.com#us 美国1',
            'trojan://pass@3.3.3.3:443?sni=a.com#美国-01'
        ];
        expect(sortRawLinksBySequence(lines).map(line => line.split('#')[1])).toEqual([
            '美国-01',
            '美国-03',
            'us 美国1'
        ]);
    });

    it('groups formats in /parse and every output while keeping same-name nodes with different credentials', async () => {
        const app = createApp(runtime());
        const link01a = TROJAN('1.1.1.1', '美国-01', 'pass-a');
        const link01b = TROJAN('1.1.1.1', '美国-01', 'pass-b');
        const link02 = TROJAN('2.2.2.2', '美国-02');
        const link04 = TROJAN('5.5.5.5', '美国-04');
        const us1 = TROJAN('3.3.3.3', 'us 美国1');
        const us1v6 = TROJAN('4.4.4.4', 'us 美国1v6');
        const config = [link01a, us1, link04, link02, link01b, us1v6].join('\n');

        const parseRes = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config, includeRaw: true })
        });
        expect(parseRes.status).toBe(200);
        const parsed = await parseRes.json();
        expect(parsed.proxies.map(node => node.tag)).toEqual([
            '美国-01',
            '美国-01',
            '美国-02',
            '美国-04',
            'us 美国1',
            'us 美国1v6'
        ]);
        expect(parsed.proxies[0].raw).toBe(link01a);
        expect(parsed.proxies[1].raw).toBe(link01b);

        const encodedConfig = encodeURIComponent(config);
        const clashRes = await app.request(`http://x/clash?config=${encodedConfig}`);
        expect(clashRes.status).toBe(200);
        const clash = yaml.load(await clashRes.text());
        expect(clash.proxies.map(proxy => proxy.server)).toEqual([
            '1.1.1.1',
            '1.1.1.1',
            '2.2.2.2',
            '5.5.5.5',
            '3.3.3.3',
            '4.4.4.4'
        ]);

        const singboxRes = await app.request(`http://x/singbox?config=${encodedConfig}`);
        expect(singboxRes.status).toBe(200);
        const singbox = await singboxRes.json();
        expect(singbox.outbounds.filter(outbound => outbound.server).map(outbound => outbound.server)).toEqual([
            '1.1.1.1',
            '1.1.1.1',
            '2.2.2.2',
            '5.5.5.5',
            '3.3.3.3',
            '4.4.4.4'
        ]);

        const surgeRes = await app.request(`http://x/surge?config=${encodedConfig}`);
        expect(surgeRes.status).toBe(200);
        const surge = await surgeRes.text();
        const surgeNames = [...surge.matchAll(/^(.+?)\s*=\s*trojan,/gm)].map(match => match[1].trim());
        expect(surgeNames).toEqual([
            '美国-01',
            '美国-01 2',
            '美国-02',
            '美国-04',
            'us 美国1',
            'us 美国1v6'
        ]);

        const xrayRes = await app.request(`http://x/xray?config=${encodedConfig}`);
        expect(xrayRes.status).toBe(200);
        expect(decodeBase64(await xrayRes.text()).split('\n')).toEqual([
            link01a,
            link01b,
            link02,
            link04,
            us1,
            us1v6
        ]);
    });

    it('keeps selection indexes aligned with the grouped order', async () => {
        const app = createApp(runtime());
        const config = [
            TROJAN('1.1.1.1', '美国-01'),
            TROJAN('2.2.2.2', 'us 美国1'),
            TROJAN('3.3.3.3', '美国-02')
        ].join('\n');
        const selected = encodeURIComponent(`b:${encodeIndices([0], 3)}`);
        const encodedConfig = encodeURIComponent(config);

        const clashRes = await app.request(`http://x/clash?config=${encodedConfig}&selected=${selected}`);
        expect(clashRes.status).toBe(200);
        const clash = yaml.load(await clashRes.text());
        expect(clash.proxies.map(proxy => proxy.name)).toEqual(['美国-01']);

        const singboxRes = await app.request(`http://x/singbox?config=${encodedConfig}&selected=${selected}`);
        expect(singboxRes.status).toBe(200);
        const singbox = await singboxRes.json();
        expect(singbox.outbounds.filter(outbound => outbound.server).map(outbound => outbound.tag)).toEqual(['美国-01']);

        const xrayRes = await app.request(`http://x/xray?config=${encodedConfig}&selected=${selected}`);
        expect(xrayRes.status).toBe(200);
        expect(decodeBase64(await xrayRes.text())).toBe(TROJAN('1.1.1.1', '美国-01'));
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
