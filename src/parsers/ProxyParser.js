import { parseShadowsocks } from './protocols/shadowsocksParser.js';
import { parseVmess } from './protocols/vmessParser.js';
import { parseVless } from './protocols/vlessParser.js';
import { parseHysteria2 } from './protocols/hysteria2Parser.js';
import { parseTrojan } from './protocols/trojanParser.js';
import { parseTuic } from './protocols/tuicParser.js';
import { parseAnytls } from './protocols/anytlsParser.js';
import { isBareSocks, parseSocks } from './protocols/socksParser.js';
import { parseHttpProxy } from './protocols/httpProxyParser.js';
import { fetchSubscription } from './subscription/httpSubscriptionFetcher.js';
import { sanitizeProxyNode } from '../utils.js';

const SUBSCRIPTION_RESULT_TYPES = new Set(['yamlConfig', 'singboxConfig', 'surgeConfig']);

const protocolParsers = {
    ss: parseShadowsocks,
    vmess: parseVmess,
    vless: parseVless,
    hysteria: parseHysteria2,
    hysteria2: parseHysteria2,
    hy2: parseHysteria2,
    http: fetchSubscription,
    https: fetchSubscription,
    'http-proxy': parseHttpProxy,
    'https-proxy': parseHttpProxy,
    trojan: parseTrojan,
    tuic: parseTuic,
    anytls: parseAnytls,
    socks: parseSocks,
    socks5: parseSocks,
    socks4: parseSocks,
    'socks5+tls': parseSocks
};

export class ProxyParser {
    static async parse(url, userAgent) {
        if (!url || typeof url !== 'string') {
            return undefined;
        }
        const trimmed = url.trim();
        const type = isBareSocks(trimmed) ? 'socks' : trimmed.split('://')[0].toLowerCase();
        const parser = protocolParsers[type];
        if (!parser) {
            return undefined;
        }
        try {
            const parsed = await parser(trimmed, userAgent);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !SUBSCRIPTION_RESULT_TYPES.has(parsed.type)) {
                const sanitized = sanitizeProxyNode(parsed);
                if (!sanitized) {
                    console.warn(`Skipping ${type} link with an invalid server or port`);
                    return undefined;
                }
                return sanitized;
            }
            return parsed;
        } catch (error) {
            // One malformed link must not fail the whole request or, inside a
            // subscription, drop every link after it. The link is not logged
            // because it carries credentials.
            console.warn(`Skipping malformed ${type} link:`, error?.message || error);
            return undefined;
        }
    }
}
