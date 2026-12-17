/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { Layout } from '../components/Layout.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { Form } from '../components/Form.jsx';
import { Footer } from '../components/Footer.jsx';
import { UpdateChecker } from '../components/UpdateChecker.jsx';
import { SingboxConfigBuilder } from '../builders/SingboxConfigBuilder.js';
import { ClashConfigBuilder } from '../builders/ClashConfigBuilder.js';
import { SurgeConfigBuilder } from '../builders/SurgeConfigBuilder.js';
import { createTranslator, resolveLanguage } from '../i18n/index.js';
import { encodeBase64, tryDecodeSubscriptionLines, isUnsafeKey, parseNodeSelection, parseCountryFromNodeName, sortNodesBySequence, sortRawLinksBySequence } from '../utils.js';
import { ShortLinkService } from '../services/shortLinkService.js';
import { OverrideService } from '../services/overrideService.js';
import { ConfigStorageService } from '../services/configStorageService.js';
import { ServiceError, MissingDependencyError } from '../services/errors.js';
import { normalizeRuntime } from '../runtime/runtimeConfig.js';
import { safeFetchText } from '../parsers/subscription/safeFetch.js';
import { PREDEFINED_RULE_SETS, SING_BOX_CONFIG, SING_BOX_CONFIG_V1_11, generateSubconverterConfig } from '../config/index.js';

const DEFAULT_USER_AGENT = 'curl/7.74.0';
const REQUEST_BODY_LIMIT_BYTES = 5 * 1024 * 1024;
const MAX_CONFIG_LENGTH = 2 * 1024 * 1024;
const MAX_EXTRA_LENGTH = 1 * 1024 * 1024;
const MAX_SHORTEN_URL_LENGTH = MAX_CONFIG_LENGTH + 4096;
const DEFAULT_QUERY_PARAM_LIMIT = 8192;
const QUERY_PARAM_LIMITS = {
    config: MAX_CONFIG_LENGTH,
    chain: MAX_CONFIG_LENGTH,
    extra: MAX_EXTRA_LENGTH,
    url: MAX_SHORTEN_URL_LENGTH,
    customRules: 256 * 1024,
    selectedRules: 16 * 1024,
    ua: 512,
    external_controller: 256,
    external_ui_download_url: 2048,
    configId: 128,
    overridesId: 128,
    shortCode: 64,
    selected: 32 * 1024,
    lang: 32
};

function isTooLong(value, max) {
    return typeof value === 'string' && value.length > max;
}

export function createApp(bindings = {}) {
    const runtime = normalizeRuntime(bindings);
    const shortLinkTtlSeconds = runtime.config.shortLinkTtlSeconds;
    // Overrides are created before the short link that points at them, so
    // they must outlive it when short-link expiry is enabled.
    const overrideTtlSeconds = shortLinkTtlSeconds ? Math.max(shortLinkTtlSeconds * 2, 60) : null;
    const services = {
        shortLinks: runtime.kv ? new ShortLinkService(runtime.kv, { shortLinkTtlSeconds }) : null,
        configStorage: runtime.kv ? new ConfigStorageService(runtime.kv, { configTtlSeconds: runtime.config.configTtlSeconds }) : null,
        overrides: runtime.kv ? new OverrideService(runtime.kv, { overrideTtlSeconds }) : null
    };

    const app = new Hono();

    // The site is Chinese-first: Accept-Language no longer picks the default,
    // so an English browser still lands on zh-CN until ?lang= says otherwise.
    app.use('*', async (c, next) => {
        const lang = c.req.query('lang') || 'zh-CN';
        c.set('lang', lang);
        c.set('t', createTranslator(lang));
        await next();
    });

    app.use('*', async (c, next) => {
        await next();
        c.header('X-Content-Type-Options', 'nosniff');
        c.header('Referrer-Policy', 'no-referrer');
        c.header('X-Frame-Options', 'DENY');
        c.header('Content-Security-Policy', "frame-ancestors 'none'");
        if (c.req.path !== '/favicon.ico') {
            c.header('Cache-Control', 'no-store');
        }
    });

    app.use('*', async (c, next) => {
        const searchParams = new URL(c.req.url).searchParams;
        for (const [key, value] of searchParams) {
            const limit = Object.prototype.hasOwnProperty.call(QUERY_PARAM_LIMITS, key)
                ? QUERY_PARAM_LIMITS[key]
                : DEFAULT_QUERY_PARAM_LIMIT;
            if (value.length > limit) {
                return c.text(`${key} parameter is too long`, 414);
            }
        }
        await next();
    });

    app.use('*', bodyLimit({
        maxSize: REQUEST_BODY_LIMIT_BYTES,
        onError: (c) => c.text('Payload Too Large', 413)
    }));

    app.get('/', (c) => {
        const t = c.get('t');
        const lang = resolveLanguage(c.get('lang'));
        const switchLang = lang === 'zh-CN' ? 'en-US' : 'zh-CN';
        const switchUrl = new URL(c.req.url);
        switchUrl.searchParams.set('lang', switchLang);

        return c.html(
            <Layout lang={lang} title={t('pageTitle')} description={t('pageDescription')} keywords={t('pageKeywords')}>
                <div class="app-root">
                    <a class="skip-link" href="#workbench">{t('skipToWorkbench')}</a>
                    <Navbar t={t} lang={lang} switchLang={switchLang} switchHref={switchUrl.search} />
                    <main class="shell">
                        <Form t={t} lang={lang} />
                    </main>
                    <Footer t={t} />
                    <UpdateChecker />
                </div>
            </Layout>
        );
    });

    app.get('/singbox', async (c) => {
        try {
            const config = c.req.query('config');
            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const selectedRules = parseSelectedRules(c.req.query('selectedRules'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            const ua = c.req.query('ua') || getRequestHeader(c.req, 'User-Agent') || DEFAULT_USER_AGENT;
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const enableClashUI = parseBooleanFlag(c.req.query('enable_clash_ui'));
            const externalController = c.req.query('external_controller');
            const externalUiDownloadUrl = c.req.query('external_ui_download_url');
            const configId = c.req.query('configId');
            const overridesId = c.req.query('overridesId');
            const extraInput = c.req.query('extra');
            const lang = c.get('lang');

            const requestedSingboxVersion = c.req.query('singbox_version') || c.req.query('sb_version') || c.req.query('sb_ver');
            const requestUserAgent = getRequestHeader(c.req, 'User-Agent');
            const singboxConfigVersion = resolveSingboxConfigVersion(requestedSingboxVersion, requestUserAgent);

            let baseConfig = singboxConfigVersion === '1.11' ? SING_BOX_CONFIG_V1_11 : SING_BOX_CONFIG;
            if (configId?.startsWith('singbox_')) {
                const storage = requireConfigStorage(services.configStorage);
                const storedConfig = await storage.getConfigById(configId);
                if (storedConfig) {
                    baseConfig = storedConfig;
                }
            }

            const builder = new SingboxConfigBuilder(
                config,
                selectedRules,
                customRules,
                baseConfig,
                lang,
                ua,
                groupByCountry,
                enableClashUI,
                externalController,
                externalUiDownloadUrl,
                singboxConfigVersion,
                includeAutoSelect
            );
            builder.nodeOverrides = await loadNodeOverrides(services.overrides, overridesId);
            builder.nodeSelection = parseNodeSelection(c.req.query('selected'));
            builder.extraInput = extraInput;
            await builder.build();
            const userinfo = builder.getSubscriptionUserinfo();
            if (userinfo) {
                c.header('subscription-userinfo', userinfo);
            }
            return c.json(builder.config);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/clash', async (c) => {
        try {
            const config = c.req.query('config');
            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const selectedRules = parseSelectedRules(c.req.query('selectedRules'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            const ua = c.req.query('ua') || getRequestHeader(c.req, 'User-Agent') || DEFAULT_USER_AGENT;
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const enableClashUI = parseBooleanFlag(c.req.query('enable_clash_ui'));
            const externalController = c.req.query('external_controller');
            const externalUiDownloadUrl = c.req.query('external_ui_download_url');
            const configId = c.req.query('configId');
            const chainInput = c.req.query('chain');
            const overridesId = c.req.query('overridesId');
            const extraInput = c.req.query('extra');
            const lang = c.get('lang');

            let baseConfig;
            if (configId?.startsWith('clash_')) {
                const storage = requireConfigStorage(services.configStorage);
                baseConfig = await storage.getConfigById(configId);
            }

            const builder = new ClashConfigBuilder(
                config,
                selectedRules,
                customRules,
                baseConfig,
                lang,
                ua,
                groupByCountry,
                enableClashUI,
                externalController,
                externalUiDownloadUrl,
                includeAutoSelect,
                chainInput
            );
            builder.nodeOverrides = await loadNodeOverrides(services.overrides, overridesId);
            builder.nodeSelection = parseNodeSelection(c.req.query('selected'));
            builder.extraInput = extraInput;
            await builder.build();
            const userinfo = builder.getSubscriptionUserinfo();
            const headers = { 'Content-Type': 'text/yaml; charset=utf-8' };
            if (userinfo) {
                headers['subscription-userinfo'] = userinfo;
            }
            return c.text(builder.formatConfig(), 200, headers);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    // Read-only preview of what the input parses into. Credentials (password,
    // uuid) are deliberately left out: the browser only needs to show a list.
    app.post('/parse', async (c) => {
        try {
            const body = await c.req.json().catch(() => null);
            const config = body?.config;
            if (!config) {
                return c.text('Missing config parameter', 400);
            }
            if (isTooLong(config, MAX_CONFIG_LENGTH)) {
                return c.text('config is too long', 413);
            }
            const chain = body?.chain;
            if (isTooLong(chain, MAX_CONFIG_LENGTH)) {
                return c.text('chain is too long', 413);
            }
            if (isTooLong(body?.extra, MAX_EXTRA_LENGTH)) {
                return c.text('extra is too long', 413);
            }
            const ua = body?.ua || getRequestHeader(c.req, 'User-Agent') || DEFAULT_USER_AGENT;
            const lang = c.get('lang');
            const includeRaw = body?.includeRaw === true;

            const builder = new ClashConfigBuilder(config, [], [], null, lang, ua);
            const overrides = body?.overrides && typeof body.overrides === 'object' && !Array.isArray(body.overrides)
                ? body.overrides
                : null;
            builder.nodeOverrides = overrides;
            builder.extraInput = typeof body?.extra === 'string' ? body.extra : null;
            const baseItems = await builder.applyNodeOverrides(
                await builder.parseInputItems(config, { allowProvider: false })
            );
            const extraItems = builder.extraInput
                ? await builder.parseInputItems(builder.extraInput, { allowProvider: false, applyOverrides: false })
                : [];
            const backItems = sortNodesBySequence([...baseItems, ...extraItems]);
            const extraTags = new Set(extraItems.map(item => item?.tag).filter(Boolean));
            const frontItems = chain
                ? sortNodesBySequence(await builder.applyNodeOverrides(
                    await builder.parseInputItems(chain, { allowProvider: false, applyOverrides: false })
                ))
                : [];

            // A node can only be replaced in place when the input is a plain
            // line-per-node list. Base64 blobs, YAML and subscription URLs have
            // no line that maps to one node, so they report null and the UI
            // hides the edit control.
            const lineIndexFor = (source, tag) => {
                if (typeof source !== 'string' || !source) return null;
                const lines = source.split('\n');
                for (let i = 0; i < lines.length; i += 1) {
                    const hash = lines[i].lastIndexOf('#');
                    if (hash === -1) continue;
                    let fragment = lines[i].slice(hash + 1).trim();
                    try {
                        fragment = decodeURIComponent(fragment);
                    } catch (_) {
                        // Keep the raw fragment when it is not valid percent-encoding.
                    }
                    if (fragment === tag) return i;
                }
                return null;
            };

            // Front/back only means something in chain mode; outside it every
            // node is just a node, so leave role empty and the UI hides the tag.
            const chainMode = typeof chain === 'string' && chain.trim() !== '';
            const countries = {};
            const summarize = (items, role, source) => items
                .filter(item => item?.tag)
                .map(item => {
                    const country = parseCountryFromNodeName(item.tag);
                    if (country && !countries[country.code]) {
                        countries[country.code] = {
                            name: country.name,
                            zhName: country.zhName,
                            emoji: country.emoji
                        };
                    }
                    const summary = {
                        tag: item.tag,
                        type: item.type,
                        server: item.server,
                        port: item.server_port,
                        udp: item.udp === true,
                        role: chainMode ? role : null,
                        line: lineIndexFor(source, item.tag),
                        extra: role === 'back' && extraTags.has(item.tag),
                        country: country ? country.code : null
                    };
                    if (includeRaw) {
                        const raw = builder.rawLinks.get(item);
                        if (raw) {
                            summary.raw = raw;
                        }
                    }
                    return summary;
                });

            return c.json({
                proxies: [
                    ...summarize(frontItems, 'front', chain),
                    ...summarize(backItems, 'back', config)
                ],
                countries
            });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    // Stores the node replacement table so a short link only has to carry its id.
    app.post('/overrides', async (c) => {
        try {
            const body = await c.req.json().catch(() => null);
            const overrides = body?.overrides;
            if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
                return c.text('Missing overrides', 400);
            }
            const service = requireOverrideService(services.overrides);
            const id = await service.save(overrides, body?.baseId);
            return c.text(id);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/overrides/:id', async (c) => {
        try {
            const service = requireOverrideService(services.overrides);
            const overrides = await service.get(c.req.param('id'));
            if (!overrides) return c.text('Overrides not found', 404);
            return c.json({ overrides });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/surge', async (c) => {
        try {
            const config = c.req.query('config');
            if (!config) {
                return c.text('Missing config parameter', 400);
            }

            const selectedRules = parseSelectedRules(c.req.query('selectedRules'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            const ua = c.req.query('ua') || getRequestHeader(c.req, 'User-Agent') || DEFAULT_USER_AGENT;
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const configId = c.req.query('configId');
            const overridesId = c.req.query('overridesId');
            const extraInput = c.req.query('extra');
            const lang = c.get('lang');

            let baseConfig;
            if (configId?.startsWith('surge_')) {
                const storage = requireConfigStorage(services.configStorage);
                baseConfig = await storage.getConfigById(configId);
            }

            const builder = new SurgeConfigBuilder(
                config,
                selectedRules,
                customRules,
                baseConfig,
                lang,
                ua,
                groupByCountry,
                includeAutoSelect
            );
            builder.setSubscriptionUrl(c.req.url);
            builder.nodeOverrides = await loadNodeOverrides(services.overrides, overridesId);
            builder.nodeSelection = parseNodeSelection(c.req.query('selected'));
            builder.extraInput = extraInput;
            await builder.build();

            const userinfo = builder.getSubscriptionUserinfo();
            if (userinfo) {
                c.header('subscription-userinfo', userinfo);
            }
            return c.text(builder.formatConfig());
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/subconverter', (c) => {
        try {
            const rawSelectedRules = c.req.query('selectedRules');
            let selectedRules;

            if (!rawSelectedRules) {
                selectedRules = PREDEFINED_RULE_SETS.balanced;
            } else if (PREDEFINED_RULE_SETS[rawSelectedRules]) {
                selectedRules = PREDEFINED_RULE_SETS[rawSelectedRules];
            } else {
                try {
                    const parsed = JSON.parse(rawSelectedRules);
                    if (Array.isArray(parsed)) {
                        selectedRules = parsed;
                    } else {
                        return c.text('Invalid selectedRules: must be a preset name (minimal, balanced, comprehensive) or a JSON array', 400);
                    }
                } catch {
                    return c.text(`Invalid selectedRules: "${rawSelectedRules}" is not a valid preset name or JSON array. Valid presets: minimal, balanced, comprehensive`, 400);
                }
            }

            const includeAutoSelect = c.req.query('include_auto_select') !== 'false';
            const groupByCountry = parseBooleanFlag(c.req.query('group_by_country'));
            const customRules = parseJsonArray(c.req.query('customRules'));
            const lang = c.get('lang');

            const config = generateSubconverterConfig({
                selectedRules,
                customRules,
                lang,
                includeAutoSelect,
                groupByCountry
            });

            return c.text(config, 200, {
                'Content-Type': 'text/plain; charset=utf-8'
            });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/xray', async (c) => {
        const inputString = c.req.query('config');
        if (!inputString) {
            return c.text('Missing config parameter', 400);
        }

        const extraInput = c.req.query('extra');
        const userAgent = c.req.query('ua') || getRequestHeader(c.req, 'User-Agent') || DEFAULT_USER_AGENT;
        const selection = parseNodeSelection(c.req.query('selected'));

        // A selected subset of raw URI nodes cannot be filtered out of an
        // already-encoded blob; parse it through the same pipeline as /parse
        // so indexes match the preview, then emit only the chosen raw links.
        if (selection) {
            try {
                const builder = new ClashConfigBuilder(inputString, [], [], null, c.get('lang'), userAgent);
                builder.nodeOverrides = await loadNodeOverrides(services.overrides, c.req.query('overridesId'));
                builder.nodeSelection = selection;
                builder.extraInput = extraInput;
                let items = await builder.applyNodeOverrides(
                    await builder.parseInputItems(inputString, { allowProvider: false })
                );
                items = sortNodesBySequence(await builder.withExtraItems(items));
                items = builder.applyNodeSelection(items, 'back');
                const lines = items
                    .map(item => builder.rawLinks.get(item))
                    .filter(raw => typeof raw === 'string' && raw.trim() !== '');
                if (lines.length === 0) {
                    return c.text('No selected nodes', 400);
                }
                const responseHeaders = {};
                const userinfo = builder.getSubscriptionUserinfo();
                if (userinfo) {
                    responseHeaders['subscription-userinfo'] = userinfo;
                }
                return c.text(encodeBase64(lines.join('\n')), 200, responseHeaders);
            } catch (error) {
                return handleError(c, error, runtime.logger);
            }
        }

        const proxylist = inputString.split('\n');
        const finalProxyList = [];
        let subscriptionUserinfo;
        const headers = new Headers();
        headers.set('User-Agent', userAgent);

        for (const proxy of proxylist) {
            const trimmedProxy = proxy.trim();
            if (!trimmedProxy) continue;

            if (trimmedProxy.startsWith('http://') || trimmedProxy.startsWith('https://')) {
                try {
                    const { text, response } = await safeFetchText(trimmedProxy, { headers });
                    const fetchedUserinfo = response.headers.get('subscription-userinfo');
                    if (fetchedUserinfo && subscriptionUserinfo === undefined) {
                        subscriptionUserinfo = fetchedUserinfo;
                    }
                    let processed = tryDecodeSubscriptionLines(text, { decodeUriComponent: true });
                    if (!Array.isArray(processed)) processed = [processed];
                    finalProxyList.push(...processed.filter(item => typeof item === 'string' && item.trim() !== ''));
                } catch (e) {
                    runtime.logger.warn('Failed to fetch the proxy', e);
                }
            } else {
                let processed = tryDecodeSubscriptionLines(trimmedProxy);
                if (!Array.isArray(processed)) processed = [processed];
                finalProxyList.push(...processed.filter(item => typeof item === 'string' && item.trim() !== ''));
            }
        }

        // Xray output is a raw URI list; extra nodes are appended as URI lines.
        if (extraInput && extraInput.trim()) {
            let extraLines = tryDecodeSubscriptionLines(extraInput);
            if (!Array.isArray(extraLines)) extraLines = [extraLines];
            finalProxyList.push(...extraLines.filter(item => typeof item === 'string' && item.trim() !== ''));
        }

        const orderedProxyList = sortRawLinksBySequence(finalProxyList);
        const finalString = orderedProxyList.join('\n');
        if (!finalString) {
            return c.text('Missing config parameter', 400);
        }

        // Xray output is a raw URI list, so an override is a line swap by name.
        const nodeOverrides = await loadNodeOverrides(services.overrides, c.req.query('overridesId'));
        const withOverrides = nodeOverrides
            ? orderedProxyList.map(item => {
                const hash = item.lastIndexOf('#');
                if (hash === -1) return item;
                let tag = item.slice(hash + 1).trim();
                try {
                    tag = decodeURIComponent(tag);
                } catch (_) {
                    // Keep the raw fragment when it is not valid percent-encoding.
                }
                const replacement = !isUnsafeKey(tag) && Object.prototype.hasOwnProperty.call(nodeOverrides, tag)
                    ? nodeOverrides[tag]
                    : undefined;
                return replacement || item;
            }).join('\n')
            : finalString;

        const responseHeaders = {};
        if (subscriptionUserinfo) {
            responseHeaders['subscription-userinfo'] = subscriptionUserinfo;
        }

        return c.text(encodeBase64(withOverrides), 200, responseHeaders);
    });

    // POST keeps long subscription URLs out of the request line, which
    // Cloudflare rejects with 414 past its URI limit; GET stays for API callers.
    const shortenHandler = (readParams) => async (c) => {
        try {
            const { url, shortCode } = await readParams(c);
            if (!url) {
                return c.text('Missing URL parameter', 400);
            }
            if (isTooLong(url, MAX_SHORTEN_URL_LENGTH)) {
                return c.text('URL parameter is too long', 414);
            }
            let parsedUrl;
            try {
                parsedUrl = new URL(url);
            } catch {
                return c.text('Invalid URL parameter', 400);
            }
            const queryString = parsedUrl.search;

            const shortLinks = requireShortLinkService(services.shortLinks);
            const code = await shortLinks.createShortLink(queryString, shortCode);
            return c.text(code);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    };

    app.get('/shorten-v2', shortenHandler(async (c) => ({ url: c.req.query('url'), shortCode: c.req.query('shortCode') })));
    app.post('/shorten-v2', shortenHandler(async (c) => (await c.req.json().catch(() => null)) ?? {}));

    // Serving the config directly instead of redirecting keeps the long query
    // out of a Location header: a full node list pushes it past 16 KB, which is
    // the HTTP/2 header-list limit hyper/reqwest clients enforce, and they fail
    // the stream before they ever see the redirect target.
    const shortLinkHandler = (target) => async (c) => {
        try {
            const code = c.req.param('code');
            const shortLinks = requireShortLinkService(services.shortLinks);
            const originalParam = await shortLinks.resolveShortCode(code);
            if (!originalParam) return c.text('Short URL not found', 404);

            const url = new URL(c.req.url);
            url.pathname = `/${target}`;
            url.search = originalParam;
            const forwarded = new Request(url.toString(), {
                method: 'GET',
                headers: c.req.raw.headers
            });
            return await app.fetch(forwarded, c.env);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    };

    app.get('/s/:code', shortLinkHandler('surge'));
    app.get('/b/:code', shortLinkHandler('singbox'));
    app.get('/c/:code', shortLinkHandler('clash'));
    app.get('/x/:code', shortLinkHandler('xray'));

    app.post('/config', async (c) => {
        try {
            const body = await c.req.json().catch(() => null);
            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                return c.text('Invalid JSON payload', 400);
            }
            const storage = requireConfigStorage(services.configStorage);
            const configId = await storage.saveConfig(body.type, body.content);
            return c.text(configId);
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/resolve', async (c) => {
        try {
            const shortUrl = c.req.query('url');
            const t = c.get('t');
            if (!shortUrl) return c.text(t('missingUrl'), 400);

            let urlObj;
            try {
                urlObj = new URL(shortUrl);
            } catch {
                return c.text(t('invalidShortUrl'), 400);
            }
            const pathParts = urlObj.pathname.split('/');
            if (pathParts.length < 3) return c.text(t('invalidShortUrl'), 400);

            const prefix = pathParts[1];
            const shortCode = pathParts[2];
            if (!['b', 'c', 'x', 's'].includes(prefix)) return c.text(t('invalidShortUrl'), 400);

            const shortLinks = requireShortLinkService(services.shortLinks);
            const originalParam = await shortLinks.resolveShortCode(shortCode);
            if (!originalParam) return c.text(t('shortUrlNotFound'), 404);

            const mapping = { b: 'singbox', c: 'clash', x: 'xray', s: 'surge' };
            const originalUrl = `${urlObj.origin}/${mapping[prefix]}${originalParam}`;
            return c.json({ originalUrl });
        } catch (error) {
            return handleError(c, error, runtime.logger);
        }
    });

    app.get('/favicon.ico', async (c) => {
        if (!runtime.assetFetcher) {
            return c.notFound();
        }
        try {
            return await runtime.assetFetcher(c.req.raw);
        } catch (error) {
            runtime.logger.warn('Asset fetch failed', error);
            return c.notFound();
        }
    });

    const PUBLIC_ICONS = new Set([
        '/icons/singbox.png',
        '/icons/clash.png',
        '/icons/surge.png',
        '/icons/xray.png'
    ]);
    app.get('/icons/:file', async (c) => {
        if (!PUBLIC_ICONS.has(c.req.path) || !runtime.assetFetcher) {
            return c.notFound();
        }
        try {
            return await runtime.assetFetcher(c.req.raw);
        } catch (error) {
            runtime.logger.warn('Asset fetch failed', error);
            return c.notFound();
        }
    });

    return app;
}

export function parseSelectedRules(raw) {
    if (!raw) return [];

    // 首先检查是否是预设名称 (minimal, balanced, comprehensive)
    // 这确保向后兼容主分支的 API 行为
    if (typeof raw === 'string' && PREDEFINED_RULE_SETS[raw]) {
        return PREDEFINED_RULE_SETS[raw];
    }

    // 尝试解析为 JSON 数组
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        // 解析失败，回退到 minimal 预设
        console.warn(`Failed to parse selectedRules: ${raw}, falling back to minimal`);
        return PREDEFINED_RULE_SETS.minimal;
    }
}

function parseJsonArray(raw) {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function parseBooleanFlag(value) {
    return value === 'true' || value === true;
}

function parseSemverLike(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) {
        return null;
    }
    const match = trimmed.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
    if (!match) {
        return null;
    }
    return {
        major: Number(match[1]),
        minor: Number(match[2]),
        patch: match[3] ? Number(match[3]) : 0
    };
}

function isSingboxLegacyConfig(version) {
    if (!version || Number.isNaN(version.major) || Number.isNaN(version.minor)) {
        return false;
    }
    if (version.major !== 1) {
        return version.major < 1;
    }
    return version.minor < 12;
}

// 1.14 swaps rule-set download_detour for http_client, which older clients
// reject as an unknown field, so it needs its own config tier.
function isSingboxModernConfig(version) {
    if (!version || Number.isNaN(version.major) || Number.isNaN(version.minor)) {
        return false;
    }
    if (version.major !== 1) {
        return version.major > 1;
    }
    return version.minor >= 14;
}

function resolveSingboxConfigTier(version) {
    if (isSingboxLegacyConfig(version)) return '1.11';
    return isSingboxModernConfig(version) ? '1.14' : '1.12';
}

function resolveSingboxConfigVersion(requestedVersion, userAgent) {
    const normalizedRequested = typeof requestedVersion === 'string' ? requestedVersion.trim().toLowerCase() : '';
    if (normalizedRequested && normalizedRequested !== 'auto') {
        if (normalizedRequested === 'legacy') return '1.11';
        if (normalizedRequested === 'latest') return '1.14';
        const parsed = parseSemverLike(normalizedRequested);
        if (parsed) {
            return resolveSingboxConfigTier(parsed);
        }
    }

    if (typeof userAgent === 'string' && userAgent) {
        const uaMatch = userAgent.match(/sing-box\/(\d+\.\d+(?:\.\d+)?)/i) || userAgent.match(/sing-box\s+(\d+\.\d+(?:\.\d+)?)/i);
        const versionString = uaMatch?.[1];
        const parsed = versionString ? parseSemverLike(versionString) : null;
        if (parsed) {
            return resolveSingboxConfigTier(parsed);
        }
    }

    return '1.12';
}

function getRequestHeader(request, name) {
    if (!request || !name) {
        return undefined;
    }

    try {
        const value = request.header(name);
        if (value !== undefined) {
            return value;
        }
    } catch {
        // Fallback if HonoRequest.header cannot read from the raw request.
    }

    const headers = request.raw?.headers;
    if (!headers) {
        return undefined;
    }

    if (typeof headers.get === 'function') {
        return headers.get(name) ?? headers.get(name.toLowerCase()) ?? undefined;
    }

    if (typeof headers === 'object') {
        const lowerName = name.toLowerCase();
        const headerValue = headers[lowerName] ?? headers[name];
        if (Array.isArray(headerValue)) {
            return headerValue[0];
        }
        return headerValue;
    }

    return undefined;
}

function requireShortLinkService(service) {
    if (!service) {
        throw new MissingDependencyError('Short link functionality is unavailable');
    }
    return service;
}

function requireConfigStorage(service) {
    if (!service) {
        throw new MissingDependencyError('Config storage functionality is unavailable');
    }
    return service;
}

function requireOverrideService(service) {
    if (!service) {
        throw new MissingDependencyError('Node override functionality is unavailable');
    }
    return service;
}

// Loading overrides must never break a conversion: a stale or missing id just
// means the subscription is used as-is.
async function loadNodeOverrides(service, id) {
    if (!service || typeof id !== 'string' || id === '') {
        return null;
    }
    try {
        return await service.get(id);
    } catch {
        return null;
    }
}

function handleError(c, error, logger) {
    if (error instanceof ServiceError) {
        return c.text(error.message, error.status);
    }
    if (error instanceof SyntaxError) {
        return c.text('Invalid JSON payload', 400);
    }
    logger.error?.('Unhandled error', error);
    return c.text('Internal Server Error', 500);
}
