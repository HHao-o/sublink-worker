import { generateWebPath, isUnsafeKey } from '../utils.js';
import { InvalidPayloadError, MissingDependencyError } from './errors.js';

const OVERRIDE_KEY_PREFIX = 'ovmap_';
const OVERRIDE_ID_RANDOM_LENGTH = 12;
// Existing IDs are `ov_` plus 8 base62 chars; new IDs use 12.
const OVERRIDE_ID_PATTERN = /^ov_[A-Za-z0-9]{8,32}$/;
const MAX_OVERRIDE_ENTRIES = 2000;
const MAX_OVERRIDE_URI_LENGTH = 8192;
const MAX_OVERRIDE_TABLE_BYTES = 2 * 1024 * 1024;

// Node overrides are replacements keyed by node name, applied after a
// subscription is parsed. They live in KV because the same table has to be
// reachable from a short link, which only carries the id.
export class OverrideService {
    constructor(kv, options = {}) {
        this.kv = kv;
        this.options = options;
    }

    ensureKv() {
        if (!this.kv) {
            throw new MissingDependencyError('Override storage requires a KV store');
        }
        return this.kv;
    }

    formatKey(id) {
        return `${OVERRIDE_KEY_PREFIX}${id}`;
    }

    async save(overrides, baseId) {
        if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
            throw new InvalidPayloadError('Overrides must be a plain object');
        }

        const kv = this.ensureKv();
        const current = baseId ? await this.get(baseId) || {} : {};
        for (const [tag, uri] of Object.entries(overrides)) {
            if (typeof tag !== 'string' || tag.trim() === '' || isUnsafeKey(tag)) continue;
            if (uri === null) {
                delete current[tag];
            } else if (typeof uri === 'string' && uri.trim() !== '') {
                if (uri.length > MAX_OVERRIDE_URI_LENGTH) {
                    throw new InvalidPayloadError('Override URI is too long');
                }
                current[tag] = uri;
            }
        }
        if (Object.keys(current).length === 0) {
            throw new InvalidPayloadError('Overrides must contain at least one node');
        }
        if (Object.keys(current).length > MAX_OVERRIDE_ENTRIES) {
            throw new InvalidPayloadError('Too many overrides');
        }

        const id = `ov_${generateWebPath(OVERRIDE_ID_RANDOM_LENGTH)}`;
        const serialized = JSON.stringify(current);
        if (serialized.length > MAX_OVERRIDE_TABLE_BYTES) {
            throw new InvalidPayloadError('Override table is too large');
        }
        const ttl = this.options.overrideTtlSeconds;
        const putOptions = ttl ? { expirationTtl: ttl } : undefined;
        // No expiry unless configured: a short link pointing at this id must keep working.
        await kv.put(this.formatKey(id), serialized, putOptions);
        return id;
    }

    async get(id) {
        if (typeof id !== 'string' || !OVERRIDE_ID_PATTERN.test(id)) {
            return null;
        }
        const kv = this.ensureKv();
        const prefixed = await kv.get(this.formatKey(id));
        // Older entries were stored under the raw ID; keep them readable.
        const raw = prefixed !== null && prefixed !== undefined ? prefixed : await kv.get(id);
        if (!raw) return null;
        try {
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
            const overrides = {};
            for (const [tag, uri] of Object.entries(parsed)) {
                if (isUnsafeKey(tag) || typeof uri !== 'string') continue;
                overrides[tag] = uri;
            }
            return overrides;
        } catch {
            return null;
        }
    }
}
