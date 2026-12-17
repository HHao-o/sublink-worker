import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app/createApp.jsx';
import { MemoryKVAdapter } from '../src/adapters/kv/memoryKv.js';
import { formLogicFn } from '../src/components/formLogic.js';

const runtime = () => ({ kv: new MemoryKVAdapter(), assetFetcher: null, logger: console, config: {} });

function createData({ lang = 'zh-CN', otherGroup = '其他' } = {}) {
    const fakeWindow = {
        APP_LANG: lang,
        APP_TRANSLATIONS: { otherGroup },
        PREDEFINED_RULE_SETS: { minimal: [] }
    };
    const fn = new Function('window', '(' + formLogicFn.toString() + ')(); return window;');
    return fn(fakeWindow).formData();
}

describe('node country filter', () => {
    it('reports detected countries and unmatched nodes from /parse', async () => {
        const app = createApp(runtime());
        const config = [
            'vless://11111111-1111-1111-1111-111111111111@1.1.1.1:443?type=tcp&security=tls#日本-东京',
            'socks5://user:pass@2.2.2.2:1080#HK-01',
            'trojan://pass@3.3.3.3:443?sni=a.com#内置-保底-03'
        ].join('\n');

        const res = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config })
        });
        expect(res.status).toBe(200);
        const json = await res.json();

        expect(json.proxies.map(node => node.country)).toEqual(['JP', 'HK', null]);
        expect(json.countries).toMatchObject({
            JP: { name: 'Japan', zhName: '日本', emoji: '🇯🇵' },
            HK: { name: 'Hong Kong', zhName: '香港', emoji: '🇭🇰' }
        });
        expect(Object.keys(json.countries)).toEqual(['JP', 'HK']);
    });

    it('recognizes HongKong without a space as Hong Kong', async () => {
        const app = createApp(runtime());
        const config = [
            'vless://11111111-1111-1111-1111-111111111111@1.1.1.1:443?type=tcp&security=tls#HongKong-Bauhainia',
            'vless://11111111-1111-1111-1111-111111111111@2.2.2.2:443?type=tcp&security=tls#HongKong-Hibiscus',
            'vless://11111111-1111-1111-1111-111111111111@3.3.3.3:443?type=tcp&security=tls#Japan-01'
        ].join('\n');

        const res = await app.request('http://x/parse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ config })
        });
        expect(res.status).toBe(200);
        const json = await res.json();
        expect(json.proxies.map(node => [node.tag, node.country])).toEqual([
            ['HongKong-Bauhainia', 'HK'],
            ['HongKong-Hibiscus', 'HK'],
            ['Japan-01', 'JP']
        ]);
        expect(json.countries.HK).toMatchObject({ zhName: '香港', emoji: '🇭🇰' });
    });

    it('groups countries with counts and puts unmatched nodes in Other last', () => {
        const data = createData();
        data.parsedNodes = [
            { tag: '日本 1', country: 'JP' },
            { tag: 'US 1', country: 'US' },
            { tag: '内置 1', country: null },
            { tag: '日本 2', country: 'JP' }
        ];
        data.nodeCountryMeta = {
            JP: { name: 'Japan', zhName: '日本', emoji: '🇯🇵' },
            US: { name: 'United States', zhName: '美国', emoji: '🇺🇸' }
        };
        data.buildNodeCountryGroups();

        expect(data.nodeCountryGroups).toEqual([
            { key: 'JP', label: '🇯🇵 日本', count: 2 },
            { key: 'US', label: '🇺🇸 美国', count: 1 },
            { key: '__other__', label: '其他', count: 1 }
        ]);
        expect(data.canFilterNodes()).toBe(true);
        expect(data.getNodeCountLabel()).toBe('4');
    });

    it('uses English country labels when the page language is English', () => {
        const data = createData({ lang: 'en-US', otherGroup: 'Other' });
        data.parsedNodes = [
            { tag: 'Japan 1', country: 'JP' },
            { tag: 'Unmatched', country: null }
        ];
        data.nodeCountryMeta = { JP: { name: 'Japan', zhName: '日本', emoji: '🇯🇵' } };
        data.buildNodeCountryGroups();

        expect(data.nodeCountryGroups).toEqual([
            { key: 'JP', label: '🇯🇵 Japan', count: 1 },
            { key: '__other__', label: 'Other', count: 1 }
        ]);
    });

    it('filters visible cards by country and scopes select-all to the visible group', () => {
        const data = createData();
        data.parsedNodes = [
            { tag: '日本 1', country: 'JP' },
            { tag: 'US 1', country: 'US' },
            { tag: '内置 1', country: null },
            { tag: '日本 2', country: 'JP' }
        ];
        data.nodeCountryMeta = {
            JP: { name: 'Japan', zhName: '日本', emoji: '🇯🇵' },
            US: { name: 'United States', zhName: '美国', emoji: '🇺🇸' }
        };
        data.buildNodeCountryGroups();

        data.toggleNodeFilterPanel();
        expect(data.nodeFilterOpen).toBe(true);
        data.toggleNodeFilterPanel();
        expect(data.nodeFilterOpen).toBe(false);

        data.setNodeCountryFilter('JP');
        expect(data.isNodeFilterActive()).toBe(true);
        expect(data.getVisibleNodeCount()).toBe(2);
        expect(data.getNodeCountLabel()).toBe('2 / 4');
        expect(data.getActiveNodeFilterLabel()).toBe('🇯🇵 日本');
        expect([0, 1, 2, 3].map(index => data.isNodeVisible(index))).toEqual([true, false, false, true]);

        data.toggleSelectAllNodes();
        expect(Array.from(data.selectedNodes).sort()).toEqual([0, 3]);
        expect(data.selectedNodeCount).toBe(2);
        expect(data.selectedGroupCounts.JP).toBe(2);
        expect(data.allNodesSelected()).toBe(true);
        expect(data.buildNodeSelectionParam()).toBe('b:CQ');

        data.toggleSelectAllNodes();
        expect(data.selectedNodeCount).toBe(0);
        expect(data.hasNodeSelection()).toBe(false);

        // Selecting a filtered group keeps selections from other groups.
        data.setNodeCountryFilter('__other__');
        data.toggleSelectAllNodes();
        data.setNodeCountryFilter('JP');
        data.toggleNodeSelection(0);
        expect(Array.from(data.selectedNodes).sort()).toEqual([0, 2]);
        expect(data.buildNodeSelectionParam()).toBe('b:BQ');

        data.clearNodeFilter();
        expect(data.isNodeFilterActive()).toBe(false);
        expect(data.getNodeCountLabel()).toBe('4');
        expect(data.allNodesSelected()).toBe(false);
        expect([0, 1, 2, 3].every(index => data.isNodeVisible(index))).toBe(true);
    });

    it('resets filter state when parsing resets node data', () => {
        const data = createData();
        data.parsedNodes = [{ country: 'JP' }];
        data.nodeCountryMeta = { JP: { name: 'Japan', zhName: '日本', emoji: '🇯🇵' } };
        data.nodeCountryFilter = 'JP';
        data.nodeFilterOpen = true;
        data.resetNodeSelection();
        data.resetNodeFilters();

        expect(data.nodeFilterOpen).toBe(false);
        expect(data.nodeCountryFilter).toBe('');
        expect(data.nodeCountryGroups).toEqual([]);
        expect(data.nodeCountryMeta).toEqual({});
        expect(data.selectedNodeCount).toBe(0);
    });
});
