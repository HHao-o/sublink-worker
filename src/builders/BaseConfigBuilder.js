import { ProxyParser } from '../parsers/index.js';
import { parseSubscriptionContent } from '../parsers/subscription/subscriptionContentParser.js';
import { fetchSubscriptionWithFormat } from '../parsers/subscription/httpSubscriptionFetcher.js';
import { createStableProviderName, deepCopy, tryDecodeSubscriptionLines, decodeBase64, splitConcatenatedLinks, isUnsafeKey, sanitizeProxyNode, isNodeIndexSelected, sortNodesBySequence } from '../utils.js';
import { createTranslator } from '../i18n/index.js';
import { generateRules, getOutbounds, PREDEFINED_RULE_SETS } from '../config/index.js';

// Remote subscriptions are untrusted input. Local listeners, control APIs and
// file-writing providers must stay under the user's own base config, never
// arrive with a fetched subscription.
const REMOTE_BLOCKED_OVERRIDE_KEYS = new Set([
    'external-controller',
    'external-controller-tls',
    'external-ui',
    'external-ui-name',
    'external-ui-url',
    'secret',
    'tun',
    'allow-lan',
    'bind-address',
    'listeners',
    'port',
    'socks-port',
    'mixed-port',
    'redir-port',
    'tproxy-port',
    'http-port',
    'proxy-providers',
    'hosts',
    'inbounds',
    'experimental',
    'services',
    'outbound_providers'
]);

export class BaseConfigBuilder {
    constructor(inputString, baseConfig, lang, userAgent, groupByCountry = false, includeAutoSelect = true) {
        this.inputString = inputString;
        this.config = deepCopy(baseConfig);
        this.customRules = [];
        this.selectedRules = [];
        this.t = createTranslator(lang);
        this.userAgent = userAgent;
        this.appliedOverrideKeys = new Set();
        this.groupByCountry = groupByCountry;
        this.includeAutoSelect = includeAutoSelect;
        this.providerUrls = [];  // URLs to use as providers (auto-sync)
        this.providerNodeNames = [];  // node names from provider subscriptions, for country enumeration only
        this.autoProviderDescriptors = undefined;
        this.subscriptionUserinfo = undefined;
        // Maps parsed IR items back to the share link they came from, for the
        // node preview's "original link" popover. Kept off the IR objects so
        // it can never leak into generated client configs.
        this.rawLinks = new WeakMap();
        // Optional selection from the node preview, keyed by preview order.
        this.nodeSelection = null;
    }

    async build() {
        let customItems = await this.applyNodeOverrides(await this.parseCustomItems());
        customItems = sortNodesBySequence(await this.withExtraItems(customItems));
        customItems = this.applyNodeSelection(customItems, 'back');
        this.addCustomItems(customItems);
        this.addSelectors();
        return this.formatConfig();
    }

    /**
     * Keep only nodes selected in the node preview. Indexes are local to the
     * role (front chain nodes vs back nodes in parse order), matching /parse.
     * A missing role leaves that role untouched.
     */
    applyNodeSelection(items, role) {
        if (!this.nodeSelection) {
            return items;
        }
        const mask = this.nodeSelection[role];
        if (mask === null || mask === undefined) {
            return items;
        }
        return items.filter((_, index) => isNodeIndexSelected(mask, index));
    }

    /**
     * Append nodes pasted into the "add node" box. They are parsed as their own
     * input so the original config keeps whatever format it had; splicing them
     * into a YAML or Base64 source would corrupt it.
     */
    async withExtraItems(items) {
        if (typeof this.extraInput !== 'string' || this.extraInput.trim() === '') {
            return items;
        }
        const extraItems = await this.parseInputItems(this.extraInput, { allowProvider: false, applyOverrides: false });
        return [...items, ...extraItems];
    }

    /**
     * Swap nodes by name, keeping the original name so groups and rules that
     * already reference it stay valid. An override that fails to parse is
     * ignored rather than dropping the node it was meant to replace.
     */
    async applyNodeOverrides(items) {
        if (!this.nodeOverrides || typeof this.nodeOverrides !== 'object') {
            return items;
        }
        if (Object.keys(this.nodeOverrides).length === 0) {
            return items;
        }

        const result = [];
        for (const item of items) {
            const replacement = item?.tag && !isUnsafeKey(item.tag) && Object.prototype.hasOwnProperty.call(this.nodeOverrides, item.tag)
                ? this.nodeOverrides[item.tag]
                : undefined;
            if (!replacement) {
                result.push(item);
                continue;
            }
            const parsed = await ProxyParser.parse(replacement, this.userAgent);
            if (parsed?.tag) {
                const replaced = { ...parsed, tag: item.tag };
                if (typeof replacement === 'string' && replacement.trim() !== '') {
                    this.rawLinks.set(replaced, replacement.trim());
                }
                result.push(replaced);
            } else {
                result.push(item);
            }
        }
        return result;
    }

    async parseCustomItems() {
        return this.parseInputItems(this.inputString);
    }

    /**
     * Parse one input blob into proxy IR items.
     * Chain-front parsing must not register providers (front nodes stay local)
     * nor let the front config override the base config, so both are switchable.
     */
    async parseInputItems(input, { allowProvider = true, applyOverrides = true } = {}) {
        const text = input || '';
        const parsedItems = [];
        const sanitizeItems = (items) => sortNodesBySequence(items.map(item => {
            const sanitized = sanitizeProxyNode(item);
            if (sanitized && sanitized !== item && this.rawLinks.has(item)) {
                this.rawLinks.set(sanitized, this.rawLinks.get(item));
            }
            return sanitized;
        }).filter(Boolean));

        // Try to parse the entire input as a config format (Sing-Box JSON or Clash YAML)
        const directResult = parseSubscriptionContent(text);
        if (directResult && typeof directResult === 'object' && directResult.type) {
            // It's a parsed config (singboxConfig or yamlConfig)
            if (directResult.config && applyOverrides) {
                this.applyConfigOverrides(directResult.config);
            }
            if (Array.isArray(directResult.proxies)) {
                for (const proxy of directResult.proxies) {
                    if (proxy && proxy.tag) {
                        parsedItems.push(proxy);
                    }
                }
                if (parsedItems.length > 0) {
                    const validItems = sanitizeItems(parsedItems);
                    if (validItems.length > 0) return validItems;
                    parsedItems.length = 0;
                }
            }
        }

        // If direct parsing didn't work, check for Base64 encoded content
        const isBase64Like = /^[A-Za-z0-9+/=\r\n]+$/.test(text) && text.replace(/[\r\n]/g, '').length % 4 === 0;
        if (isBase64Like) {
            try {
                const sanitized = text.replace(/\s+/g, '');
                const decodedWhole = decodeBase64(sanitized);
                if (typeof decodedWhole === 'string') {
                    const decodedResult = parseSubscriptionContent(decodedWhole);
                    if (decodedResult && typeof decodedResult === 'object' && decodedResult.type) {
                        if (decodedResult.config && applyOverrides) {
                            this.applyConfigOverrides(decodedResult.config);
                        }
                        if (Array.isArray(decodedResult.proxies)) {
                            for (const proxy of decodedResult.proxies) {
                                if (proxy && proxy.tag) {
                                    parsedItems.push(proxy);
                                }
                            }
                            if (parsedItems.length > 0) {
                                const validItems = sanitizeItems(parsedItems);
                                if (validItems.length > 0) return validItems;
                                parsedItems.length = 0;
                            }
                        }
                    }
                }
            } catch (_) { }
        }

        // Otherwise, line-by-line processing (URLs, subscription content, remote lists, etc.)
        const urls = text
            .split('\n')
            .filter(url => url.trim() !== '')
            .flatMap(url => splitConcatenatedLinks(url));
        for (const url of urls) {
            let processedUrls = tryDecodeSubscriptionLines(url);
            if (!Array.isArray(processedUrls)) {
                processedUrls = [processedUrls];
            }
            processedUrls = processedUrls.flatMap(item => splitConcatenatedLinks(item));

            for (const processedUrl of processedUrls) {
                const trimmedUrl = typeof processedUrl === 'string' ? processedUrl.trim() : '';

                // Check if it's an HTTP(S) URL - may use as provider if format matches
                if (trimmedUrl.startsWith('http://') || trimmedUrl.startsWith('https://')) {
                    try {
                        const fetchResult = await fetchSubscriptionWithFormat(trimmedUrl, this.userAgent);
                        if (fetchResult) {
                            const { content, format, url: originalUrl, subscriptionUserinfo } = fetchResult;

                            if (subscriptionUserinfo && !this.subscriptionUserinfo && applyOverrides) {
                                this.subscriptionUserinfo = subscriptionUserinfo;
                            }

                            // If format is compatible with target client, use as provider
                            if (allowProvider && this.isCompatibleProviderFormat(format)) {
                                this.providerUrls.push(originalUrl);
                                // Content is already fetched; keep node names so country
                                // groups can be built over provider members later.
                                await this.collectProviderNodeNames(content);
                                continue;  // Skip parsing, will be used as provider
                            }

                            // Otherwise parse the content as usual
                            const result = parseSubscriptionContent(content);
                            if (result && typeof result === 'object' && (result.type === 'yamlConfig' || result.type === 'singboxConfig' || result.type === 'surgeConfig')) {
                                if (result.config && applyOverrides) {
                                    this.applyConfigOverrides(result.config, { remote: true });
                                }
                                if (Array.isArray(result.proxies)) {
                                    result.proxies.forEach(proxy => {
                                        if (proxy && typeof proxy === 'object' && proxy.tag) {
                                            parsedItems.push(proxy);
                                        }
                                    });
                                }
                                continue;
                            }
                            // Handle array of URIs or other formats
                            if (Array.isArray(result)) {
                                for (const item of result) {
                                    if (item && typeof item === 'object' && item.tag) {
                                        parsedItems.push(item);
                                    } else if (typeof item === 'string') {
                                        const subResult = await ProxyParser.parse(item, this.userAgent);
                                        if (subResult) {
                                            if (item.trim() !== '') {
                                                this.rawLinks.set(subResult, item.trim());
                                            }
                                            parsedItems.push(subResult);
                                        }
                                    }
                                }
                            }
                        }
                    } catch (error) {
                        console.error('Error processing HTTP subscription:', error);
                    }
                    continue;
                }

                // Non-HTTP URLs (protocol URIs like ss://, vmess://, etc.)
                const result = await ProxyParser.parse(processedUrl, this.userAgent);
                // Handle yamlConfig, singboxConfig, and surgeConfig types (they have the same structure)
                if (result && typeof result === 'object' && (result.type === 'yamlConfig' || result.type === 'singboxConfig' || result.type === 'surgeConfig')) {
                    if (result.config && applyOverrides) {
                        this.applyConfigOverrides(result.config);
                    }
                    if (Array.isArray(result.proxies)) {
                        result.proxies.forEach(proxy => {
                            if (proxy && typeof proxy === 'object' && proxy.tag) {
                                parsedItems.push(proxy);
                            }
                        });
                    }
                    continue;
                }
                if (Array.isArray(result)) {
                    for (const item of result) {
                        if (item && typeof item === 'object' && item.tag) {
                            parsedItems.push(item);
                        } else if (typeof item === 'string') {
                            const subResult = await ProxyParser.parse(item, this.userAgent);
                            if (subResult) {
                                if (item.trim() !== '') {
                                    this.rawLinks.set(subResult, item.trim());
                                }
                                parsedItems.push(subResult);
                            }
                        }
                    }
                } else if (result) {
                    if (trimmedUrl !== '') {
                        this.rawLinks.set(result, trimmedUrl);
                    }
                    parsedItems.push(result);
                }
            }
        }

        return sanitizeItems(parsedItems);
    }

    /**
     * Check if subscription format is compatible for use as a provider
     * Override in child classes to enable provider support
     * @param {'clash'|'singbox'|'unknown'} format - Detected subscription format
     * @returns {boolean} - True if format can be used as provider
     */
    isCompatibleProviderFormat(format) {
        return false;  // Default: no provider support
    }

    /**
     * Extract node names from an already-fetched provider subscription.
     * Names are only used to enumerate countries for group filters; the nodes
     * themselves stay remote. Best-effort: provider mode must not fail here.
     */
    async collectProviderNodeNames(content) {
        try {
            const result = parseSubscriptionContent(content);
            const proxies = Array.isArray(result?.proxies) ? result.proxies : [];
            proxies.forEach(proxy => {
                const name = proxy?.tag ?? proxy?.name;
                if (typeof name === 'string' && name.trim()) {
                    this.providerNodeNames.push(name.trim());
                }
            });
        } catch (_) { }
    }

    getAutoProviderDescriptors(reservedNames = []) {
        if (this.autoProviderDescriptors) {
            return this.autoProviderDescriptors;
        }

        const usedNames = new Set(reservedNames);
        const providerNamesByUrl = new Map();
        const descriptors = [];

        for (const url of this.providerUrls) {
            if (typeof url !== 'string' || url.trim() === '') {
                throw new Error('Provider URL must be a non-empty string');
            }

            const normalizedUrl = url.trim();
            if (providerNamesByUrl.has(normalizedUrl)) {
                continue;
            }

            const baseName = createStableProviderName(normalizedUrl);
            let name = baseName;
            let suffix = 2;

            while (usedNames.has(name)) {
                name = `${baseName}_${suffix}`;
                suffix += 1;
            }

            usedNames.add(name);
            providerNamesByUrl.set(normalizedUrl, name);
            descriptors.push({ name, url: normalizedUrl });
        }

        this.autoProviderDescriptors = descriptors;
        return descriptors;
    }

    applyConfigOverrides(overrides, { remote = false } = {}) {
        if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
            return;
        }

        // Block keys that are handled specially:
        // - 'proxies': handled by dedicated parser
        // - 'rules', 'rule-providers': generated by our own logic
        // - 'proxy-groups': stored for later intelligent merge (not direct override)
        const blacklistedKeys = new Set(['proxies', 'rules', 'rule-providers', 'proxy-groups']);

        Object.entries(overrides).forEach(([key, value]) => {
            if (blacklistedKeys.has(key) || isUnsafeKey(key)) {
                return;
            }
            if (remote && REMOTE_BLOCKED_OVERRIDE_KEYS.has(key)) {
                return;
            }
            if (value === undefined) {
                delete this.config[key];
                this.appliedOverrideKeys.add(key);
            } else if (key === 'dns' && typeof value === 'object' && !Array.isArray(value)) {
                // Special handling for dns object - merge array fields instead of overwriting
                this.config[key] = this.mergeDnsConfig(this.config[key], value);
                this.appliedOverrideKeys.add(key);
            } else {
                this.config[key] = deepCopy(value);
                this.appliedOverrideKeys.add(key);
            }
        });

        // Store user proxy-groups for later merge (after system groups are created)
        if (Array.isArray(overrides['proxy-groups'])) {
            this.pendingUserProxyGroups = this.pendingUserProxyGroups || [];
            this.pendingUserProxyGroups.push(...deepCopy(overrides['proxy-groups']));
        }
    }

    /**
     * Merge DNS configuration with intelligent array merging
     * Arrays like nameserver, fallback, fake-ip-filter are merged instead of overwritten
     * @param {object} existing - Existing DNS config
     * @param {object} incoming - Incoming DNS config to merge
     * @returns {object} - Merged DNS config
     */
    mergeDnsConfig(existing, incoming) {
        if (!existing || typeof existing !== 'object') {
            return deepCopy(incoming);
        }

        const result = deepCopy(existing);
        // Array fields that should be merged instead of overwritten
        const mergeableArrayKeys = new Set(['nameserver', 'fallback', 'fake-ip-filter']);

        Object.entries(incoming).forEach(([key, value]) => {
            if (isUnsafeKey(key)) return;
            if (mergeableArrayKeys.has(key) && Array.isArray(value)) {
                if (Array.isArray(result[key])) {
                    // Merge arrays and deduplicate
                    result[key] = [...new Set([...result[key], ...value])];
                } else {
                    result[key] = deepCopy(value);
                }
            } else if (key === 'nameserver-policy' && typeof value === 'object' && !Array.isArray(value)) {
                // Merge nameserver-policy object
                result[key] = { ...(result[key] || {}), ...deepCopy(value) };
            } else {
                result[key] = deepCopy(value);
            }
        });

        return result;
    }

    hasConfigOverride(key) {
        return this.appliedOverrideKeys?.has(key);
    }

    getSubscriptionUserinfo() {
        return this.subscriptionUserinfo;
    }

    getOutboundsList() {
        let outbounds;
        if (typeof this.selectedRules === 'string' && PREDEFINED_RULE_SETS[this.selectedRules]) {
            outbounds = getOutbounds(PREDEFINED_RULE_SETS[this.selectedRules]);
        } else if (this.selectedRules && Object.keys(this.selectedRules).length > 0) {
            outbounds = getOutbounds(this.selectedRules);
        } else {
            outbounds = getOutbounds(PREDEFINED_RULE_SETS.minimal);
        }
        return outbounds;
    }

    getProxyList() {
        return this.getProxies().map(proxy => this.getProxyName(proxy));
    }

    getProxies() {
        throw new Error('getProxies must be implemented in child class');
    }

    getProxyName(proxy) {
        throw new Error('getProxyName must be implemented in child class');
    }

    convertProxy(proxy) {
        throw new Error('convertProxy must be implemented in child class');
    }

    addProxyToConfig(proxy) {
        throw new Error('addProxyToConfig must be implemented in child class');
    }

    addAutoSelectGroup(proxyList) {
        throw new Error('addAutoSelectGroup must be implemented in child class');
    }

    addNodeSelectGroup(proxyList) {
        throw new Error('addNodeSelectGroup must be implemented in child class');
    }

    addOutboundGroups(outbounds, proxyList) {
        throw new Error('addOutboundGroups must be implemented in child class');
    }

    addCustomRuleGroups(proxyList) {
        throw new Error('addCustomRuleGroups must be implemented in child class');
    }

    addFallBackGroup(proxyList) {
        throw new Error('addFallBackGroup must be implemented in child class');
    }

    addCountryGroups() {
        throw new Error('addCountryGroups must be implemented in child class');
    }

    addCustomItems(customItems) {
        const validItems = customItems.filter(item => item != null);
        validItems.forEach(item => {
            if (item?.tag) {
                const convertedProxy = this.convertProxy(item);
                if (convertedProxy) {
                    this.addProxyToConfig(convertedProxy);
                }
            }
        });
    }

    addSelectors() {
        const outbounds = this.getOutboundsList();
        const proxyList = this.getProxyList();

        this.addAutoSelectGroup(proxyList);
        this.addNodeSelectGroup(proxyList);
        if (this.groupByCountry) {
            this.addCountryGroups();
        }
        this.addOutboundGroups(outbounds, proxyList);
        this.addCustomRuleGroups(proxyList);
        this.addFallBackGroup(proxyList);

        // Merge user-defined proxy-groups after system groups are created
        if (this.pendingUserProxyGroups && this.pendingUserProxyGroups.length > 0) {
            this.mergeUserProxyGroups(this.pendingUserProxyGroups);
        }
    }

    /**
     * Merge user-defined proxy groups with system-generated ones
     * Override in child classes to implement format-specific merge logic
     * @param {Array} userGroups - User-defined proxy groups
     */
    mergeUserProxyGroups(userGroups) {
        // Default: no-op. Child classes implement format-specific merge.
    }

    generateRules() {
        return generateRules(this.selectedRules, this.customRules);
    }

    formatConfig() {
        throw new Error('formatConfig must be implemented in child class');
    }
}
