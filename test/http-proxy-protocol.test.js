import { describe, expect, it } from 'vitest';
import yaml from 'js-yaml';
import { ClashConfigBuilder } from '../src/builders/ClashConfigBuilder.js';
import { SingboxConfigBuilder } from '../src/builders/SingboxConfigBuilder.js';
import { SurgeConfigBuilder } from '../src/builders/SurgeConfigBuilder.js';
import { ProxyParser } from '../src/parsers/ProxyParser.js';
import { parseHttpProxy } from '../src/parsers/protocols/httpProxyParser.js';
import { convertSurgeProxyToObject } from '../src/parsers/convertSurgeProxyToObject.js';

const HTTPS_LINK = 'https-proxy://token.gateway.example.com:7125#URnetwork-US-Example';

describe('HTTP/HTTPS proxy share links', () => {
    it('parses an HTTPS proxy without treating it as a subscription URL', async () => {
        expect(parseHttpProxy(HTTPS_LINK)).toEqual({
            tag: 'URnetwork-US-Example',
            type: 'http',
            server: 'token.gateway.example.com',
            server_port: 7125,
            udp: false,
            tls: { enabled: true }
        });
        expect((await ProxyParser.parse(HTTPS_LINK))?.type).toBe('http');
    });

    it('parses credentials, SNI and certificate options', () => {
        expect(parseHttpProxy(
            'https-proxy://alice%40example:p%40ss@192.0.2.1:8443?sni=gateway.example.com&insecure=1#secure'
        )).toMatchObject({
            tag: 'secure',
            server: '192.0.2.1',
            server_port: 8443,
            username: 'alice@example',
            password: 'p@ss',
            tls: { enabled: true, server_name: 'gateway.example.com', insecure: true }
        });
    });

    it('uses scheme defaults and lets tls override them', () => {
        expect(parseHttpProxy('http-proxy://proxy.example.com#plain')).toMatchObject({
            server_port: 80,
            tls: { enabled: false }
        });
        expect(parseHttpProxy('http-proxy://proxy.example.com?tls=true#tls')).toMatchObject({
            server_port: 443,
            tls: { enabled: true }
        });
        expect(() => parseHttpProxy('https://proxy.example.com:443#subscription')).toThrow();
    });

    it('emits a Clash HTTP proxy with TLS', async () => {
        const config = yaml.load(
            await new ClashConfigBuilder(HTTPS_LINK, 'minimal', [], null, 'zh-CN').build()
        );
        expect(config.proxies).toEqual([{
            name: 'URnetwork-US-Example',
            type: 'http',
            server: 'token.gateway.example.com',
            port: 7125,
            tls: true,
            udp: false
        }]);
    });

    it('emits a native sing-box HTTP outbound', async () => {
        const config = await new SingboxConfigBuilder(
            HTTPS_LINK, 'minimal', [], null, 'zh-CN'
        ).build();
        expect(config.outbounds.find(item => item.type === 'http')).toEqual({
            tag: 'URnetwork-US-Example',
            type: 'http',
            server: 'token.gateway.example.com',
            server_port: 7125,
            tls: { enabled: true }
        });
    });

    it('emits and re-imports a Surge HTTPS proxy', async () => {
        const config = await new SurgeConfigBuilder(
            HTTPS_LINK, 'minimal', [], null, 'zh-CN', null, false
        ).build();
        expect(config).toContain(
            'URnetwork-US-Example = https, token.gateway.example.com, 7125'
        );
        expect(convertSurgeProxyToObject(
            'Example = https, gateway.example.com, 7125, username=alice, password=secret'
        )).toMatchObject({
            tag: 'Example',
            type: 'http',
            server: 'gateway.example.com',
            server_port: 7125,
            username: 'alice',
            password: 'secret',
            tls: { enabled: true, server_name: 'gateway.example.com', insecure: false }
        });
    });

    it('imports Clash YAML type http nodes', async () => {
        const input = `proxies:
  - name: URnetwork-US-Example
    type: http
    server: token.gateway.example.com
    port: 7125
    tls: true
    udp: false`;
        const config = yaml.load(
            await new ClashConfigBuilder(input, 'minimal', [], null, 'zh-CN').build()
        );
        expect(config.proxies[0]).toMatchObject({
            name: 'URnetwork-US-Example',
            type: 'http',
            server: 'token.gateway.example.com',
            port: 7125,
            tls: true,
            udp: false
        });
    });
});
