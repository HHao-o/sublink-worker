import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { parseHysteria2 } from '../src/parsers/protocols/hysteria2Parser.js';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { parseServerInfo } from '../src/utils.js';

const HOPPING = 'hysteria2://0a02fdfb-2583-4c1e-a834-61908726460b@198.200.63.219:30000-30099/?sni=4dd9a4a5.huacu.io&obfs=salamander&obfs-password=quick-brown-fox#US-QUIC';

describe('hysteria2 port hopping', () => {
    it('keeps the port range from the authority', () => {
        const parsed = parseHysteria2(HOPPING);

        expect(parsed.server_port).toBe(30000);
        expect(parsed.ports).toBe('30000-30099');
    });

    it('emits both port and ports in Clash output', async () => {
        const config = yaml.load(await new ClashConfigBuilder(HOPPING, 'minimal', [], null, 'zh-CN').build());

        expect(config.proxies[0]).toMatchObject({
            name: 'US-QUIC',
            type: 'hysteria2',
            server: '198.200.63.219',
            port: 30000,
            ports: '30000-30099',
            obfs: 'salamander',
            'obfs-password': 'quick-brown-fox'
        });
    });

    it('prefers an explicit mport over the authority range', () => {
        const withMport = 'hysteria2://pass@example.com:443/?mport=20000-20100&sni=a.com#n';
        const parsed = parseHysteria2(withMport);

        expect(parsed.ports).toBe('20000-20100');
    });

    it('leaves a plain port untouched', () => {
        const parsed = parseHysteria2('hysteria2://pass@example.com:8443/?sni=a.com#n');

        expect(parsed.server_port).toBe(8443);
        expect(parsed.ports).toBeUndefined();
    });

    it('strips the trailing slash before reading the port', () => {
        expect(parseServerInfo('198.200.63.219:30000-30099/')).toMatchObject({
            host: '198.200.63.219',
            port: 30000,
            ports: '30000-30099'
        });
    });
});
