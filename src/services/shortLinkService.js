import { generateWebPath } from '../utils.js';
import { InvalidPayloadError, MissingDependencyError } from './errors.js';

// Short links keep their own KV key namespace so a user-provided code can
// never overwrite stored configs or override tables.
const SHORT_LINK_KEY_PREFIX = 'sl_';
const LEGACY_SHORT_CODE_MAX_LENGTH = 128;
// Printable, non-whitespace characters that are safe as a single URL segment.
const SHORT_CODE_PATTERN = /^[^\x00-\x1F\x7F/?#\s]{1,64}$/;
const MAX_STORED_QUERY_LENGTH = 2 * 1024 * 1024;

export class ShortLinkService {
    constructor(kv, options = {}) {
        this.kv = kv;
        this.options = options;
    }

    ensureKv() {
        if (!this.kv) {
            throw new MissingDependencyError('Short link service requires a KV store');
        }
        return this.kv;
    }

    formatKey(code) {
        return `${SHORT_LINK_KEY_PREFIX}${code}`;
    }

    normalizeShortCode(providedCode) {
        if (providedCode === undefined || providedCode === null || providedCode === '') {
            return generateWebPath();
        }
        if (typeof providedCode !== 'string' || !SHORT_CODE_PATTERN.test(providedCode)) {
            throw new InvalidPayloadError('Invalid short code');
        }
        return providedCode;
    }

    async createShortLink(queryString, providedCode) {
        if (typeof queryString === 'string' && queryString.length > MAX_STORED_QUERY_LENGTH) {
            throw new InvalidPayloadError('Short link query is too long');
        }
        const kv = this.ensureKv();
        const shortCode = this.normalizeShortCode(providedCode);
        const ttl = this.options.shortLinkTtlSeconds;
        const putOptions = ttl ? { expirationTtl: ttl } : undefined;
        await kv.put(this.formatKey(shortCode), queryString, putOptions);
        return shortCode;
    }

    async resolveShortCode(code) {
        const kv = this.ensureKv();
        if (typeof code !== 'string' || code.length === 0 || code.length > LEGACY_SHORT_CODE_MAX_LENGTH) {
            return null;
        }
        const prefixed = await kv.get(this.formatKey(code));
        if (prefixed !== null && prefixed !== undefined) {
            return prefixed;
        }
        // Links created before namespace isolation live under the raw code.
        return kv.get(code);
    }
}
