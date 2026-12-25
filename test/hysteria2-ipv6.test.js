import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { parseHysteria2 } from '../src/parsers/protocols/hysteria2Parser.js';
import { normalizeTlsServerName } from '../src/utils.js';
import { isBareSocks } from '../src/parsers/protocols/socksParser.js';

const IPV6_URI = 'hysteria2://5003a0fd-7b2a-4436-b798-40faef84993d@[2404:3881:10f:1000::6440:115c]:63103?sni=www.bing.com&insecure=1&allowInsecure=1#%E9%A6%99%E6%B8%AF-V6%E4%B8%93%E7%BA%BF';

describe('hysteria2 IPv6 authority', () => {
    it('is not mistaken for a bare SOCKS endpoint', () => {
        expect(isBareSocks(IPV6_URI)).toBe(false);
        expect(isBareSocks('node.example.com:8001:alice:pass{bare}')).toBe(true);
    });

    it('parses the IPv6 host and port', () => {
        const parsed = parseHysteria2(IPV6_URI);

        expect(parsed.server).toBe('2404:3881:10f:1000::6440:115c');
        expect(parsed.server_port).toBe(63103);
        expect(parsed.tag).toBe('香港-V6专线');
    });

    it('emits the IPv6 node in Clash output', async () => {
        const config = yaml.load(await new ClashConfigBuilder(IPV6_URI, 'minimal', [], null, 'zh-CN').build());

        expect(config.proxies).toHaveLength(1);
        expect(config.proxies[0]).toMatchObject({
            name: '香港-V6专线',
            type: 'hysteria2',
            server: '2404:3881:10f:1000::6440:115c',
            port: 63103,
            sni: 'www.bing.com',
            'skip-cert-verify': true
        });
    });
});

describe('rich-text SNI annotations', () => {
    it('strips the appended link from a repeated SNI', () => {
        expect(normalizeTlsServerName('www.bing.com (http://www.bing.com/)')).toBe('www.bing.com');
        expect(normalizeTlsServerName('tls.example.com (https://tls.example.com/)')).toBe('tls.example.com');
        expect(normalizeTlsServerName('tls.example.com (https://other.example.com/)')).toBe('tls.example.com (https://other.example.com/)');
    });

    it('cleans the SNI on hysteria2 nodes', async () => {
        const dirty = IPV6_URI.replace('sni=www.bing.com', `sni=${encodeURIComponent('www.bing.com (http://www.bing.com/)')}`);
        const config = yaml.load(await new ClashConfigBuilder(dirty, 'minimal', [], null, 'zh-CN').build());

        expect(config.proxies[0].sni).toBe('www.bing.com');
    });
});
