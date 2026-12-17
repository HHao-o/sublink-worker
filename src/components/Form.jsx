/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */
import { PREDEFINED_RULE_SETS, UNIFIED_RULES } from '../config/index.js';
import { CustomRules } from './CustomRules.jsx';
import { formLogicFn } from './formLogic.js';

const OUTPUT_FIELDS = [
  { key: 'singbox', code: 'Sing-Box', icon: '/icons/singbox.png', meta: 'JSON · 1.12+' },
  { key: 'clash', code: 'Clash', icon: '/icons/clash.png', meta: 'YAML · Mihomo' },
  { key: 'surge', code: 'Surge', icon: '/icons/surge.png', meta: 'INI · Surge 5' },
  { key: 'xray', code: 'Xray', icon: '/icons/xray.png', meta: 'Base64 · URI' }
];

const PRESET_ORDER = ['minimal', 'balanced', 'comprehensive', 'custom'];

const QR_ICON = (
  <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
    <rect x="2" y="2" width="5" height="5" />
    <rect x="11" y="2" width="5" height="5" />
    <rect x="2" y="11" width="5" height="5" />
    <path d="M11 11h2v2h-2zM15 11v2M11 15h5" />
  </svg>
);

export const Form = (props) => {
  const { t, lang } = props;

  const translations = {
    processing: t('processing'),
    convert: t('convert'),
    generateConfig: t('generateConfig'),
    saveConfigSuccess: t('saveConfigSuccess'),
    saveConfig: t('saveConfig'),
    savingConfig: t('savingConfig'),
    configContentRequired: t('configContentRequired'),
    configSaveFailed: t('configSaveFailed'),
    confirmClearConfig: t('confirmClearConfig'),
    confirmClearAll: t('confirmClearAll'),
    errorGeneratingLinks: t('errorGeneratingLinks'),
    shortenLinks: t('shortenLinks'),
    shortening: t('shortening'),
    alreadyShortened: t('alreadyShortened'),
    shortenFailed: t('shortenFailed'),
    customShortCode: t('customShortCode'),
    optional: t('optional'),
    customShortCodePlaceholder: t('customShortCodePlaceholder'),
    showFullLinks: t('showFullLinks'),
    parseNodes: t('parseNodes'),
    parsingNodes: t('parsingNodes'),
    minimal: t('minimal'),
    balanced: t('balanced'),
    comprehensive: t('comprehensive'),
    custom: t('custom'),
    presetPrefix: t('presetPrefix'),
    rulesEnabled: t('rulesEnabled'),
    ruleUnit: t('ruleUnit'),
    waitingInput: t('waitingInput'),
    linesUnit: t('lineUnit'),
    otherGroup: t('otherGroup'),
    filterNodes: t('filterNodes'),
    filterByCountry: t('filterByCountry'),
    allNodes: t('allNodes'),
    clearFilter: t('clearFilter')
  };

  const scriptContent = `
    window.APP_TRANSLATIONS = ${JSON.stringify(translations)};
    window.PREDEFINED_RULE_SETS = ${JSON.stringify(PREDEFINED_RULE_SETS)};
    window.APP_LANG = ${JSON.stringify(lang || 'zh-CN')};
    if (typeof __name === 'undefined') { var __name = function(fn) { return fn; }; }
    (${formLogicFn.toString()})();
  `;

  return (
    <div x-data="formData()" {...{'x-on:language-switch.window': 'saveLanguageSwitchDraft($event.detail)'}}>
      <section class="page-head" aria-labelledby="page-title">
        <div>
          <p class="eyebrow">
            <span class="eyebrow-dot" aria-hidden="true"></span>
            {t('workbenchEyebrow')}
            <span class="mono">ROUTING DESK</span>
          </p>
          <h1 id="page-title">{t('heroTitle')}</h1>
        </div>
        <p class="page-note">{t('heroNote')}</p>
      </section>

      <form id="workbench" {...{'x-on:submit.prevent': 'submitForm'}} class="workbench" aria-label={t('workbenchEyebrow')}>
        {/* Input panel */}
        <div class="panel-input">
          <div class="field-head">
            <div class="field-title">
              <label for="input" x-text={`chainMode ? ${JSON.stringify(t('chainFrontLabel'))} : ${JSON.stringify(t('shareUrls'))}`}>{t('shareUrls')}</label>
              <span class="meta">TEXT / URL</span>
            </div>
            <div class="field-tools">
              <button
                type="button"
                class="text-btn"
                title={t('paste')}
                {...{'x-on:click': "navigator.clipboard.readText().then(text => input = text).catch(() => {})"}}
              >
                {t('paste')}
              </button>
              <button
                type="button"
                class="text-btn"
                title={t('clear')}
                {...{'x-on:click': "input = ''"}}
                x-bind:disabled="!input"
              >
                {t('clear')}
              </button>
              <button
                type="button"
                class="text-btn danger"
                title={t('clearAll')}
                {...{'x-on:click': 'clearAll()'}}
              >
                {t('clearAll')}
              </button>
            </div>
          </div>

          <textarea
            id="input"
            name="input"
            class="source-input"
            rows="4"
            spellcheck="false"
            x-model="input"
            placeholder={t('urlPlaceholder')}
            aria-describedby="sourceStatus"
            required
          ></textarea>

          <div class="source-status">
            <span class="status" id="sourceStatus" x-bind:class="{'is-empty': !input || !input.trim()}">
              <span class="dot" aria-hidden="true"></span>
              <span x-text="getInputStatusText()">{t('waitingInput')}</span>
            </span>
            <button
              type="button"
              class="text-link"
              {...{'x-on:click': 'parseNodes()'}}
              x-bind:disabled="parsingNodes"
            >
              <span x-text={`parsingNodes ? ${JSON.stringify(t('parsingNodes'))} : ${JSON.stringify(t('parseNodes'))}`}>{t('parseNodes')}</span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 8h9M9 4.5 12.5 8 9 11.5" />
              </svg>
            </button>
          </div>

          <div class="chain-row">
            <span>
              <span class="chain-title">{t('chainMode')}</span>
              <span class="chain-note">{t('chainModeTip')}</span>
            </span>
            <label class="switch">
              <input type="checkbox" x-model="chainMode" aria-label={t('chainMode')} />
              <span class="track"></span>
            </label>
          </div>

          <div class="chain-panel" x-show="chainMode" x-cloak>
            <div class="field-head">
              <div class="field-title">
                <label for="chainInput">{t('chainBackLabel')}</label>
              </div>
              <div class="field-tools">
                <button
                  type="button"
                  class="text-btn"
                  title={t('paste')}
                  {...{'x-on:click': "navigator.clipboard.readText().then(text => chainInput = text).catch(() => {})"}}
                >
                  {t('paste')}
                </button>
                <button
                  type="button"
                  class="text-btn"
                  title={t('clear')}
                  {...{'x-on:click': "chainInput = ''"}}
                  x-show="chainInput"
                >
                  {t('clear')}
                </button>
              </div>
            </div>
            <textarea
              id="chainInput"
              name="chainInput"
              class="source-input"
              rows="3"
              spellcheck="false"
              x-model="chainInput"
              placeholder={t('urlPlaceholder')}
            ></textarea>
          </div>

          <div class="tabs-row">
            <div class="tabs" role="tablist" aria-label={t('advancedSettings')}>
              <button
                class="tab"
                type="button"
                role="tab"
                id="tab-rules"
                aria-controls="panel-rules"
                aria-selected="true"
                x-bind:aria-selected="activeTab === 'rules'"
                x-bind:tabindex="activeTab === 'rules' ? 0 : -1"
                {...{'x-on:click': "activeTab = 'rules'"}}
                {...{'x-on:keydown.arrow-right.prevent': 'cycleTab(1)', 'x-on:keydown.arrow-left.prevent': 'cycleTab(-1)'}}
              >
                {t('ruleSelection')}
              </button>
              <button
                class="tab"
                type="button"
                role="tab"
                id="tab-custom"
                aria-controls="panel-custom"
                aria-selected="false"
                x-bind:aria-selected="activeTab === 'custom'"
                x-bind:tabindex="activeTab === 'custom' ? 0 : -1"
                {...{'x-on:click': "activeTab = 'custom'"}}
                {...{'x-on:keydown.arrow-right.prevent': 'cycleTab(1)', 'x-on:keydown.arrow-left.prevent': 'cycleTab(-1)'}}
              >
                {t('customRulesSection')}
              </button>
              <button
                class="tab"
                type="button"
                role="tab"
                id="tab-advanced"
                aria-controls="panel-advanced"
                aria-selected="false"
                x-bind:aria-selected="activeTab === 'advanced'"
                x-bind:tabindex="activeTab === 'advanced' ? 0 : -1"
                {...{'x-on:click': "activeTab = 'advanced'"}}
                {...{'x-on:keydown.arrow-right.prevent': 'cycleTab(1)', 'x-on:keydown.arrow-left.prevent': 'cycleTab(-1)'}}
              >
                {t('advancedSettings')}
              </button>
            </div>
            <button
              type="button"
              class="rules-toggle"
              aria-controls="rules-details"
              aria-expanded="false"
              aria-label={t('toggleRuleDetails')}
              title={t('toggleRuleDetails')}
              x-bind:aria-expanded="rulesCollapsed ? 'false' : 'true'"
              {...{'x-on:click': 'toggleRulesCollapsed()'}}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m4 6 4 4 4-4" />
              </svg>
            </button>
          </div>

          {/* Rule selection tab */}
          <div class="tab-panel" id="panel-rules" role="tabpanel" aria-labelledby="tab-rules" x-show="activeTab === 'rules'">
            <div class="preset-group" role="group" aria-label={t('ruleSelection')}>
              {PRESET_ORDER.map((preset) => (
                <button
                  class={`preset${preset === 'minimal' ? ' active' : ''}`}
                  type="button"
                  key={preset}
                  {...{'x-on:click': `selectPredefinedRule('${preset}')`}}
                  x-bind:class={`{'active': selectedPredefinedRule === '${preset}'}`}
                  x-bind:aria-pressed={`selectedPredefinedRule === '${preset}'`}
                >
                  {t(preset)}
                </button>
              ))}
            </div>
            <div id="rules-details" x-show="!rulesCollapsed" x-cloak>
              <div class="rule-head">
                <span class="rule-count" x-text="getRulesCountText()"></span>
                <span class="preset-note" x-text="getPresetNoteText()"></span>
              </div>
              <div class="rule-grid">
                {UNIFIED_RULES.map((rule) => (
                  <label class="rule" key={rule.name}>
                    <input
                      type="checkbox"
                      value={rule.name}
                      x-model="selectedRules"
                      {...{'x-on:change': "selectedPredefinedRule = 'custom'"}}
                    />
                    <span>{t(`outboundNames.${rule.name}`)}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Custom rules tab */}
          <div class="tab-panel" id="panel-custom" role="tabpanel" aria-labelledby="tab-custom" x-show="activeTab === 'custom'" x-cloak>
            <CustomRules t={t} />
          </div>

          {/* Advanced settings tab */}
          <div class="tab-panel" id="panel-advanced" role="tabpanel" aria-labelledby="tab-advanced" x-show="activeTab === 'advanced'" x-cloak>
            <div class="adv-list">
              <label class="adv-row">
                <span>
                  <strong>{t('groupByCountry')}</strong>
                  <small>{t('groupByCountryTip')}</small>
                </span>
                <span class="switch">
                  <input type="checkbox" x-model="groupByCountry" aria-label={t('groupByCountry')} />
                  <span class="track"></span>
                </span>
              </label>
              <label class="adv-row">
                <span>
                  <strong>{t('includeAutoSelect')}</strong>
                  <small>{t('includeAutoSelectTip')}</small>
                </span>
                <span class="switch">
                  <input type="checkbox" x-model="includeAutoSelect" aria-label={t('includeAutoSelect')} />
                  <span class="track"></span>
                </span>
              </label>
              <label class="adv-row">
                <span>
                  <strong>{t('enableClashUI')}</strong>
                  <small>{t('enableClashUITip')}</small>
                </span>
                <span class="switch">
                  <input type="checkbox" x-model="enableClashUI" aria-label={t('enableClashUI')} />
                  <span class="track"></span>
                </span>
              </label>
            </div>

            <div class="adv-field" x-show="enableClashUI" x-cloak>
              <div class="form-grid">
                <label>
                  <span class="field-label">{t('externalController')}</span>
                  <input
                    type="text"
                    class="input"
                    x-model="externalController"
                    placeholder={t('externalControllerPlaceholder')}
                  />
                </label>
                <label>
                  <span class="field-label">{t('externalUiDownloadUrl')}</span>
                  <input
                    type="text"
                    class="input"
                    x-model="externalUiDownloadUrl"
                    placeholder={t('externalUiDownloadUrlPlaceholder')}
                  />
                </label>
              </div>
            </div>

            <div class="adv-field">
              <label class="field-label" for="uaInput">{t('UASettings')}</label>
              <input
                id="uaInput"
                type="text"
                class="input"
                x-model="customUA"
                placeholder="curl/7.74.0"
              />
            </div>

            <div class="adv-field">
              <div class="subpanel-head">
                <span class="subpanel-title">{t('baseConfigSettings')}</span>
                <select class="input select-inline" x-model="configType" aria-label={t('baseConfigSettings')}>
                  <option value="singbox">SingBox (JSON)</option>
                  <option value="clash">Clash (YAML)</option>
                  <option value="surge">Surge (JSON/INI)</option>
                </select>
              </div>
              <textarea
                id="configEditor"
                name="configEditor"
                class="input"
                rows="4"
                spellcheck="false"
                x-model="configEditor"
                placeholder="Paste your custom config here..."
              ></textarea>
              <div class="adv-actions">
                <button type="button" class="text-btn" {...{'x-on:click': 'validateBaseConfig()'}}>{t('validateConfig')}</button>
                <button type="button" class="text-btn danger" {...{'x-on:click': 'clearBaseConfig()'}}>{t('clearConfig')}</button>
              </div>
              <p class="field-error" x-show="configValidationState === 'error'" x-cloak x-text="configValidationMessage"></p>
              <p class="field-success" x-show="configValidationState === 'success'" x-cloak x-text="configValidationMessage"></p>
              <div class="adv-actions">
                <button
                  type="button"
                  class="btn-outline"
                  {...{'x-on:click': 'saveBaseConfig()'}}
                  x-bind:disabled="savingConfig"
                >
                  <span x-text="savingConfig ? savingConfigText : saveConfigText">{t('saveConfig')}</span>
                </button>
              </div>
            </div>

            <div class="adv-field">
              <div class="subpanel">
                <div class="subpanel-head">
                  <span class="subpanel-title">{t('subconverterConfigTitle')}</span>
                  <button
                    type="button"
                    class="text-btn"
                    {...{'x-on:click': 'copySubconverterUrl()'}}
                    x-text={`subconverterCopied ? ${JSON.stringify(t('copiedSubconverterUrl'))} : ${JSON.stringify(t('copySubconverterUrl'))}`}
                  >{t('copySubconverterUrl')}</button>
                </div>
                <p class="hint-text">{t('subconverterConfigDesc')}</p>
                <p class="mono-url" x-text="getSubconverterUrl()"></p>
              </div>
            </div>
          </div>

          <div class="cta-row">
            <button
              type="submit"
              class="btn-primary"
              x-bind:disabled="loading"
            >
              <span x-text="loading ? processingText : generateText">{t('convert')}</span>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 8h9M9 4.5 12.5 8 9 11.5" />
              </svg>
            </button>
          </div>
        </div>

        {/* Output panel */}
        <div class="panel-output" id="output-panel" aria-labelledby="outputTitle" x-data="{ copied: null }">
          <div class="output-head">
            <div>
              <h2 id="outputTitle">{t('outputTitle')}</h2>
              <div class="output-status">
                <span class="dot" aria-hidden="true"></span>
                <span x-show="!generatedLinks">{t('outputEmpty')}</span>
                <span x-show="generatedLinks" x-cloak>{t('outputGenerated')}</span>
              </div>
            </div>
            <div class="output-tools">
              <button
                type="button"
                class="text-btn"
                {...{'x-on:click': 'copyAllLinks()'}}
                x-bind:disabled="!(shortenedLinks || generatedLinks)"
                x-text={`allLinksCopied ? ${JSON.stringify(t('copiedAll'))} : ${JSON.stringify(t('copyAll'))}`}
              >{t('copyAll')}</button>
            </div>
          </div>

          <ul class="output-list">
            {OUTPUT_FIELDS.map((field) => (
              <li class="output-row" key={field.key}>
                <div class="client">
                  <span class="client-logo" title={field.code}>
                    <img src={field.icon} alt={field.code} width="22" height="22" loading="lazy" decoding="async" />
                  </span>
                  <span class="client-meta">{field.meta}</span>
                </div>
                <a
                  class="link-url"
                  x-bind:class={`{'is-empty': !(shortenedLinks || generatedLinks)}`}
                  x-bind:href={`((shortenedLinks || generatedLinks)?.${field.key}) || '#'`}
                  x-text={`((shortenedLinks || generatedLinks)?.${field.key}) || ${JSON.stringify(t('outputPlaceholder'))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  {...{'x-on:click': "if (!(shortenedLinks || generatedLinks)) return false;"}}
                ></a>
                <div class="row-actions">
                  <button
                    type="button"
                    class="icon-btn"
                    aria-label={`${t('scanQRCode')} · ${field.code}`}
                    title={t('scanQRCode')}
                    x-bind:disabled="!(shortenedLinks || generatedLinks)"
                    {...{'x-on:click': `openQr('${field.key}')`}}
                  >
                    {QR_ICON}
                  </button>
                  <button
                    type="button"
                    class="copy-btn"
                    x-bind:class={`{'copied': copied === '${field.key}'}`}
                    {...{'x-on:click': `navigator.clipboard.writeText(((shortenedLinks || generatedLinks) || {}).${field.key} || ''); copied = '${field.key}'; setTimeout(() => copied = null, 1600)`}}
                    x-text={`copied === '${field.key}' ? ${JSON.stringify(t('copiedShort'))} : ${JSON.stringify(t('copy'))}`}
                  >{t('copy')}</button>
                </div>
              </li>
            ))}
          </ul>

          <div class="shortcode-row">
            <label for="customShortCode">{t('customShortCodeShort')}</label>
            <input
              id="customShortCode"
              type="text"
              class="shortcode-input"
              x-model="customShortCode"
              placeholder={t('customShortCodePlaceholder')}
              autocomplete="off"
            />
            <span class="shortcode-hint">{t('shortCodeHint')}</span>
            <button
              type="button"
              class="btn-outline"
              {...{'x-on:click': 'shortenedLinks ? shortenedLinks = null : shortenLinks()'}}
              x-bind:disabled="!shortenedLinks && (shortening || !generatedLinks)"
            >
              <span x-text="shortenedLinks ? showFullLinksText : (shortening ? shorteningText : shortenLinksText)">{t('shortenLinks')}</span>
            </button>
          </div>

          <div class="run-summary" aria-label={t('runSummaryLabel')}>
            <span><b>{t('summaryRule')}</b><span x-text="getSummaryRuleText()"></span></span>
            <span>
              <b>{t('summaryAutoSelect')}</b>
              <span x-show="includeAutoSelect">{t('enabled')}</span>
              <span x-show="!includeAutoSelect" x-cloak>{t('disabled')}</span>
            </span>
            <span>
              <b>{t('summaryCountryGroup')}</b>
              <span x-show="groupByCountry">{t('enabled')}</span>
              <span x-show="!groupByCountry">{t('disabled')}</span>
            </span>
          </div>

          <div class="output-note">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="8" cy="8" r="6" />
              <path d="M8 7.3v3.4M8 5.2v.1" />
            </svg>
            <span>{t('outputNote')}</span>
          </div>
        </div>
      </form>

      {/* Parsed nodes */}
      <section class="nodes-section" id="node-preview" x-show="parsedNodes !== null" x-cloak aria-labelledby="nodesTitle">
        <div class="section-head">
          <div>
            <h2 id="nodesTitle">{t('nodesPreviewTitle')}</h2>
            <p class="section-sub">{t('nodesPreviewSub')}</p>
          </div>
          <div class="section-actions">
            <button
              type="button"
              class="btn-outline"
              x-show="currentShortCode && extraNodes.length > 0"
              x-cloak
              {...{'x-on:click': 'continueWithCurrentLink()'}}
              x-bind:disabled="continuing"
            >
              <span x-text={`continuing ? ${JSON.stringify(t('processing'))} : ${JSON.stringify(t('continueWithCurrentLink'))}`}>{t('continueWithCurrentLink')}</span>
            </button>
            <span class="meta"><span x-text="getNodeCountLabel()"></span> NODES</span>
            <button
              type="button"
              class="btn-outline filter-btn"
              x-show="canFilterNodes()"
              x-cloak
              x-bind:class="{'active': isNodeFilterActive()}"
              x-bind:aria-expanded="nodeFilterOpen ? 'true' : 'false'"
              aria-controls="node-filter-panel"
              {...{'x-on:click': 'toggleNodeFilterPanel()'}}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3h11L9.5 7.6v4.2l-3 1.6V7.6L2.5 3Z" /></svg>
              <span>{t('filterNodes')}</span>
              <span class="filter-current" x-show="isNodeFilterActive()" x-cloak>· <span x-text="getActiveNodeFilterLabel()"></span></span>
            </button>
            <button
              type="button"
              class="select-all-btn"
              x-show="hasNodeSelection()"
              x-cloak
              x-bind:class="{'checked': allNodesSelected()}"
              x-bind:aria-pressed="allNodesSelected() ? 'true' : 'false'"
              aria-label={t('selectAllNodes')}
              {...{'x-on:click': 'toggleSelectAllNodes()'}}
            >
              <span class="select-all-box" aria-hidden="true">
                <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2 5 8.7 9.5 3.7" /></svg>
              </span>
              <span>{t('selectAllNodes')}</span>
            </button>
            <button type="button" class="btn-outline" {...{'x-on:click': 'startAddNode()'}}>+ {t('addNode')}</button>
          </div>
        </div>

        <div class="filter-panel" id="node-filter-panel" x-show="nodeFilterOpen && canFilterNodes()" x-cloak>
          <div class="filter-panel-head">
            <span>{t('filterByCountry')}</span>
            <button
              type="button"
              class="text-btn"
              x-show="isNodeFilterActive()"
              x-cloak
              {...{'x-on:click': 'clearNodeFilter()'}}
            >
              {t('clearFilter')}
            </button>
          </div>
          <div class="filter-options" role="group" aria-label={t('filterByCountry')}>
            <button
              type="button"
              class="filter-option"
              x-bind:class="{'active': !isNodeFilterActive()}"
              {...{'x-on:click': "setNodeCountryFilter('')"}}
            >
              <span>{t('allNodes')}</span>
              <span class="filter-count" x-text="parsedNodes?.length || 0"></span>
            </button>
            <template x-for="group in nodeCountryGroups" x-bind:key="group.key">
              <button
                type="button"
                class="filter-option"
                x-bind:class="{'active': nodeCountryFilter === group.key}"
                {...{'x-on:click': 'setNodeCountryFilter(group.key)'}}
              >
                <span x-text="group.label"></span>
                <span class="filter-count" x-text="group.count"></span>
              </button>
            </template>
          </div>
        </div>

        <div class="add-node-panel" x-show="addNodeOpen" x-cloak>
          <label class="field-label" for="addNodeDraft">{t('addNode')}</label>
          <textarea
            id="addNodeDraft"
            class="input"
            rows="3"
            x-model="addNodeDraft"
            placeholder={t('addNodePlaceholder')}
          ></textarea>
          <p class="field-error" x-show="addNodeError" x-cloak x-text="addNodeError"></p>
          <div class="adv-actions">
            <button type="button" class="text-btn" {...{'x-on:click': 'cancelAddNode()'}}>{t('addNodeCancel')}</button>
            <button
              type="button"
              class="btn-outline"
              {...{'x-on:click': 'confirmAddNode()'}}
              x-bind:disabled="addingNode"
              x-text={`addingNode ? ${JSON.stringify(t('processing'))} : ${JSON.stringify(t('addNodeConfirm'))}`}
            >{t('addNodeConfirm')}</button>
          </div>
        </div>

        <p class="empty-state" x-show="parsedNodes && parsedNodes.length === 0">{t('noNodesParsed')}</p>

        <div class="nodes-list" role="list">
          <template x-for="(node, index) in (parsedNodes || [])" x-bind:key="index">
            <div
              class="node-row"
              role="listitem"
              x-show="isNodeVisible(index)"
              x-bind:class="{'selected': isNodeSelected(index)}"
              {...{'x-on:click': 'toggleNodeSelection(index, $event)'}}
            >
              <div class="node-top">
                <span class="node-name truncate" x-text="node.tag"></span>
                <div class="node-head-actions">
                  <span class="proto" x-text="node.type"></span>
                  <button
                    type="button"
                    class="raw-btn"
                    x-show="node.raw"
                    x-cloak
                    x-bind:class="{'active': rawOpenIndex === index}"
                    x-bind:aria-expanded="rawOpenIndex === index ? 'true' : 'false'"
                    {...{'x-on:click': 'toggleRawNode(index)'}}
                  >
                    {t('rawNodeButton')}
                  </button>
                </div>
              </div>
              <div class="node-foot">
                <span class="node-addr" x-text="node.server + ':' + node.port"></span>
                <div class="node-actions">
                  <button
                    type="button"
                    class="text-btn"
                    {...{'x-on:click': 'startUpdateNode(node)'}}
                  >
                    {t('updateNode')}
                  </button>
                  <button
                    type="button"
                    class="text-btn danger"
                    x-show="overrides[node.tag]"
                    {...{'x-on:click': 'clearOverride(node.tag)'}}
                  >
                    {t('clearOverride')}
                  </button>
                </div>
              </div>
              <div class="node-badges" x-show="node.role || node.udp || overrides[node.tag] || node.extra" x-cloak>
                <span class="node-badge" x-show="node.role === 'front'">{t('nodeRoleFront')}</span>
                <span class="node-badge" x-show="node.role === 'back'">{t('nodeRoleBack')}</span>
                <span class="node-badge" x-show="node.udp">UDP</span>
                <span class="node-badge" x-show="overrides[node.tag]">{t('nodeOverridden')}</span>
                <span class="node-badge" x-show="node.extra">{t('nodeAdded')}</span>
              </div>
              <div class="node-edit" x-show="updatingNodeTag === node.tag" x-cloak>
                <input
                  type="text"
                  class="input"
                  x-model="updateDraft"
                  placeholder={t('updateNodePlaceholder')}
                />
                <p class="field-error" x-show="updateError" x-cloak x-text="updateError"></p>
                <div class="adv-actions">
                  <button type="button" class="text-btn" {...{'x-on:click': 'cancelUpdateNode()'}}>{t('updateNodeCancel')}</button>
                  <button
                    type="button"
                    class="btn-outline"
                    {...{'x-on:click': 'confirmUpdateNode(node)'}}
                    x-bind:disabled="updatingNode"
                    x-text={`updatingNode ? ${JSON.stringify(t('processing'))} : ${JSON.stringify(t('updateNodeConfirm'))}`}
                  >{t('updateNodeConfirm')}</button>
                </div>
              </div>
              <div class="raw-popover" x-show="rawOpenIndex === index && node.raw" x-cloak>
                <span class="raw-popover-label">{t('rawNodeLabel')}</span>
                <p class="raw-link" x-text="node.raw"></p>
              </div>
            </div>
          </template>
        </div>
      </section>

      {/* QR code modal */}
      <div
        class="qr-modal"
        x-show="qrOpen"
        x-cloak
        {...{'x-on:click.self': 'closeQr()'}}
        {...{'x-on:keydown.escape.window': 'closeQr()'}}
      >
        <div class="qr-card" role="dialog" aria-modal="true" aria-label={t('scanQRCode')}>
          <div class="qr-head">
            <span>{t('scanQRCode')}</span>
            <button type="button" class="text-btn" {...{'x-on:click': 'closeQr()'}} aria-label="Close">×</button>
          </div>
          <div id="qr-container" class="qr-box"></div>
          <p class="qr-url" x-text="qrLink"></p>
        </div>
      </div>

      <script dangerouslySetInnerHTML={{ __html: scriptContent }} />
    </div>
  );
};
