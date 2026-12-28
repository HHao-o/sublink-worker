const PATH_LENGTH = 12;
const PATH_CHARACTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isUnsafeKey(key) {
	return typeof key === 'string' && UNSAFE_OBJECT_KEYS.has(key);
}
const FNV_32_OFFSET_BASIS = 0x811c9dc5;
const FNV_32_PRIME = 0x01000193;

// 自定义的字符串前缀检查函数
export function checkStartsWith(str, prefix) {
	if (str === undefined || str === null || prefix === undefined || prefix === null) {
		return false;
	}
	str = String(str);
	prefix = String(prefix);
	return str.slice(0, prefix.length) === prefix;
}


// Base64 编码函数
export function encodeBase64(input) {
	const utf8Array = new TextEncoder().encode(input);
	if (typeof btoa === 'function') {
		const chunkSize = 0x2000;
		let binaryString = '';
		for (let i = 0; i < utf8Array.length; i += chunkSize) {
			binaryString += String.fromCharCode.apply(null, utf8Array.subarray(i, i + chunkSize));
		}
		return btoa(binaryString);
	}
	let binaryString = '';
	for (const byte of utf8Array) {
		binaryString += String.fromCharCode(byte);
	}
	return base64FromBinary(binaryString);
}

// Base64 解码函数
export function decodeBase64(input) {
	if (
		typeof input === 'string' &&
		input.length > 0 &&
		input.length % 4 !== 1 &&
		typeof atob === 'function' &&
		/^[A-Za-z0-9+/]*={0,2}$/.test(input)
	) {
		try {
			const decoded = atob(input);
			const bytes = new Uint8Array(decoded.length);
			for (let i = 0; i < decoded.length; i++) {
				bytes[i] = decoded.charCodeAt(i);
			}
			return new TextDecoder().decode(bytes);
		} catch {
			// Fall through to the lenient decoder below for malformed input.
		}
	}
	const binaryString = base64ToBinary(input);
	const bytes = new Uint8Array(binaryString.length);
	for (let i = 0; i < binaryString.length; i++) {
		bytes[i] = binaryString.charCodeAt(i);
	}
	const decoder = new TextDecoder();
	return decoder.decode(bytes);
}

// 将二进制字符串转换为 Base64（编码）
export function base64FromBinary(binaryString) {
	const base64Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
	let base64String = '';
	let padding = '';

	const remainder = binaryString.length % 3;
	if (remainder > 0) {
		padding = '='.repeat(3 - remainder);
		binaryString += '\0'.repeat(3 - remainder);
	}

	for (let i = 0; i < binaryString.length; i += 3) {
		const bytes = [
			binaryString.charCodeAt(i),
			binaryString.charCodeAt(i + 1),
			binaryString.charCodeAt(i + 2)
		];
		const base64Index1 = bytes[0] >> 2;
		const base64Index2 = ((bytes[0] & 3) << 4) | (bytes[1] >> 4);
		const base64Index3 = ((bytes[1] & 15) << 2) | (bytes[2] >> 6);
		const base64Index4 = bytes[2] & 63;

		base64String += base64Chars[base64Index1] +
			base64Chars[base64Index2] +
			base64Chars[base64Index3] +
			base64Chars[base64Index4];
	}

	return base64String.slice(0, base64String.length - padding.length) + padding;
}

// 将 Base64 转换为二进制字符串（解码）
export function base64ToBinary(base64String) {
	const base64Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
	let binaryString = '';
	base64String = base64String.replace(/=+$/, ''); // 去掉末尾的 '='

	for (let i = 0; i < base64String.length; i += 4) {
		const bytes = [
			base64Chars.indexOf(base64String[i]),
			base64Chars.indexOf(base64String[i + 1]),
			base64Chars.indexOf(base64String[i + 2]),
			base64Chars.indexOf(base64String[i + 3])
		];
		const byte1 = (bytes[0] << 2) | (bytes[1] >> 4);
		const byte2 = ((bytes[1] & 15) << 4) | (bytes[2] >> 2);
		const byte3 = ((bytes[2] & 3) << 6) | bytes[3];

		if (bytes[1] !== -1) binaryString += String.fromCharCode(byte1);
		if (bytes[2] !== -1) binaryString += String.fromCharCode(byte2);
		if (bytes[3] !== -1) binaryString += String.fromCharCode(byte3);
	}

	return binaryString;
}

// Pasted lists sometimes join links with a space or a comma. Without this,
// `parseUrlParams` splits on the first '://' and silently drops every following
// link into the first node's fragment. A scheme only starts a new link when it
// is preceded by a separator, so `?url=https://...` and an SNI annotation like
// `tls.example.com (http://...)` stay inside the link they belong to.
const LINK_SCHEMES_BY_LENGTH = [
	'https-proxy',
	'http-proxy',
	'socks5+tls',
	'hysteria2',
	'hysteria',
	'vmess',
	'vless',
	'trojan',
	'anytls',
	'socks5',
	'socks4',
	'https',
	'http',
	'socks',
	'tuic',
	'hy2',
	'ss'
];
const LINK_SEPARATORS = new Set([' ', '\t', ',', ';', '\r', '\n']);

export function splitConcatenatedLinks(input) {
	if (typeof input !== 'string' || input.trim() === '') {
		return [input];
	}

	const lower = input.toLowerCase();
	const cuts = [];
	for (let idx = lower.indexOf('://'); idx !== -1; idx = lower.indexOf('://', idx + 3)) {
		for (const scheme of LINK_SCHEMES_BY_LENGTH) {
			const start = idx - scheme.length;
			if (start <= 0 || lower.slice(start, idx) !== scheme) {
				continue;
			}
			if (!LINK_SEPARATORS.has(input[start - 1])) {
				break;
			}
			cuts.push(start);
			break;
		}
	}

	if (cuts.length === 0) {
		return [input];
	}

	const parts = [];
	let cursor = 0;
	for (const cut of cuts) {
		parts.push(input.slice(cursor, cut));
		cursor = cut;
	}
	parts.push(input.slice(cursor));

	const cleaned = parts
		// A comma or semicolon used as the separator stays glued to the link
		// before it and would leak into that node's name.
		.map(part => part.replace(/[,;]+$/, '').trim())
		.filter(part => part !== '');

	return cleaned.length > 1 ? cleaned : [input];
}

export function tryDecodeSubscriptionLines(input, { decodeUriComponent = false } = {}) {
	if (typeof input !== 'string') {
		return input;
	}

	const trimmed = input.trim();
	if (trimmed === '') {
		return trimmed;
	}

	const splitIfMultiple = (value) => {
		if (typeof value !== 'string') {
			return value;
		}

		const normalized = value.replace(/\r\n/g, '\n');
		const segments = normalized
			.split('\n')
			.map(segment => segment.trim())
			.filter(segment => segment !== '');

		if (segments.length > 1 && segments.some(segment => segment.includes('://'))) {
			return segments;
		}

		return normalized.trim();
	};

	const directResult = splitIfMultiple(trimmed);
	if (Array.isArray(directResult)) {
		return directResult;
	}
	if (typeof directResult === 'string' && directResult.includes('://')) {
		return directResult;
	}

	try {
		let decoded = decodeBase64(trimmed);
		if (decodeUriComponent && decoded.includes('%')) {
			const hasProtocolScheme = decoded.includes('://');
			if (!hasProtocolScheme) {
				try {
					decoded = decodeURIComponent(decoded);
				} catch (_) {
					// ignore URI decode errors and fall back to the decoded string
				}
			}
		}

		const decodedResult = splitIfMultiple(decoded);
		if (Array.isArray(decodedResult)) {
			return decodedResult;
		}
		if (typeof decodedResult === 'string' && decodedResult.includes('://')) {
			return decodedResult;
		}
	} catch (_) {
		// ignore decoding errors and return the original trimmed input
	}

	return trimmed;
}

export function groupProxiesByCountry(proxies, { getName } = {}) {
	const extractor = typeof getName === 'function'
		? getName
		: (proxy) => {
			if (proxy == null) return undefined;
			if (typeof proxy === 'string') {
				return proxy;
			}
			if (typeof proxy === 'object') {
				return proxy.name ?? proxy.tag ?? proxy.id ?? proxy.ps;
			}
			return undefined;
		};

	const normalizeName = (value) => {
		if (typeof value !== 'string') {
			return undefined;
		}
		const trimmed = value.trim();
		if (!trimmed) {
			return undefined;
		}
		const eqIndex = trimmed.indexOf('=');
		if (eqIndex > -1) {
			const beforeEq = trimmed.slice(0, eqIndex).trim();
			if (beforeEq) {
				return beforeEq;
			}
		}
		return trimmed;
	};

	const grouped = {};
	if (!Array.isArray(proxies) || proxies.length === 0) {
		return grouped;
	}

	proxies.forEach(proxy => {
		const rawName = extractor(proxy);
		const proxyName = normalizeName(rawName);
		if (!proxyName) {
			return;
		}
		const countryInfo = parseCountryFromNodeName(proxyName);
		if (!countryInfo) {
			return;
		}
		const { name } = countryInfo;
		if (!grouped[name]) {
			grouped[name] = { ...countryInfo, proxies: [] };
		}
		grouped[name].proxies.push(proxyName);
	});

	return grouped;
}

export function createStableProviderName(url) {
	if (typeof url !== 'string' || url.trim() === '') {
		throw new Error('Provider URL must be a non-empty string');
	}

	const normalizedUrl = url.trim();
	let hash = FNV_32_OFFSET_BASIS;
	for (let i = 0; i < normalizedUrl.length; i++) {
		hash ^= normalizedUrl.charCodeAt(i);
		hash = Math.imul(hash, FNV_32_PRIME);
	}

	return `_auto_provider_${(hash >>> 0).toString(36)}`;
}

export function deepCopy(obj) {
	if (obj === null || typeof obj !== 'object') {
		return obj;
	}
	if (Array.isArray(obj)) {
		return obj.map(item => deepCopy(item));
	}
	const newObj = {};
	for (const key of Object.keys(obj)) {
		if (isUnsafeKey(key)) continue;
		newObj[key] = deepCopy(obj[key]);
	}
	return newObj;
}

// IDs are bearer capabilities for stored configs and overrides, so they must
// come from a CSPRNG rather than Math.random and avoid modulo bias.
export function generateWebPath(length = PATH_LENGTH) {
	const cryptoApi = globalThis.crypto;
	if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
		throw new Error('Secure random source is unavailable');
	}
	const targetLength = Number.isInteger(length) && length > 0 ? length : PATH_LENGTH;
	const limit = 256 - (256 % PATH_CHARACTERS.length);
	let result = '';
	while (result.length < targetLength) {
		const bytes = new Uint8Array(Math.max(targetLength * 2, 16));
		cryptoApi.getRandomValues(bytes);
		for (let i = 0; i < bytes.length && result.length < targetLength; i++) {
			if (bytes[i] >= limit) continue;
			result += PATH_CHARACTERS[bytes[i] % PATH_CHARACTERS.length];
		}
	}
	return result;
}

export function parseServerInfo(serverInfo) {
	if (!serverInfo || typeof serverInfo !== 'string') {
		return { host: null, port: null };
	}
	// Hysteria2 allows a port-hopping range in the authority ("host:30000-30099")
	// and links often carry a trailing slash before the query.
	const cleaned = serverInfo.trim().replace(/\/+$/, '');
	if (!cleaned) {
		return { host: null, port: null };
	}
	let host, port;
	if (cleaned.startsWith('[')) {
		const closeBracketIndex = cleaned.indexOf(']');
		if (closeBracketIndex === -1) {
			return { host: null, port: null };
		}
		host = cleaned.slice(1, closeBracketIndex);
		const remainder = cleaned.slice(closeBracketIndex + 1);
		if (!remainder.startsWith(':')) {
			return { host: host || null, port: null };
		}
		port = remainder.slice(1);
	} else {
		const lastColonIndex = cleaned.lastIndexOf(':');
		if (lastColonIndex === -1) {
			return { host: cleaned, port: null };
		}
		host = cleaned.slice(0, lastColonIndex);
		port = cleaned.slice(lastColonIndex + 1);
	}
	if (!host) {
		return { host: null, port: null };
	}
	const portRange = /^\d+-\d+$/.test(port) ? port : undefined;
	const portValue = portRange
		? parseInt(port.slice(0, port.indexOf('-')), 10)
		: (/^\d+$/.test(port) ? parseInt(port, 10) : NaN);
	if (!Number.isInteger(portValue) || portValue < 1 || portValue > 65535) {
		return { host, port: null, ...(portRange ? { ports: portRange } : {}) };
	}
	return { host, port: portValue, ...(portRange ? { ports: portRange } : {}) };
}

// Drop nodes that a client would reject, and strip control chars from names
// so a single bad entry (or newline in a tag) cannot break the whole profile.
export function sanitizeProxyNode(proxy) {
	if (!proxy || typeof proxy !== 'object' || Array.isArray(proxy)) {
		return null;
	}
	if (typeof proxy.type !== 'string' || proxy.type.trim() === '') {
		return null;
	}
	const server = typeof proxy.server === 'string' ? proxy.server.trim() : '';
	if (!server || /[\s\x00-\x1F\x7F/?#@\\]/.test(server)) {
		return null;
	}
	const rawPort = proxy.server_port;
	const port = typeof rawPort === 'number'
		? rawPort
		: (typeof rawPort === 'string' && /^\d+$/.test(rawPort.trim()) ? Number(rawPort.trim()) : NaN);
	if (!Number.isInteger(port) || port < 1 || port > 65535) {
		return null;
	}
	const rawTag = typeof proxy.tag === 'string' ? proxy.tag : '';
	const tag = rawTag.replace(/[\x00-\x1F\x7F]/g, '').trim();
	if (!tag) {
		return null;
	}
	if (server === proxy.server && port === proxy.server_port && tag === proxy.tag) {
		return proxy;
	}
	return { ...proxy, server, server_port: port, tag };
}

// REALITY keys are 32-byte X25519 public keys in unpadded base64url (43 chars).
// mihomo and sing-box both reject the entire profile when one key is malformed,
// so a builder has to drop such nodes instead of emitting them.
export function isValidRealityPublicKey(publicKey) {
	if (typeof publicKey !== 'string' || publicKey.length === 0) {
		return false;
	}
	const normalized = publicKey.replace(/-/g, '+').replace(/_/g, '/');
	const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
	try {
		return atob(padded).length === 32;
	} catch (_) {
		return false;
	}
}

export function parseUrlParams(url) {
	if (typeof url !== 'string') {
		return { addressPart: '', params: {}, name: '' };
	}
	const schemeIndex = url.indexOf('://');
	const rest = schemeIndex === -1 ? url : url.slice(schemeIndex + 3);
	const queryIndex = rest.indexOf('?');
	const addressSegment = queryIndex === -1 ? rest : rest.slice(0, queryIndex);
	const querySegment = queryIndex === -1 ? '' : rest.slice(queryIndex + 1);

	const addressHashIndex = addressSegment.indexOf('#');
	const addressPart = addressHashIndex === -1 ? addressSegment : addressSegment.slice(0, addressHashIndex);
	let paramsPart = querySegment;
	let name = addressHashIndex === -1 ? '' : addressSegment.slice(addressHashIndex + 1);
	if (queryIndex !== -1) {
		const queryHashIndex = querySegment.indexOf('#');
		if (queryHashIndex !== -1) {
			paramsPart = querySegment.slice(0, queryHashIndex);
			name = querySegment.slice(queryHashIndex + 1);
		}
	}

	const searchParams = new URLSearchParams(paramsPart);
	const params = Object.fromEntries(searchParams.entries());

	try {
		name = decodeURIComponent(name);
	} catch (error) { };

	return { addressPart, params, name };
}

// Rich-text copies (Telegram, chat apps, wikis) can turn a bare hostname into
// "host (https://host/)" markup. Keep only the hostname so one pasted node does
// not fail TLS verification or SNI matching.
export function normalizeTlsServerName(value) {
	if (typeof value !== 'string') {
		return value;
	}
	return value.trim().replace(/^([a-z0-9.-]+)\s+\((?:https?:)?\/\/\1\/?\)$/i, '$1');
}

export function createTlsConfig(params) {
	let tls = { enabled: false };
	if (params.security && params.security !== 'none') {
		tls = {
			enabled: true,
			server_name: normalizeTlsServerName(params.sni || params.host),
			insecure: parseInsecureParam(params),
			// utls: {
			//   enabled: true,
			//   fingerprint: "chrome"
			// },
		};
		if (params.security === 'reality') {
			const supportX25519Mlkem768 = parseBool(params['support-x25519mlkem768']);
			tls.reality = {
				enabled: true,
				public_key: params.pbk,
				short_id: params.sid,
				...(supportX25519Mlkem768 !== undefined ? { support_x25519mlkem768: supportX25519Mlkem768 } : {}),
			};
		}
	}
	return tls;
}

// Xray renamed `tcp` to `raw`, and links often omit `type` entirely; all of
// them mean "no transport layer", not a transport with an empty type.
const PLAIN_TCP_TYPES = new Set([undefined, '', 'tcp', 'raw']);

// `splithttp` is the pre-rename spelling of `xhttp`.
const TRANSPORT_ALIASES = { splithttp: 'xhttp' };

export function createTransportConfig(params) {
	if (PLAIN_TCP_TYPES.has(params.type)) return undefined;
	const type = TRANSPORT_ALIASES[params.type] ?? params.type;
	return {
		type,
		path: params.path ?? undefined,
		...(params.host && { 'headers': { 'host': params.host } }),
		...(type === 'xhttp' && params.mode && { mode: params.mode }),
		...(params.type === 'grpc' && {
			service_name: params.serviceName ?? undefined,
		})
	};
}

// Share links spell the flag several ways and send it as a string, so "0" must
// stay false instead of disabling certificate verification.
const INSECURE_PARAM_KEYS = ['insecure', 'allowInsecure', 'allow_insecure', 'skip-cert-verify'];
export function parseInsecureParam(params = {}) {
	return INSECURE_PARAM_KEYS.some(key => parseBool(params[key]) === true);
}

// uTLS fingerprint from a share link's `fp`; undefined leaves the client default.
export function createUtlsConfig(fingerprint) {
	return fingerprint ? { enabled: true, fingerprint } : undefined;
}

// Parse boolean value from various formats
export function parseBool(value, fallback = undefined) {
	if (value === undefined || value === null) return fallback;
	if (typeof value === 'boolean') return value;
	const lowered = String(value).toLowerCase();
	if (lowered === 'true' || lowered === '1') return true;
	if (lowered === 'false' || lowered === '0') return false;
	return fallback;
}

// Parse number value safely
export function parseMaybeNumber(value) {
	if (value === undefined || value === null) return undefined;
	const num = Number(value);
	return Number.isNaN(num) ? undefined : num;
}

// Parse comma-separated string to array
export function parseArray(value) {
	if (!value) return undefined;
	if (Array.isArray(value)) return value;
	return String(value)
		.split(',')
		.map(entry => entry.trim())
		.filter(entry => entry.length > 0);
}

export const COUNTRY_DATA = {
	'HK': { name: 'Hong Kong', zhName: '香港', emoji: '🇭🇰', aliases: ['香港', 'Hong Kong', 'HongKong', 'Hong-Kong', 'HK', 'HKG'] },
	'TW': { name: 'Taiwan', zhName: '台湾', emoji: '🇹🇼', aliases: ['台湾', 'Taiwan', 'TW'] },
	'JP': { name: 'Japan', zhName: '日本', emoji: '🇯🇵', aliases: ['日本', 'Japan', 'JP'] },
	'KR': { name: 'Korea', zhName: '韩国', emoji: '🇰🇷', aliases: ['韩国', 'Korea', 'KR'] },
	'SG': { name: 'Singapore', zhName: '新加坡', emoji: '🇸🇬', aliases: ['新加坡', 'Singapore', 'SG'] },
	'US': { name: 'United States', zhName: '美国', emoji: '🇺🇸', aliases: ['美国', 'United States', 'US'] },
	'GB': { name: 'United Kingdom', zhName: '英国', emoji: '🇬🇧', aliases: ['英国', 'United Kingdom', 'UK', 'GB'] },
	'DE': { name: 'Germany', zhName: '德国', emoji: '🇩🇪', aliases: ['德国', 'Germany'] },
	'FR': { name: 'France', zhName: '法国', emoji: '🇫🇷', aliases: ['法国', 'France'] },
	'RU': { name: 'Russia', zhName: '俄罗斯', emoji: '🇷🇺', aliases: ['俄罗斯', 'Russia'] },
	'CA': { name: 'Canada', zhName: '加拿大', emoji: '🇨🇦', aliases: ['加拿大', 'Canada'] },
	'AU': { name: 'Australia', zhName: '澳大利亚', emoji: '🇦🇺', aliases: ['澳大利亚', 'Australia'] },
	'IN': { name: 'India', zhName: '印度', emoji: '🇮🇳', aliases: ['印度', 'India'] },
	'BR': { name: 'Brazil', zhName: '巴西', emoji: '🇧🇷', aliases: ['巴西', 'Brazil'] },
	'ZA': { name: 'South Africa', zhName: '南非', emoji: '🇿🇦', aliases: ['南非', 'South Africa'] },
	'AR': { name: 'Argentina', zhName: '阿根廷', emoji: '🇦🇷', aliases: ['阿根廷', 'Argentina'] },
	'TR': { name: 'Turkey', zhName: '土耳其', emoji: '🇹🇷', aliases: ['土耳其', 'Turkey'] },
	'NL': { name: 'Netherlands', zhName: '荷兰', emoji: '🇳🇱', aliases: ['荷兰', 'Netherlands'] },
	'CH': { name: 'Switzerland', zhName: '瑞士', emoji: '🇨🇭', aliases: ['瑞士', 'Switzerland'] },
	'SE': { name: 'Sweden', zhName: '瑞典', emoji: '🇸🇪', aliases: ['瑞典', 'Sweden'] },
	'IT': { name: 'Italy', zhName: '意大利', emoji: '🇮🇹', aliases: ['意大利', 'Italy'] },
	'ES': { name: 'Spain', zhName: '西班牙', emoji: '🇪🇸', aliases: ['西班牙', 'Spain'] },
	'IE': { name: 'Ireland', zhName: '爱尔兰', emoji: '🇮🇪', aliases: ['爱尔兰', 'Ireland'] },
	'MY': { name: 'Malaysia', zhName: '马来西亚', emoji: '🇲🇾', aliases: ['马来西亚', 'Malaysia'] },
	'TH': { name: 'Thailand', zhName: '泰国', emoji: '🇹🇭', aliases: ['泰国', 'Thailand'] },
	'VN': { name: 'Vietnam', zhName: '越南', emoji: '🇻🇳', aliases: ['越南', 'Vietnam'] },
	'PH': { name: 'Philippines', zhName: '菲律宾', emoji: '🇵🇭', aliases: ['菲律宾', 'Philippines'] },
	'ID': { name: 'Indonesia', zhName: '印度尼西亚', emoji: '🇮🇩', aliases: ['印度尼西亚', 'Indonesia'] },
	'NZ': { name: 'New Zealand', zhName: '新西兰', emoji: '🇳🇿', aliases: ['新西兰', 'New Zealand'] },
	'AE': { name: 'United Arab Emirates', zhName: '阿联酋', emoji: '🇦🇪', aliases: ['阿联酋', 'United Arab Emirates'] },
};

// Build patterns sorted by length descending so longer aliases match first
// (e.g. "Indonesia" before "India", "United States" before "US"). Short
// aliases (<=3 chars, all ASCII, e.g. US, UK, HK) get \b word boundaries to
// prevent false positives like "plus" matching "US". Compiled once per module
// load because node lists can be large and this runs for every node.
const COUNTRY_ALIAS_ENTRIES = Object.entries(COUNTRY_DATA).flatMap(([code, country]) =>
	country.aliases.map(alias => ({
		code,
		alias,
		escaped: alias.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')
	}))
).sort((a, b) => b.alias.length - a.alias.length);
const COUNTRY_PATTERN = COUNTRY_ALIAS_ENTRIES.map(({ alias, escaped }) => {
	if (alias.length <= 3 && /^[A-Za-z]+$/.test(alias)) {
		return `\\b${escaped}\\b`;
	}
	return escaped;
}).join('|');
const COUNTRY_REGEX = new RegExp(COUNTRY_PATTERN, 'i');
const COUNTRY_BY_ALIAS = new Map(COUNTRY_ALIAS_ENTRIES.map(({ alias, code }) => [alias.toLowerCase(), code]));

export function parseCountryFromNodeName(nodeName) {
	if (typeof nodeName !== 'string' || nodeName === '') {
		return null;
	}
	const match = nodeName.match(COUNTRY_REGEX);
	if (!match) {
		return null;
	}
	const code = COUNTRY_BY_ALIAS.get(match[0].toLowerCase());
	return code ? { code, ...COUNTRY_DATA[code] } : null;
}

// Build a mihomo proxy-group `filter` regex matching node names of one country.
// Mirrors the classification patterns in parseCountryFromNodeName (same escaping
// and \b rules) so runtime filtering agrees with build-time grouping; the flag
// emoji is added because mihomo filters raw names, which often carry it.
const COUNTRY_FILTER_CACHE = new Map();

export function buildCountryNameFilter({ emoji, aliases } = {}) {
	const aliasList = Array.isArray(aliases) ? aliases : [];
	const cacheKey = `${emoji || ''}\u0000${aliasList.join('\u0000')}`;
	if (COUNTRY_FILTER_CACHE.has(cacheKey)) {
		return COUNTRY_FILTER_CACHE.get(cacheKey);
	}
	const patterns = aliasList.map(alias => {
		const escaped = alias.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
		if (alias.length <= 3 && /^[A-Za-z]+$/.test(alias)) {
			return `\\b${escaped}\\b`;
		}
		return escaped;
	});
	if (emoji) {
		patterns.push(emoji);
	}
	const filter = patterns.length === 0 ? null : `(?i)${patterns.join('|')}`;
	COUNTRY_FILTER_CACHE.set(cacheKey, filter);
	return filter;
}

// Node preview selection travels in the URL as role-scoped bitsets:
// `f:<base64url>;b:<base64url>` (front/back in preview order). Each set bit
// selects the node at that local index inside its role; an empty bitset
// intentionally selects no nodes for that role. Missing role means no
// constraint. This keeps selection for thousands of nodes far smaller than a
// list of indexes.
const NODE_SELECTION_ROLES = { f: 'front', front: 'front', b: 'back', back: 'back' };

export function parseNodeSelection(raw) {
	if (typeof raw !== 'string') {
		return null;
	}
	const value = raw.trim();
	if (!value) {
		return null;
	}
	const selection = { front: null, back: null };
	for (const part of value.split(';')) {
		const separator = part.indexOf(':');
		if (separator <= 0) {
			return null;
		}
		const role = NODE_SELECTION_ROLES[part.slice(0, separator)];
		if (!role || selection[role] !== null) {
			return null;
		}
		const encoded = part.slice(separator + 1);
		if (!/^[A-Za-z0-9_-]*$/.test(encoded)) {
			return null;
		}
		try {
			const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
			const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
			const binary = atob(padded);
			const bytes = new Uint8Array(binary.length);
			for (let i = 0; i < binary.length; i += 1) {
				bytes[i] = binary.charCodeAt(i);
			}
			selection[role] = { bytes };
		} catch (_) {
			return null;
		}
	}
	if (selection.front === null && selection.back === null) {
		return null;
	}
	return selection;
}

export function isNodeIndexSelected(mask, index) {
	if (mask === null || mask === undefined) {
		return true;
	}
	if (!Number.isInteger(index) || index < 0) {
		return false;
	}
	const byteIndex = index >> 3;
	if (byteIndex >= mask.bytes.length) {
		return false;
	}
	return (mask.bytes[byteIndex] & (1 << (index & 7))) !== 0;
}

// Group node names that share the same naming format ("美国-01" with
// "美国-02", "us 美国1" with "us 美国1v6") so they sort next to each other
// instead of interleaving by number. Inside a group, numbered names sort by
// their number ascending (natural order, so 4 comes before 16); names without
// a usable sequence keep their original relative order. Groups keep the order
// in which they first appear in the input.
const NODE_SEQUENCE_RE = /\d+/g;
const NODE_GROUP_TRIM_RE = /[-_.\s]+$/;

function getNodeSequenceInfo(tag) {
	if (typeof tag !== 'string' || tag === '') {
		return { tokens: [], firstIndex: -1 };
	}
	const tokens = [];
	let firstIndex = -1;
	NODE_SEQUENCE_RE.lastIndex = 0;
	let match;
	while ((match = NODE_SEQUENCE_RE.exec(tag)) !== null) {
		const start = match.index;
		const end = start + match[0].length;
		const before = start > 0 ? tag[start - 1] : '';
		const after = end < tag.length ? tag[end] : '';
		// Digits inside an ASCII word ("V2Ray") are part of the name, not a sequence.
		if (/[A-Za-z]/.test(before) && /[A-Za-z]/.test(after)) {
			continue;
		}
		if (firstIndex === -1) {
			firstIndex = start;
		}
		tokens.push(match[0]);
	}
	return { tokens, firstIndex };
}

export function getNodeSequenceTokens(tag) {
	return getNodeSequenceInfo(tag).tokens;
}

export function getNodeNameGroup(tag) {
	const text = typeof tag === 'string' ? tag.trim() : '';
	if (!text) {
		return '';
	}
	const { firstIndex } = getNodeSequenceInfo(text);
	if (firstIndex === -1) {
		return text;
	}
	return text.slice(0, firstIndex).replace(NODE_GROUP_TRIM_RE, '');
}

function compareNumericStrings(a, b) {
	const trimmedA = a.replace(/^0+/, '') || '0';
	const trimmedB = b.replace(/^0+/, '') || '0';
	if (trimmedA.length !== trimmedB.length) {
		return trimmedA.length - trimmedB.length;
	}
	return trimmedA < trimmedB ? -1 : trimmedA > trimmedB ? 1 : 0;
}

function compareSequenceTokens(a, b) {
	const length = Math.min(a.length, b.length);
	for (let i = 0; i < length; i += 1) {
		const diff = compareNumericStrings(a[i], b[i]);
		if (diff !== 0) {
			return diff;
		}
	}
	return a.length - b.length;
}

export function compareNodeSequence(aTag, bTag) {
	const aGroup = getNodeNameGroup(aTag);
	const bGroup = getNodeNameGroup(bTag);
	if (aGroup !== bGroup) {
		return aGroup < bGroup ? -1 : 1;
	}
	return compareSequenceTokens(getNodeSequenceTokens(aTag), getNodeSequenceTokens(bTag));
}

function sortGroupedEntries(entries) {
	if (!Array.isArray(entries) || entries.length < 2) {
		return entries.map(entry => entry.payload);
	}
	const groupRanks = new Map();
	const prepared = entries.map((entry, index) => {
		const group = getNodeNameGroup(entry.tag);
		if (!groupRanks.has(group)) {
			groupRanks.set(group, groupRanks.size);
		}
		return {
			...entry,
			index,
			groupRank: groupRanks.get(group),
			tokens: getNodeSequenceTokens(entry.tag)
		};
	});
	prepared.sort((a, b) => {
		if (a.groupRank !== b.groupRank) {
			return a.groupRank - b.groupRank;
		}
		const aHas = a.tokens.length > 0;
		const bHas = b.tokens.length > 0;
		if (aHas && bHas) {
			const diff = compareSequenceTokens(a.tokens, b.tokens);
			if (diff !== 0) {
				return diff;
			}
		} else if (aHas !== bHas) {
			return aHas ? -1 : 1;
		}
		return a.index - b.index;
	});
	return prepared.map(entry => entry.payload);
}

export function sortNodesBySequence(items) {
	if (!Array.isArray(items) || items.length < 2) {
		return items;
	}
	return sortGroupedEntries(items.map((item, index) => ({ tag: item?.tag, index, payload: item })));
}

function getRawLinkTag(line) {
	if (typeof line !== 'string') {
		return '';
	}
	const hash = line.lastIndexOf('#');
	if (hash === -1) {
		return '';
	}
	const fragment = line.slice(hash + 1).trim();
	try {
		return decodeURIComponent(fragment);
	} catch (_) {
		return fragment;
	}
}

export function sortRawLinksBySequence(lines) {
	if (!Array.isArray(lines) || lines.length < 2) {
		return lines;
	}
	return sortGroupedEntries(lines.map((line, index) => ({ tag: getRawLinkTag(line), index, payload: line })));
}
