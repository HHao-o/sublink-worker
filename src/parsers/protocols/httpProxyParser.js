import { normalizeTlsServerName, parseBool } from '../../utils.js';

const HTTP_PROXY_SCHEMES = new Set(['http-proxy', 'https-proxy']);

function decodeComponent(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function firstParam(params, keys) {
    for (const key of keys) {
        if (params.has(key)) return params.get(key);
    }
    return undefined;
}

function parseFlag(value) {
    const flag = value?.trim().toLowerCase();
    if (flag === 'yes' || flag === 'on') return true;
    if (flag === 'no' || flag === 'off') return false;
    return parseBool(flag);
}

/**
 * Parse an HTTP proxy share link without colliding with subscription URLs.
 *
 * Plain http:// and https:// inputs are subscription addresses in this
 * converter, so proxy nodes use explicit schemes:
 *   http-proxy://[username[:password]@]host[:port][?tls=true]#name
 *   https-proxy://[username[:password]@]host[:port]#name
 */
export function parseHttpProxy(input) {
    const text = typeof input === 'string' ? input.trim() : '';
    const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(text)?.[1]?.toLowerCase();
    if (!HTTP_PROXY_SCHEMES.has(scheme)) {
        throw new Error('Unsupported HTTP proxy scheme');
    }

    const url = new URL(text);
    if (url.pathname && url.pathname !== '/') {
        throw new Error('HTTP proxy link must not contain a path');
    }
    if (!url.hostname) {
        throw new Error('Invalid HTTP proxy server address');
    }

    const tlsParam = parseFlag(url.searchParams.get('tls'));
    const tlsEnabled = tlsParam ?? scheme === 'https-proxy';
    const serverPort = url.port ? Number(url.port) : tlsEnabled ? 443 : 80;
    if (!Number.isInteger(serverPort) || serverPort < 1 || serverPort > 65535) {
        throw new Error('Invalid HTTP proxy port');
    }

    const username = url.searchParams.get('username') ?? (url.username ? decodeComponent(url.username) : undefined);
    const password = url.searchParams.get('password') ?? (url.password ? decodeComponent(url.password) : undefined);
    const name = url.hash
        ? decodeComponent(url.hash.slice(1))
        : firstParam(url.searchParams, ['remark', 'remarks']);
    const serverName = firstParam(url.searchParams, ['sni', 'peer', 'tls-name', 'tls_name', 'servername']);
    const insecure = parseFlag(firstParam(url.searchParams, [
        'skip-cert-verify', 'skip_cert_verify', 'allowInsecure', 'allow_insecure', 'allow-insecure', 'insecure'
    ]));
    const displayHost = url.hostname.includes(':') ? `[${url.hostname}]` : url.hostname;

    return {
        tag: name || `${tlsEnabled ? 'HTTPS' : 'HTTP'} ${displayHost}:${serverPort}`,
        type: 'http',
        server: url.hostname,
        server_port: serverPort,
        ...(username ? { username } : {}),
        ...(password ? { password } : {}),
        udp: false,
        tls: {
            enabled: tlsEnabled,
            ...(tlsEnabled && serverName?.trim()
                ? { server_name: normalizeTlsServerName(serverName.trim()) }
                : {}),
            ...(tlsEnabled && insecure !== undefined ? { insecure } : {})
        }
    };
}
