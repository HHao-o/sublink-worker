import yaml from 'js-yaml';
import { generateWebPath } from '../utils.js';
import { InvalidPayloadError, MissingDependencyError } from './errors.js';

const CONFIG_KEY_PREFIX = 'cfg_';
const CONFIG_ID_RANDOM_LENGTH = 12;
const CONFIG_TYPES = new Set(['singbox', 'clash', 'surge']);
// Existing IDs are `${type}_` plus 8 base62 chars; new IDs use 12.
const CONFIG_ID_PATTERN = /^(?:singbox|clash|surge)_[A-Za-z0-9]{8,32}$/;
const MAX_CONFIG_CONTENT_LENGTH = 2 * 1024 * 1024;

export class ConfigStorageService {
    constructor(kv, options = {}) {
        this.kv = kv;
        this.options = options;
    }

    ensureKv() {
        if (!this.kv) {
            throw new MissingDependencyError('Config storage requires a KV store');
        }
        return this.kv;
    }

    formatKey(configId) {
        return `${CONFIG_KEY_PREFIX}${configId}`;
    }

    async getConfigById(configId) {
        if (typeof configId !== 'string' || !CONFIG_ID_PATTERN.test(configId)) {
            return null;
        }
        const kv = this.ensureKv();
        const prefixed = await kv.get(this.formatKey(configId));
        // Older entries were stored under the raw ID; keep them readable.
        const stored = prefixed !== null && prefixed !== undefined ? prefixed : await kv.get(configId);
        if (!stored) return null;
        try {
            return JSON.parse(stored);
        } catch {
            throw new InvalidPayloadError('Stored config is not valid JSON');
        }
    }

    async saveConfig(type, content) {
        if (!type) {
            throw new InvalidPayloadError('Missing config type');
        }
        if (!CONFIG_TYPES.has(type)) {
            throw new InvalidPayloadError('Unsupported config type');
        }

        const kv = this.ensureKv();
        const configId = `${type}_${generateWebPath(CONFIG_ID_RANDOM_LENGTH)}`;
        const configString = this.serializeConfig(type, content);
        if (typeof configString === 'string' && configString.length > MAX_CONFIG_CONTENT_LENGTH) {
            throw new InvalidPayloadError('Config content is too large');
        }

        // Validate string is JSON before storing
        try {
            JSON.parse(configString);
        } catch {
            throw new InvalidPayloadError('Config content is not valid JSON');
        }

        const ttlSeconds = this.options.configTtlSeconds;
        const putOptions = ttlSeconds ? { expirationTtl: ttlSeconds } : undefined;
        await kv.put(this.formatKey(configId), configString, putOptions);
        return configId;
    }

    serializeConfig(type, content) {
        if (type === 'clash') {
            if (typeof content === 'string' && (content.trim().startsWith('-') || content.includes(':'))) {
                let yamlConfig;
                try {
                    yamlConfig = yaml.load(content);
                } catch {
                    throw new InvalidPayloadError('Invalid YAML config');
                }
                return JSON.stringify(yamlConfig);
            }
            return typeof content === 'object' ? JSON.stringify(content) : content;
        }

        if (typeof content === 'object') {
            return JSON.stringify(content);
        }
        if (typeof content === 'string') {
            return content;
        }
        throw new InvalidPayloadError('Unsupported config content type');
    }
}
