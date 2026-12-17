export const formLogicFn = (t) => {
    window.formData = function () {
        // Inline parseSurgeConfigInput to make it available in toString()
        const parseSurgeValue = (rawValue = '') => {
            const trimmed = rawValue.trim();
            if (trimmed === '') return '';
            const unquoted = trimmed.replace(/^"(.*)"$/, '$1');
            const lower = unquoted.toLowerCase();
            if (lower === 'true') return true;
            if (lower === 'false') return false;
            if (/^-?\d+(\.\d+)?$/.test(unquoted)) return Number(unquoted);
            return unquoted;
        };

        const convertSurgeIniToJson = (content) => {
            const lines = content.split(/\r?\n/);
            const config = {};
            let currentSection = null;
            const ensureObject = (key) => {
                if (!config[key]) config[key] = {};
                return config[key];
            };
            const ensureArray = (key) => {
                if (!config[key]) config[key] = [];
                return config[key];
            };
            for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line || line.startsWith(';') || line.startsWith('#')) continue;
                const sectionMatch = line.match(/^\[(.+)]$/);
                if (sectionMatch) {
                    currentSection = sectionMatch[1].trim();
                    continue;
                }
                if (!currentSection) continue;
                const sectionName = currentSection.toLowerCase();
                if (sectionName === 'general' || sectionName === 'replica') {
                    const equalsIndex = line.indexOf('=');
                    if (equalsIndex === -1) continue;
                    const key = line.slice(0, equalsIndex).trim();
                    const value = line.slice(equalsIndex + 1).trim();
                    if (!key) continue;
                    const target = ensureObject(sectionName);
                    target[key] = parseSurgeValue(value);
                } else if (sectionName === 'proxy') {
                    ensureArray('proxies').push(line);
                } else if (sectionName === 'proxy group') {
                    ensureArray('proxy-groups').push(line);
                } else if (sectionName === 'rule') {
                    ensureArray('rules').push(line);
                } else {
                    ensureArray(sectionName).push(line);
                }
            }
            if (!config.general && !config.replica && !config.proxies && !config['proxy-groups']) {
                throw new Error('Unable to parse Surge INI content');
            }
            return config;
        };

        const parseSurgeConfigInput = (content) => {
            const trimmed = content.trim();
            if (!trimmed) throw new Error('Config content is empty');
            try {
                return { configObject: JSON.parse(trimmed), convertedFromIni: false };
            } catch {
                const converted = convertSurgeIniToJson(content);
                return { configObject: converted, convertedFromIni: true };
            }
        };

        return {
            input: '',
            chainMode: false,
            chainInput: '',
            showAdvanced: false,
            activeTab: 'rules',
            rulesCollapsed: true,
            // Accordion states for each section (二级手风琴状态)
            accordionSections: {
                rules: true,        // 规则选择 - 默认展开
                customRules: false, // 自定义规则
                general: false,     // 通用设置
                baseConfig: false,  // 基础配置
                ua: false          // User Agent
            },
            selectedRules: [],
            selectedPredefinedRule: 'minimal',
            subconverterCopied: false,
            groupByCountry: false,
            includeAutoSelect: true,
            enableClashUI: false,
            externalController: '',
            externalUiDownloadUrl: '',
            configType: 'singbox',
            configEditor: '',
            savingConfig: false,
            currentConfigId: '',
            saveConfigText: '',
            savingConfigText: '',
            configContentRequiredText: '',
            configSaveFailedText: '',
            configValidationState: '',
            configValidationMessage: '',
            customUA: '',
            loading: false,
            generatedLinks: null,
            shortenedLinks: null,
            shortening: false,
            customShortCode: '',
            parsingUrl: false,
            parseDebounceTimer: null,
            parsingNodes: false,
            parsedNodes: null,
            updatingNodeTag: null,
            updateDraft: '',
            updateError: '',
            updatingNode: false,
            overrides: {},
            overridesBaseId: '',
            overridesDirty: false,
            extraNodes: [],
            addNodeOpen: false,
            addNodeDraft: '',
            addNodeError: '',
            addingNode: false,
            currentShortCode: '',
            continuing: false,
            // These will be populated from window.APP_TRANSLATIONS
            processingText: '',
            convertText: '',
            shortenLinksText: '',
            shorteningText: '',
            showFullLinksText: '',
            parseNodesText: '',
            parsingNodesText: '',
            generateText: '',
            allLinksCopied: false,
            qrOpen: false,
            qrLink: '',
            rawOpenIndex: null,
            selectedNodes: new Set(),
            selectedNodeCount: 0,
            selectedGroupCounts: {},
            nodeFilterOpen: false,
            nodeCountryFilter: '',
            nodeCountryGroups: [],
            nodeCountryMeta: {},

            init() {
                // Load translations
                if (window.APP_TRANSLATIONS) {
                    this.processingText = window.APP_TRANSLATIONS.processing;
                    this.convertText = window.APP_TRANSLATIONS.convert;
                    this.shortenLinksText = window.APP_TRANSLATIONS.shortenLinks;
                    this.shorteningText = window.APP_TRANSLATIONS.shortening;
                    this.showFullLinksText = window.APP_TRANSLATIONS.showFullLinks;
                    this.parseNodesText = window.APP_TRANSLATIONS.parseNodes;
                    this.parsingNodesText = window.APP_TRANSLATIONS.parsingNodes;
                    this.generateText = window.APP_TRANSLATIONS.generateConfig || window.APP_TRANSLATIONS.convert || '';
                    this.saveConfigText = window.APP_TRANSLATIONS.saveConfig;
                    this.savingConfigText = window.APP_TRANSLATIONS.savingConfig;
                    this.configContentRequiredText = window.APP_TRANSLATIONS.configContentRequired;
                    this.configSaveFailedText = window.APP_TRANSLATIONS.configSaveFailed;
                }

                // Load saved data
                this.input = localStorage.getItem('inputTextarea') || '';
                this.showAdvanced = localStorage.getItem('advancedToggle') === 'true';
                this.groupByCountry = localStorage.getItem('groupByCountry') === 'true';
                this.includeAutoSelect = localStorage.getItem('includeAutoSelect') !== 'false';
                this.enableClashUI = localStorage.getItem('enableClashUI') === 'true';
                this.externalController = localStorage.getItem('externalController') || '';
                this.externalUiDownloadUrl = localStorage.getItem('externalUiDownloadUrl') || '';
                this.customUA = localStorage.getItem('userAgent') || '';
                this.configEditor = localStorage.getItem('configEditor') || '';
                this.configType = localStorage.getItem('configType') || 'singbox';
                this.customShortCode = localStorage.getItem('customShortCode') || '';
                this.chainMode = localStorage.getItem('chainMode') === 'true';
                this.chainInput = localStorage.getItem('chainInput') || '';
                const initialUrlParams = new URLSearchParams(window.location.search);
                this.currentConfigId = initialUrlParams.get('configId') || '';

                // Load accordion states
                const savedAccordion = localStorage.getItem('accordionSections');
                if (savedAccordion) {
                    try {
                        this.accordionSections = JSON.parse(savedAccordion);
                    } catch (e) {
                        // If parsing fails, keep defaults
                    }
                }

                const draft = window.languageSwitchDraft?.ruleSelection;
                if (draft) {
                    this.selectedPredefinedRule = draft.selectedPredefinedRule;
                    this.selectedRules = draft.selectedRules;
                } else {
                    this.applyPredefinedRule();
                }

                // Watchers to save state
                this.$watch('input', val => {
                    localStorage.setItem('inputTextarea', val);
                    this.resetNodeSelection();
                    this.resetNodeFilters();
                    this.handleInputChange(val);
                });
                this.$watch('showAdvanced', val => localStorage.setItem('advancedToggle', val));
                this.$watch('groupByCountry', val => localStorage.setItem('groupByCountry', val));
                this.$watch('includeAutoSelect', val => localStorage.setItem('includeAutoSelect', val));
                this.$watch('enableClashUI', val => localStorage.setItem('enableClashUI', val));
                this.$watch('externalController', val => localStorage.setItem('externalController', val));
                this.$watch('externalUiDownloadUrl', val => localStorage.setItem('externalUiDownloadUrl', val));
                this.$watch('customUA', val => localStorage.setItem('userAgent', val));
                this.$watch('configEditor', val => {
                    localStorage.setItem('configEditor', val);
                    this.resetConfigValidation();
                });
                this.$watch('configType', val => {
                    localStorage.setItem('configType', val);
                    this.resetConfigValidation();
                });
                this.$watch('customShortCode', val => localStorage.setItem('customShortCode', val));
                this.$watch('chainMode', val => {
                    localStorage.setItem('chainMode', val);
                    this.resetNodeSelection();
                    this.resetNodeFilters();
                });
                this.$watch('chainInput', val => {
                    localStorage.setItem('chainInput', val);
                    this.resetNodeSelection();
                    this.resetNodeFilters();
                });
                this.$watch('accordionSections', val => localStorage.setItem('accordionSections', JSON.stringify(val)), { deep: true });
            },

            saveLanguageSwitchDraft(draft) {
                draft.ruleSelection = {
                    selectedPredefinedRule: this.selectedPredefinedRule,
                    selectedRules: this.selectedRules
                };
            },

            toggleAccordion(section) {
                this.accordionSections[section] = !this.accordionSections[section];
            },

            applyPredefinedRule() {
                if (this.selectedPredefinedRule === 'custom') return;

                // PREDEFINED_RULE_SETS will be injected globally
                const rules = window.PREDEFINED_RULE_SETS;
                if (rules && rules[this.selectedPredefinedRule]) {
                    this.selectedRules = rules[this.selectedPredefinedRule];
                }
            },

            selectPredefinedRule(name) {
                this.selectedPredefinedRule = name;
                if (name !== 'custom') {
                    this.applyPredefinedRule();
                }
            },

            cycleTab(direction) {
                const tabs = ['rules', 'custom', 'advanced'];
                const currentIndex = tabs.indexOf(this.activeTab);
                const nextIndex = (currentIndex + direction + tabs.length) % tabs.length;
                this.activeTab = tabs[nextIndex];
            },

            toggleRulesCollapsed() {
                this.rulesCollapsed = !this.rulesCollapsed;
            },

            toggleRawNode(index) {
                this.rawOpenIndex = this.rawOpenIndex === index ? null : index;
            },

            resetNodeSelection() {
                this.selectedNodes = new Set();
                this.selectedNodeCount = 0;
                this.selectedGroupCounts = {};
            },

            resetNodeFilters() {
                this.nodeFilterOpen = false;
                this.nodeCountryFilter = '';
                this.nodeCountryGroups = [];
                this.nodeCountryMeta = {};
            },

            getNodeGroupKey(index) {
                const code = this.parsedNodes?.[index]?.country;
                return typeof code === 'string' && code ? code : '__other__';
            },

            buildNodeCountryGroups() {
                const nodes = this.parsedNodes || [];
                const metaMap = this.nodeCountryMeta && typeof this.nodeCountryMeta === 'object'
                    ? this.nodeCountryMeta
                    : {};
                const counts = new Map();
                let otherCount = 0;
                for (const node of nodes) {
                    const code = typeof node?.country === 'string' && node.country ? node.country : null;
                    if (code) {
                        counts.set(code, (counts.get(code) || 0) + 1);
                    } else {
                        otherCount += 1;
                    }
                }
                const lang = typeof window.APP_LANG === 'string' ? window.APP_LANG.toLowerCase() : 'zh-cn';
                const useChinese = lang.startsWith('zh');
                const groups = Array.from(counts.entries()).map(([code, count]) => {
                    const meta = metaMap[code] || {};
                    const name = (useChinese ? (meta.zhName || meta.name) : (meta.name || meta.zhName)) || code;
                    const emoji = typeof meta.emoji === 'string' ? meta.emoji : '';
                    return { key: code, label: `${emoji} ${name}`.trim(), count };
                }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
                if (otherCount > 0) {
                    groups.push({
                        key: '__other__',
                        label: window.APP_TRANSLATIONS?.otherGroup || '其他',
                        count: otherCount
                    });
                }
                this.nodeCountryGroups = groups;
            },

            canFilterNodes() {
                return (this.parsedNodes?.length || 0) > 1;
            },

            toggleNodeFilterPanel() {
                if (!this.canFilterNodes()) return;
                this.nodeFilterOpen = !this.nodeFilterOpen;
            },

            setNodeCountryFilter(key) {
                this.nodeCountryFilter = typeof key === 'string' ? key : '';
                this.rawOpenIndex = null;
            },

            clearNodeFilter() {
                this.nodeCountryFilter = '';
                this.rawOpenIndex = null;
            },

            isNodeFilterActive() {
                return this.nodeCountryFilter !== '';
            },

            getVisibleNodeCount() {
                const total = this.parsedNodes?.length || 0;
                if (!this.nodeCountryFilter) return total;
                const group = (this.nodeCountryGroups || []).find(item => item.key === this.nodeCountryFilter);
                return group ? group.count : 0;
            },

            getNodeCountLabel() {
                const total = this.parsedNodes?.length || 0;
                if (!this.nodeCountryFilter) return String(total);
                return `${this.getVisibleNodeCount()} / ${total}`;
            },

            getActiveNodeFilterLabel() {
                if (!this.nodeCountryFilter) return '';
                const group = (this.nodeCountryGroups || []).find(item => item.key === this.nodeCountryFilter);
                return group ? group.label : '';
            },

            isNodeVisible(index) {
                if (!this.nodeCountryFilter) return true;
                return this.getNodeGroupKey(index) === this.nodeCountryFilter;
            },

            isNodeSelected(index) {
                return this.selectedNodes instanceof Set && this.selectedNodes.has(index);
            },

            hasNodeSelection() {
                return this.selectedNodeCount > 0 && (this.parsedNodes?.length || 0) > 1;
            },

            allNodesSelected() {
                const total = this.parsedNodes?.length || 0;
                if (total <= 1) return false;
                if (!this.nodeCountryFilter) {
                    return this.selectedNodeCount >= total;
                }
                const visible = this.getVisibleNodeCount();
                return visible > 0 && (this.selectedGroupCounts?.[this.nodeCountryFilter] || 0) >= visible;
            },

            toggleNodeSelection(index, event) {
                const target = event?.target;
                if (target && typeof target.closest === 'function' &&
                    target.closest('button, a, input, textarea, select, .raw-popover, .node-edit')) {
                    return;
                }
                const total = this.parsedNodes?.length || 0;
                if (total <= 1) return;
                if (!(this.selectedNodes instanceof Set)) {
                    this.selectedNodes = new Set();
                }
                const groupKey = this.getNodeGroupKey(index);
                const groupCounts = { ...(this.selectedGroupCounts || {}) };
                if (this.selectedNodes.has(index)) {
                    this.selectedNodes.delete(index);
                    const nextCount = (groupCounts[groupKey] || 1) - 1;
                    if (nextCount > 0) {
                        groupCounts[groupKey] = nextCount;
                    } else {
                        delete groupCounts[groupKey];
                    }
                } else {
                    this.selectedNodes.add(index);
                    groupCounts[groupKey] = (groupCounts[groupKey] || 0) + 1;
                }
                this.selectedGroupCounts = groupCounts;
                this.selectedNodeCount = this.selectedNodes.size;
            },

            toggleSelectAllNodes() {
                const total = this.parsedNodes?.length || 0;
                if (total <= 1) return;
                if (!this.nodeCountryFilter) {
                    if (this.selectedNodeCount >= total) {
                        this.resetNodeSelection();
                        return;
                    }
                    const next = new Set();
                    const counts = {};
                    for (let index = 0; index < total; index += 1) {
                        next.add(index);
                        const key = this.getNodeGroupKey(index);
                        counts[key] = (counts[key] || 0) + 1;
                    }
                    this.selectedNodes = next;
                    this.selectedGroupCounts = counts;
                    this.selectedNodeCount = total;
                    return;
                }
                const filterKey = this.nodeCountryFilter;
                const next = new Set(this.selectedNodes instanceof Set ? this.selectedNodes : []);
                const counts = { ...(this.selectedGroupCounts || {}) };
                if (this.allNodesSelected()) {
                    for (let index = 0; index < total; index += 1) {
                        if (this.getNodeGroupKey(index) === filterKey) {
                            next.delete(index);
                        }
                    }
                    delete counts[filterKey];
                } else {
                    let added = 0;
                    for (let index = 0; index < total; index += 1) {
                        if (this.getNodeGroupKey(index) === filterKey && !next.has(index)) {
                            next.add(index);
                            added += 1;
                        }
                    }
                    counts[filterKey] = (counts[filterKey] || 0) + added;
                }
                this.selectedNodes = next;
                this.selectedGroupCounts = counts;
                this.selectedNodeCount = next.size;
            },

            buildNodeSelectionParam() {
                const nodes = this.parsedNodes || [];
                const total = nodes.length;
                if (total <= 1 || this.selectedNodeCount <= 0 || this.selectedNodeCount >= total) {
                    return '';
                }
                const frontSelected = [];
                const backSelected = [];
                let frontTotal = 0;
                let backTotal = 0;
                for (let index = 0; index < total; index += 1) {
                    const isFront = nodes[index]?.role === 'front';
                    const localIndex = isFront ? frontTotal++ : backTotal++;
                    if (this.isNodeSelected(index)) {
                        (isFront ? frontSelected : backSelected).push(localIndex);
                    }
                }
                const encodeBitset = (indexes, count) => {
                    if (count === 0) return null;
                    if (indexes.length === 0) return '';
                    const bytes = new Uint8Array(Math.ceil(count / 8));
                    indexes.forEach((i) => {
                        bytes[i >> 3] |= 1 << (i & 7);
                    });
                    let binary = '';
                    for (let i = 0; i < bytes.length; i += 1) {
                        binary += String.fromCharCode(bytes[i]);
                    }
                    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
                };
                const parts = [];
                if (frontTotal > 0) parts.push(`f:${encodeBitset(frontSelected, frontTotal) ?? ''}`);
                if (backTotal > 0) parts.push(`b:${encodeBitset(backSelected, backTotal) ?? ''}`);
                return parts.join(';');
            },

            getPresetLabel() {
                const tr = window.APP_TRANSLATIONS || {};
                const labels = {
                    minimal: tr.minimal,
                    balanced: tr.balanced,
                    comprehensive: tr.comprehensive,
                    custom: tr.custom
                };
                return labels[this.selectedPredefinedRule] || this.selectedPredefinedRule;
            },

            getPresetNoteText() {
                const tr = window.APP_TRANSLATIONS || {};
                return `${tr.presetPrefix || ''}${this.getPresetLabel()}`;
            },

            getRulesCountText() {
                const tr = window.APP_TRANSLATIONS || {};
                return `${this.selectedRules.length} ${tr.rulesEnabled || ''}`.trim();
            },

            getSummaryRuleText() {
                const tr = window.APP_TRANSLATIONS || {};
                return `${this.getPresetLabel()} · ${this.selectedRules.length} ${tr.ruleUnit || ''}`.trim();
            },

            getInputStatusText() {
                const tr = window.APP_TRANSLATIONS || {};
                const count = (this.input || '').split('\n').filter(line => line.trim()).length;
                return count > 0 ? `${count} ${tr.linesUnit || ''}`.trim() : (tr.waitingInput || '');
            },

            copyAllLinks() {
                const links = this.shortenedLinks || this.generatedLinks;
                if (!links) return;
                const text = ['xray', 'singbox', 'clash', 'surge'].map(key => links[key]).filter(Boolean).join('\n');
                navigator.clipboard.writeText(text).then(() => {
                    this.allLinksCopied = true;
                    setTimeout(() => { this.allLinksCopied = false; }, 1600);
                }).catch(() => {});
            },

            openQr(key) {
                const links = this.shortenedLinks || this.generatedLinks;
                const link = links && links[key];
                if (!link) return;
                this.qrLink = link;
                this.qrOpen = true;
                this.$nextTick(() => {
                    const container = document.getElementById('qr-container');
                    if (!container) return;
                    container.innerHTML = '';
                    if (typeof window.qrcode === 'function') {
                        try {
                            const qr = window.qrcode(0, 'M');
                            qr.addData(link);
                            qr.make();
                            container.innerHTML = qr.createSvgTag({ cellSize: 5, margin: 4 });
                            return;
                        } catch (error) {
                            console.warn('Failed to render QR code:', error);
                        }
                    }
                    container.textContent = link;
                });
            },

            closeQr() {
                this.qrOpen = false;
            },

            getSubconverterUrl() {
                const origin = window.location.origin;
                const params = new URLSearchParams();

                // Use preset name directly if a predefined rule set is selected
                if (this.selectedPredefinedRule && this.selectedPredefinedRule !== 'custom') {
                    params.append('selectedRules', this.selectedPredefinedRule);
                } else if (this.selectedPredefinedRule === 'custom') {
                    params.append('selectedRules', JSON.stringify(this.selectedRules));
                }

                // Include customRules when available (best-effort; may make URL long)
                try {
                    const customRulesInput = document.querySelector('input[name="customRules"]');
                    const customRules = customRulesInput && customRulesInput.value ? JSON.parse(customRulesInput.value) : [];
                    if (Array.isArray(customRules) && customRules.length > 0) {
                        params.append('customRules', JSON.stringify(customRules));
                    }
                } catch { }

                if (!this.includeAutoSelect) {
                    params.append('include_auto_select', 'false');
                }

                if (this.groupByCountry) {
                    params.append('group_by_country', 'true');
                }

                // Include lang parameter so subconverter gets correct group names
                const appLang = window.APP_LANG || 'zh-CN';
                if (appLang !== 'zh-CN') {
                    params.append('lang', appLang);
                }

                const queryString = params.toString();
                return origin + '/subconverter' + (queryString ? '?' + queryString : '');
            },

            copySubconverterUrl() {
                const url = this.getSubconverterUrl();
                navigator.clipboard.writeText(url).then(() => {
                    this.subconverterCopied = true;
                    setTimeout(() => this.subconverterCopied = false, 2000);
                }).catch(() => {});
            },

            resetConfigValidation() {
                this.configValidationState = '';
                this.configValidationMessage = '';
            },

            async saveBaseConfig() {
                const content = (this.configEditor || '').trim();
                if (!content) {
                    alert(this.configContentRequiredText || window.APP_TRANSLATIONS.configContentRequired);
                    return;
                }

                let payloadContent = this.configEditor;
                if (this.configType === 'surge') {
                    try {
                        const { configObject } = parseSurgeConfigInput(this.configEditor);
                        payloadContent = JSON.stringify(configObject);
                    } catch (parseError) {
                        const prefix = window.APP_TRANSLATIONS.configValidationError || 'Config validation error:';
                        alert(`${prefix} ${parseError?.message || ''}`.trim());
                        return;
                    }
                }

                this.savingConfig = true;
                try {
                    const response = await fetch('/config', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            type: this.configType,
                            content: payloadContent
                        })
                    });
                    const responseText = await response.text();
                    if (!response.ok) {
                        throw new Error(responseText || response.statusText || 'Request failed');
                    }
                    const configId = responseText.trim();
                    if (!configId) {
                        throw new Error('Missing config ID');
                    }
                    this.currentConfigId = configId;
                    this.updateConfigIdInUrl(configId);

                    const successMessage = window.APP_TRANSLATIONS.saveConfigSuccess || 'Configuration saved successfully!';
                    alert(`${successMessage}\nID: ${configId}`);
                } catch (error) {
                    console.error('Failed to save base config:', error);
                    const errorPrefix = this.configSaveFailedText || window.APP_TRANSLATIONS.configSaveFailed || 'Failed to save configuration';
                    alert(`${errorPrefix}: ${error?.message || 'Unknown error'}`);
                } finally {
                    this.savingConfig = false;
                }
            },

            validateBaseConfig() {
                const content = (this.configEditor || '').trim();
                if (!content) {
                    this.configValidationState = 'error';
                    this.configValidationMessage = this.configContentRequiredText || window.APP_TRANSLATIONS.configContentRequired;
                    return;
                }

                try {
                    if (this.configType === 'clash') {
                        if (!window.jsyaml || !window.jsyaml.load) {
                            throw new Error(window.APP_TRANSLATIONS.parserUnavailable || 'Parser unavailable. Please refresh and try again.');
                        }
                        window.jsyaml.load(content);
                        this.configValidationState = 'success';
                        this.configValidationMessage =
                            window.APP_TRANSLATIONS.validYamlConfig || 'YAML config is valid';
                    } else if (this.configType === 'surge') {
                        parseSurgeConfigInput(this.configEditor);
                        this.configValidationState = 'success';
                        this.configValidationMessage =
                            window.APP_TRANSLATIONS.validJsonConfig || 'JSON config is valid';
                    } else {
                        JSON.parse(content);
                        this.configValidationState = 'success';
                        this.configValidationMessage =
                            window.APP_TRANSLATIONS.validJsonConfig || 'JSON config is valid';
                    }
                } catch (error) {
                    this.configValidationState = 'error';
                    const prefix = window.APP_TRANSLATIONS.configValidationError || 'Config validation error: ';
                    this.configValidationMessage = `${prefix}${error?.message || ''}`;
                }
            },

            clearBaseConfig() {
                if (confirm(window.APP_TRANSLATIONS.confirmClearConfig)) {
                    this.configEditor = '';
                    localStorage.removeItem('configEditor');
                    this.currentConfigId = '';
                    this.updateConfigIdInUrl(null);
                }
            },

            clearAll() {
                if (confirm(window.APP_TRANSLATIONS.confirmClearAll)) {
                    this.input = '';
                    this.chainInput = '';
                    this.parsedNodes = null;
                    this.resetNodeSelection();
                    this.resetNodeFilters();
                    this.overrides = {};
                    this.overridesBaseId = '';
                    this.overridesDirty = false;
                    this.extraNodes = [];
                    this.currentShortCode = '';
                    this.generatedLinks = null;
                    this.shortenedLinks = null;
                    this.customShortCode = '';
                    // Also clear from localStorage
                    localStorage.removeItem('customShortCode');
                }
            },

            updateConfigIdInUrl(configId) {
                const url = new URL(window.location.href);
                if (configId) {
                    url.searchParams.set('configId', configId);
                } else {
                    url.searchParams.delete('configId');
                }
                window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
            },

            async resolveShortLinkUrl(text) {
                const value = typeof text === 'string' ? text.trim() : '';
                if (!value || !this.isSubscriptionUrl(value)) {
                    return null;
                }
                try {
                    const url = new URL(value);
                    const shortMatch = url.pathname.match(/^\/([bcxs])\/([a-zA-Z0-9_-]+)$/);
                    if (!shortMatch) return null;
                    const response = await fetch(`/resolve?url=${encodeURIComponent(value)}`);
                    if (!response.ok) throw new Error(await response.text());
                    const data = await response.json();
                    return data.originalUrl ? new URL(data.originalUrl) : null;
                } catch (error) {
                    console.warn('Failed to resolve short link:', error);
                    throw error;
                }
            },

            async fetchOverrides(id) {
                if (!id) return {};
                try {
                    const response = await fetch(`/overrides/${encodeURIComponent(id)}`);
                    if (!response.ok) return {};
                    const data = await response.json();
                    return data?.overrides && typeof data.overrides === 'object' ? data.overrides : {};
                } catch (error) {
                    console.warn('Failed to load node overrides:', error);
                    return {};
                }
            },

            async loadShortLinkState(text) {
                const value = typeof text === 'string' ? text.trim() : '';
                let code = '';
                try {
                    const parsed = new URL(value);
                    const match = parsed.pathname.match(/^\/([bcxs])\/([a-zA-Z0-9_-]+)$/);
                    if (match) code = match[2];
                } catch {
                    // Not a URL: leave the current short code untouched.
                }
                this.currentShortCode = code;

                const resolved = await this.resolveShortLinkUrl(text);
                if (!resolved) return null;
                const overridesId = resolved.searchParams.get('overridesId');
                if (overridesId) {
                    this.overridesBaseId = overridesId;
                    // Local edits win: only hydrate from KV when the user has
                    // not already replaced anything in this session.
                    if (!this.overridesDirty && Object.keys(this.overrides).length === 0) {
                        this.overrides = await this.fetchOverrides(overridesId);
                    }
                }
                return resolved;
            },

            startAddNode() {
                this.addNodeOpen = true;
                this.addNodeDraft = '';
                this.addNodeError = '';
            },

            cancelAddNode() {
                this.addNodeOpen = false;
                this.addNodeDraft = '';
                this.addNodeError = '';
            },

            async confirmAddNode() {
                const draft = this.addNodeDraft.trim();
                const tr = window.APP_TRANSLATIONS || {};
                if (!draft) {
                    this.addNodeError = tr.addNodeEmpty || '请输入节点链接';
                    return;
                }

                this.addingNode = true;
                this.addNodeError = '';
                try {
                    const res = await fetch('/parse', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ config: draft })
                    });
                    if (!res.ok) {
                        throw new Error(await res.text());
                    }
                    const data = await res.json();
                    const parsed = Array.isArray(data?.proxies) ? data.proxies : [];
                    if (parsed.length === 0) {
                        this.addNodeError = tr.addNodeInvalid || '未解析到有效节点';
                        return;
                    }
                    this.extraNodes = [...this.extraNodes, draft];
                    this.cancelAddNode();
                    await this.parseNodes();
                } catch (error) {
                    console.error('Failed to add node:', error);
                    this.addNodeError = tr.addNodeInvalid || '未解析到有效节点';
                } finally {
                    this.addingNode = false;
                }
            },

            async continueWithCurrentLink() {
                const tr = window.APP_TRANSLATIONS || {};
                if (!this.currentShortCode || this.extraNodes.length === 0) {
                    return;
                }
                if (!confirm(tr.continueConfirm || '原节点列表将被替换，无法撤销，继续？')) {
                    return;
                }

                this.continuing = true;
                try {
                    const resolved = await this.resolveShortLinkUrl(this.input.trim());
                    if (!resolved) {
                        throw new Error('Current input is not a short link');
                    }
                    const params = new URLSearchParams(resolved.search);
                    const existingExtra = params.get('extra') || '';
                    const mergedExtra = [existingExtra, this.extraNodes.join('\n')].filter(Boolean).join('\n');
                    params.set('extra', mergedExtra);

                    const res = await fetch('/shorten-v2', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            url: `${window.location.origin}/clash?${params.toString()}`,
                            shortCode: this.currentShortCode
                        })
                    });
                    if (!res.ok) {
                        throw new Error(await res.text());
                    }

                    this.extraNodes = [];
                    await this.parseNodes();
                    alert(tr.continueSuccess || '已更新当前链接');
                } catch (error) {
                    console.error('Failed to update the current short link:', error);
                    alert(tr.continueFailed || '更新失败');
                } finally {
                    this.continuing = false;
                }
            },

            async submitForm() {
                this.loading = true;
                this.shortenedLinks = null; // Reset shortened links when generating new links
                try {
                    // Get custom rules from the child component via the hidden input
                    const customRulesInput = document.querySelector('input[name="customRules"]');
                    const customRules = customRulesInput && customRulesInput.value ? JSON.parse(customRulesInput.value) : [];

                    const origin = window.location.origin;
                    const sourceText = (this.chainMode ? this.chainInput : this.input).trim();
                    const resolvedShortLink = await this.loadShortLinkState(sourceText);
                    const params = resolvedShortLink
                        ? new URLSearchParams(resolvedShortLink.search)
                        : new URLSearchParams();
                    const importedOverridesId = params.get('overridesId');

                    // Chain mode swaps the boxes: `config` carries the back node
                    // and `chain` carries the front node. For a pasted short link,
                    // retain all of its parameters without replacing the textarea.
                    if (this.chainMode) {
                        params.set('config', this.chainInput);
                        params.set('chain', this.input);
                    } else if (!resolvedShortLink) {
                        params.set('config', this.input);
                    }

                    if (!resolvedShortLink) {
                        params.set('ua', this.customUA);
                        params.set('selectedRules', JSON.stringify(this.selectedRules));
                        params.set('customRules', JSON.stringify(customRules));
                        if (this.groupByCountry) params.set('group_by_country', 'true');
                        if (!this.includeAutoSelect) params.set('include_auto_select', 'false');
                        if (this.enableClashUI) params.set('enable_clash_ui', 'true');
                        if (this.externalController) params.set('external_controller', this.externalController);
                        if (this.externalUiDownloadUrl) params.set('external_ui_download_url', this.externalUiDownloadUrl);

                        const urlParams = new URLSearchParams(window.location.search);
                        const configId = this.currentConfigId || urlParams.get('configId');
                        if (configId) params.set('configId', configId);
                    }

                    // Overrides live in KV so short links carry only an id.
                    // A short link's existing override table is already loaded
                    // into this.overrides; write a merged table only after a user
                    // edits or clears a node, otherwise keep its original id.
                    if (this.overridesDirty && Object.keys(this.overrides).length > 0) {
                        try {
                            const overrideRes = await fetch(`${origin}/overrides`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    overrides: this.overrides,
                                    baseId: this.overridesBaseId || importedOverridesId || undefined
                                })
                            });
                            if (overrideRes.ok) {
                                const overrideId = (await overrideRes.text()).trim();
                                if (overrideId) params.set('overridesId', overrideId);
                            }
                        } catch (error) {
                            console.error('Failed to store node overrides:', error);
                        }
                    } else if (importedOverridesId) {
                        params.set('overridesId', importedOverridesId);
                    }

                    if (this.extraNodes.length > 0) {
                        // Keep whatever the short link already carried.
                        const existingExtra = params.get('extra') || '';
                        const mergedExtra = [existingExtra, this.extraNodes.join('\n')].filter(Boolean).join('\n');
                        params.set('extra', mergedExtra);
                    }

                    const selectionParam = this.buildNodeSelectionParam();
                    if (selectionParam) {
                        params.set('selected', selectionParam);
                    } else {
                        params.delete('selected');
                    }

                    const finalQueryString = params.toString();                    this.generatedLinks = {
                        xray: origin + '/xray?' + finalQueryString,
                        singbox: origin + '/singbox?' + finalQueryString,
                        clash: origin + '/clash?' + finalQueryString,
                        surge: origin + '/surge?' + finalQueryString
                    };

                    // Hand back short links directly; a KV outage falls back to
                    // the long links already shown in the result panel.
                    await this.shortenLinks(true);

                    // Scroll to results on narrow screens; on desktop the output panel is already beside the form.
                    setTimeout(() => {
                        const resultsDiv = document.getElementById('output-panel');
                        if (resultsDiv && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 820px)').matches) {
                            resultsDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                    }, 100);

                } catch (error) {
                    console.error('Error generating links:', error);
                    alert(window.APP_TRANSLATIONS.errorGeneratingLinks);
                } finally {
                    this.loading = false;
                }
            },

            async parseNodes() {
                const source = (this.chainMode ? this.chainInput : this.input).trim();
                if (!source) {
                    alert(window.APP_TRANSLATIONS.noInputForParse || '请先输入节点');
                    return;
                }

                this.parsingNodes = true;
                try {
                    const resolved = await this.loadShortLinkState(source);
                    const parseSource = resolved?.searchParams.get('config') || source;
                    const parseChain = this.chainMode
                        ? (await this.resolveShortLinkUrl(this.input.trim()))?.searchParams.get('chain') || this.input.trim()
                        : undefined;
                    // loadShortLinkState already hydrated this.overrides from the
                    // short link's table, so the current object is authoritative.
                    const resolvedOverrides = this.overrides;
                    // A short link can carry its own extra nodes; merge them with
                    // the ones added in this session instead of dropping either.
                    const linkExtra = resolved?.searchParams.get('extra') || '';
                    const localExtra = this.extraNodes.join('\n');
                    const combinedExtra = [linkExtra, localExtra].filter(Boolean).join('\n');
                    const res = await fetch('/parse', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            config: parseSource,
                            chain: parseChain,
                            ua: this.customUA,
                            extra: combinedExtra || undefined,
                            overrides: Object.keys(resolvedOverrides || {}).length > 0
                                ? resolvedOverrides
                                : undefined,
                            includeRaw: true
                        })
                    });
                    if (!res.ok) {
                        throw new Error(await res.text());
                    }
                    const data = await res.json();
                    this.parsedNodes = Array.isArray(data?.proxies) ? data.proxies : [];
                    this.nodeCountryMeta = data?.countries && typeof data.countries === 'object' && !Array.isArray(data.countries)
                        ? data.countries
                        : {};
                    this.nodeCountryFilter = '';
                    this.nodeFilterOpen = false;
                    this.rawOpenIndex = null;
                    this.resetNodeSelection();
                    this.buildNodeCountryGroups();
                    this.$nextTick(() => {
                        const section = document.getElementById('node-preview');
                        if (section) {
                            section.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                    });
                } catch (error) {
                    console.error('Failed to parse nodes:', error);
                    alert(window.APP_TRANSLATIONS.parseNodesFailed || '解析失败');
                } finally {
                    this.parsingNodes = false;
                }
            },

            startUpdateNode(node) {
                this.updatingNodeTag = node.tag;
                this.updateDraft = '';
                this.updateError = '';
            },

            cancelUpdateNode() {
                this.updatingNodeTag = null;
                this.updateDraft = '';
                this.updateError = '';
            },

            async confirmUpdateNode(node) {
                const draft = this.updateDraft.trim();
                const tr = window.APP_TRANSLATIONS || {};
                if (!draft) {
                    this.updateError = tr.updateNodeEmpty || '请粘贴新链接';
                    return;
                }

                this.updatingNode = true;
                this.updateError = '';
                try {
                    const res = await fetch('/parse', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ config: draft })
                    });
                    if (!res.ok) {
                        throw new Error(await res.text());
                    }
                    const data = await res.json();
                    const parsed = Array.isArray(data?.proxies) ? data.proxies : [];

                    if (parsed.length !== 1) {
                        this.updateError = tr.updateNodeSingleOnly || '一次只能替换一个节点';
                        return;
                    }
                    if (parsed[0].type !== node.type) {
                        this.updateError = `${tr.updateNodeTypeMismatch || '类型不匹配，需要'} ${node.type}`;
                        return;
                    }

                    if (node.line == null || node.line === undefined) {
                        // Subscription / YAML / Base64 input has no line that
                        // maps to one node, so remember the replacement by name
                        // and let the builder apply it after parsing.
                        this.overrides = { ...this.overrides, [node.tag]: draft };
                        this.overridesDirty = true;
                        const index = (this.parsedNodes || []).findIndex(n => n.tag === node.tag && n.role === node.role);
                        if (index >= 0) {
                            const next = [...this.parsedNodes];
                            next[index] = {
                                ...next[index],
                                type: parsed[0].type,
                                server: parsed[0].server,
                                port: parsed[0].port,
                                udp: parsed[0].udp,
                                raw: draft
                            };
                            this.parsedNodes = next;
                        }
                        this.cancelUpdateNode();
                        return;
                    }

                    const source = node.role === 'front' ? this.input : (this.chainMode ? this.chainInput : this.input);
                    const lines = source.split('\n');
                    if (node.line >= lines.length) {
                        this.updateError = tr.updateNodeNoLine || '无法定位原始行，请手动修改输入源';
                        return;
                    }

                    lines[node.line] = draft;
                    const joined = lines.join('\n');
                    if (node.role === 'front' || !this.chainMode) {
                        this.input = joined;
                    } else {
                        this.chainInput = joined;
                    }

                    this.cancelUpdateNode();
                    await this.parseNodes();
                } catch (error) {
                    console.error('Failed to update node:', error);
                    this.updateError = tr.updateNodeFailed || '更新失败';
                } finally {
                    this.updatingNode = false;
                }
            },

            async clearOverride(tag) {
                if (!Object.prototype.hasOwnProperty.call(this.overrides, tag)) {
                    return;
                }
                const next = { ...this.overrides };
                delete next[tag];
                this.overrides = next;
                this.overridesDirty = true;
                await this.parseNodes();
            },

            async shortenLinks(silent = false) {
                // Check if links are already shortened
                if (this.shortenedLinks) {
                    if (!silent) alert(window.APP_TRANSLATIONS.alreadyShortened);
                    return;
                }

                if (!this.generatedLinks) {
                    return;
                }

                this.shortening = true;
                try {
                    const origin = window.location.origin;
                    const shortened = {};

                    // Use custom short code if provided, otherwise let backend generate it once
                    let shortCode = this.customShortCode.trim();
                    let isFirstRequest = true;

                    // Shorten each link type
                    for (const [type, url] of Object.entries(this.generatedLinks)) {
                        try {
                            // First request: custom code or backend-generated; later ones reuse it
                            const response = await fetch(`${origin}/shorten-v2`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(shortCode ? { url, shortCode } : { url })
                            });
                            if (!response.ok) {
                                throw new Error(`Failed to shorten ${type} link`);
                            }
                            const returnedCode = await response.text();

                            // If this is the first request and no custom code was provided,
                            // use the backend-generated code for all subsequent requests
                            if (isFirstRequest && !shortCode) {
                                shortCode = returnedCode;
                            }
                            isFirstRequest = false;

                            // Map types to their corresponding path prefixes
                            const prefixMap = {
                                xray: 'x',
                                singbox: 'b',
                                clash: 'c',
                                surge: 's'
                            };

                            shortened[type] = `${origin}/${prefixMap[type]}/${returnedCode}`;
                        } catch (error) {
                            console.error(`Error shortening ${type} link:`, error);
                            throw error;
                        }
                    }

                    this.shortenedLinks = shortened;
                } catch (error) {
                    console.error('Error shortening links:', error);
                    if (!silent) alert(window.APP_TRANSLATIONS.shortenFailed);
                } finally {
                    this.shortening = false;
                }
            },

            // Handle input change with debounce
            handleInputChange(val) {
                // Clear previous timer
                if (this.parseDebounceTimer) {
                    clearTimeout(this.parseDebounceTimer);
                }

                // If input is empty, don't try to parse
                if (!val || !val.trim()) {
                    return;
                }

                // Debounce for 500ms
                this.parseDebounceTimer = setTimeout(() => {
                    this.tryParseSubscriptionUrl(val.trim());
                }, 500);
            },

            // Short links are intentionally kept in the textarea. They are
            // resolved only by parseNodes() or submitForm().
            isShortLink(text) {
                if (typeof text !== 'string') return false;
                try {
                    const url = new URL(text.trim());
                    return /^\/[bcxs]\/[a-zA-Z0-9_-]+$/.test(url.pathname);
                } catch {
                    return false;
                }
            },

            // Check if input looks like a subscription URL
            isSubscriptionUrl(text) {
                // Check if it's a single line URL (not multiple lines)
                if (text.includes('\n')) {
                    return false;
                }

                try {
                    const url = new URL(text);
                    // Check if it matches our short link pattern: /[bcxs]/[code]
                    const pathMatch = url.pathname.match(/^\/([bcxs])\/([a-zA-Z0-9_-]+)$/);
                    if (pathMatch) {
                        return true;
                    }

                    // Check if it's a full subscription URL with query params
                    const fullMatch = url.pathname.match(/^\/(singbox|clash|xray|surge)$/);
                    if (fullMatch && url.search) {
                        return true;
                    }

                    return false;
                } catch {
                    return false;
                }
            },

            // Try to parse subscription URL
            async tryParseSubscriptionUrl(text) {
                if (this.isShortLink(text) || !this.isSubscriptionUrl(text)) {
                    return;
                }

                this.parsingUrl = true;
                try {
                    let urlToParse;

                    try {
                        urlToParse = new URL(text);
                    } catch {
                        return;
                    }

                    // Check if it's a short link
                    const shortMatch = urlToParse.pathname.match(/^\/([bcxs])\/([a-zA-Z0-9_-]+)$/);

                    if (shortMatch) {
                        // It's a short link, resolve it first
                        const response = await fetch(`/resolve?url=${encodeURIComponent(text)}`);
                        if (!response.ok) {
                            console.warn('Failed to resolve short URL');
                            return;
                        }

                        const data = await response.json();
                        if (!data.originalUrl) {
                            console.warn('No original URL returned');
                            return;
                        }

                        urlToParse = new URL(data.originalUrl);
                    }

                    // Now parse the full URL and populate form
                    this.populateFormFromUrl(urlToParse);

                    // Show a success message
                    const message = window.APP_TRANSLATIONS?.urlParsedSuccess || '已成功解析订阅链接配置';
                    console.log(message);

                } catch (error) {
                    console.error('Error parsing subscription URL:', error);
                } finally {
                    this.parsingUrl = false;
                }
            },

            // Populate form fields from parsed URL
            populateFormFromUrl(url) {
                const params = new URLSearchParams(url.search);

                // Extract config (the original subscription URLs)
                const config = params.get('config');
                if (config) {
                    this.input = config;
                }

                // Chain mode swaps the two boxes: `chain` holds the front node
                // and `config` the back node that actually gets converted.
                const chain = params.get('chain');
                if (chain) {
                    this.chainMode = true;
                    this.chainInput = config || '';
                    this.input = chain;
                }

                // Extract selectedRules
                const selectedRules = params.get('selectedRules');
                if (selectedRules) {
                    try {
                        const parsed = JSON.parse(selectedRules);
                        if (Array.isArray(parsed)) {
                            this.selectedRules = parsed;
                            this.selectedPredefinedRule = 'custom';
                        }
                    } catch (e) {
                        console.warn('Failed to parse selectedRules:', e);
                    }
                }

                // Extract customRules
                const customRules = params.get('customRules');
                if (customRules) {
                    try {
                        const parsed = JSON.parse(customRules);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                            // Dispatch custom event for CustomRules component to listen
                            window.dispatchEvent(new CustomEvent('restore-custom-rules', {
                                detail: { rules: parsed }
                            }));
                        }
                    } catch (e) {
                        console.warn('Failed to parse customRules:', e);
                    }
                }

                // Extract other parameters
                this.groupByCountry = params.get('group_by_country') === 'true';
                this.includeAutoSelect = params.get('include_auto_select') !== 'false';
                this.enableClashUI = params.get('enable_clash_ui') === 'true';

                const externalController = params.get('external_controller');
                if (externalController) {
                    this.externalController = externalController;
                }

                const externalUiDownloadUrl = params.get('external_ui_download_url');
                if (externalUiDownloadUrl) {
                    this.externalUiDownloadUrl = externalUiDownloadUrl;
                }

                const ua = params.get('ua');
                if (ua) {
                    this.customUA = ua;
                }

                const configId = params.get('configId');
                if (configId) {
                    this.currentConfigId = configId;
                    this.updateConfigIdInUrl(configId);
                }

                // Expand advanced options if any advanced settings are present
                if (customRules || this.groupByCountry || this.enableClashUI ||
                    externalController || externalUiDownloadUrl || ua || configId) {
                    this.activeTab = 'advanced';
                }
                if (selectedRules || customRules || this.groupByCountry || this.enableClashUI ||
                    externalController || externalUiDownloadUrl || ua || configId) {
                    this.showAdvanced = true;
                }
            }
        }
    }
};
