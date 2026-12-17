const DEFAULT_TIMEOUT_MS = 12000;
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_REDIRECTS = 4;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

function parseIpv4(host) {
    const parts = host.split('.');
    if (parts.length !== 4 || !parts.every(part => /^\d{1,3}$/.test(part))) return null;
    const nums = parts.map(Number);
    return nums.some(num => num > 255) ? null : nums;
}

function isPrivateIpv4([a, b]) {
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0) return true; // 192.0.0.0/24
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a === 198 && b === 51) return true; // 198.51.100.0/24
    if (a === 203 && b === 0) return true; // 203.0.113.0/24
    if (a >= 224) return true; // multicast and reserved ranges
    return false;
}

function ipv4FromHexGroups(high, low) {
    const hi = parseInt(high, 16);
    const lo = parseInt(low, 16);
    if (!Number.isFinite(hi) || !Number.isFinite(lo)) return null;
    return [(hi >> 8) & 255, hi & 255, (lo >> 8) & 255, lo & 255];
}

function isPrivateIpv6(host) {
    let value = host;
    if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1);
    const zoneIndex = value.indexOf('%');
    if (zoneIndex !== -1) value = value.slice(0, zoneIndex);
    value = value.toLowerCase();
    if (!value.includes(':')) return false;
    if (value === '::' || value === '::1') return true;
    const mappedDotted = value.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedDotted) {
        const v4 = parseIpv4(mappedDotted[1]);
        return v4 ? isPrivateIpv4(v4) : true;
    }
    const compatDotted = value.match(/^::(\d+\.\d+\.\d+\.\d+)$/);
    if (compatDotted) {
        const v4 = parseIpv4(compatDotted[1]);
        return v4 ? isPrivateIpv4(v4) : true;
    }
    const mappedHex = value.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
        const v4 = ipv4FromHexGroups(mappedHex[1], mappedHex[2]);
        return v4 ? isPrivateIpv4(v4) : true;
    }
    if (/^f[cd][0-9a-f]{2}:/.test(value)) return true; // fc00::/7
    if (/^fe[89ab][0-9a-f]?:/.test(value)) return true; // fe80::/10
    if (value.startsWith('ff')) return true; // multicast
    return false;
}

export function isBlockedHost(hostname) {
    if (typeof hostname !== 'string' || hostname === '') return true;
    let host = hostname.toLowerCase();
    if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
    host = host.replace(/\.$/, '');
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === 'metadata.google.internal') {
        return true;
    }
    const ipv4 = parseIpv4(host);
    if (ipv4) return isPrivateIpv4(ipv4);
    if (host.includes(':')) return isPrivateIpv6(host);
    return false;
}

export function assertFetchableUrl(rawUrl) {
    let parsed;
    try {
        parsed = new URL(rawUrl);
    } catch {
        throw new Error('Invalid URL');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Unsupported URL protocol');
    }
    if (isBlockedHost(parsed.hostname)) {
        throw new Error('Blocked non-public URL host');
    }
    return parsed;
}

async function cancelBody(response) {
    try {
        await response?.body?.cancel?.();
    } catch {
        // Ignore cancellation errors; the response is discarded anyway.
    }
}

async function readTextWithLimit(response, maxBytes) {
    const body = response.body;
    if (!body || typeof body.getReader !== 'function') {
        const text = await response.text();
        const size = new TextEncoder().encode(text).byteLength;
        if (size > maxBytes) throw new Error(`Response too large (>${maxBytes} bytes)`);
        return text;
    }

    const reader = body.getReader();
    const decoder = new TextDecoder();
    let totalBytes = 0;
    let text = '';
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
            totalBytes += chunk.byteLength;
            if (totalBytes > maxBytes) {
                try {
                    await reader.cancel();
                } catch {
                    // Ignore cancel failures while rejecting an oversized body.
                }
                throw new Error(`Response too large (>${maxBytes} bytes)`);
            }
            text += decoder.decode(chunk, { stream: true });
        }
    } finally {
        try {
            reader.releaseLock?.();
        } catch {
            // The stream may already be closed or cancelled.
        }
    }
    text += decoder.decode();
    return text;
}

/**
 * Fetch a user-provided HTTP(S) resource with SSRF host filtering, total
 * timeout, redirect re-validation and a bounded response size. Redirects are
 * followed manually so each hop is checked; credentials in URLs are not logged.
 */
export async function safeFetchText(rawUrl, {
    headers,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    maxRedirects = DEFAULT_MAX_REDIRECTS
} = {}) {
    const fetchImpl = globalThis.fetch;
    if (typeof fetchImpl !== 'function') throw new Error('fetch is unavailable');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        let currentUrl = rawUrl;
        assertFetchableUrl(currentUrl);
        let response;
        let redirects = 0;
        while (true) {
            response = await fetchImpl(currentUrl, {
                method: 'GET',
                headers,
                redirect: 'manual',
                signal: controller.signal
            });
            if (!REDIRECT_STATUSES.has(response?.status)) break;
            const location = response.headers?.get?.('location');
            if (!location) break;
            await cancelBody(response);
            if (redirects >= maxRedirects) throw new Error('Too many redirects');
            redirects += 1;
            currentUrl = new URL(location, currentUrl).href;
            assertFetchableUrl(currentUrl);
        }
        if (!response || !response.ok) {
            await cancelBody(response);
            throw new Error(`HTTP error! status: ${response?.status ?? 'unknown'}`);
        }
        const text = await readTextWithLimit(response, maxBytes);
        return { text, response };
    } catch (error) {
        if (controller.signal.aborted) throw new Error('Request timed out');
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}
