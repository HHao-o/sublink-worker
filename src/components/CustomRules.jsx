/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */

export const CustomRules = (props) => {
    const { t } = props;

    return (
        <div x-data="customRulesData()" {...{'x-on:language-switch.window': 'saveCustomRulesDraft($event.detail)'}} class="custom-rules">
            <div class="subpanel-head custom-rules-head">
                <div>
                    <span class="subpanel-title">{t('customRulesSection')}</span>
                    <p class="hint-text custom-rules-tip">{t('customRulesSectionTooltip')}</p>
                </div>
                <div class="mode-switch" role="group" aria-label={t('customRulesSection')}>
                    <button
                        type="button"
                        class="mode-btn"
                        x-bind:class="{'active': mode === 'form'}"
                        x-on:click="mode = 'form'"
                    >
                        {t('customRulesForm')}
                    </button>
                    <button
                        type="button"
                        class="mode-btn"
                        x-bind:class="{'active': mode === 'json'}"
                        x-on:click="mode = 'json'"
                    >
                        {t('customRulesJSON')}
                    </button>
                </div>
            </div>

            {/* Form Mode */}
            <div x-show="mode === 'form'">
                <template x-if="rules.length === 0">
                    <div class="empty-state">
                        <p class="empty-state-text">{t('noCustomRulesForm')}</p>
                        <button type="button" class="btn-outline" x-on:click="addRule()">+ {t('addCustomRule')}</button>
                    </div>
                </template>

                <div class="custom-rule-list">
                    <template x-for="(rule, index) in rules" x-bind:key="index">
                        <div class="subpanel">
                            <div class="subpanel-head">
                                <span class="subpanel-title">{t('customRule')} <span x-text="index + 1"></span></span>
                                <button
                                    type="button"
                                    class="text-btn danger"
                                    x-on:click="removeRule(index)"
                                >
                                    {t('removeCustomRule')}
                                </button>
                            </div>

                            <div class="form-grid">
                                <label class="full">
                                    <span class="field-label">{t('customRuleOutboundName')} <em>*</em></span>
                                    <input
                                        type="text"
                                        x-model="rule.name"
                                        class="input"
                                        placeholder="e.g., MyRule"
                                    />
                                </label>

                                <label>
                                    <span class="field-label">{t('customRuleDomainSuffix')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.domain_suffix"
                                        class="input"
                                        placeholder={t('customRuleDomainSuffixPlaceholder')}
                                    />
                                </label>

                                <label>
                                    <span class="field-label">{t('customRuleDomainKeyword')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.domain_keyword"
                                        class="input"
                                        placeholder={t('customRuleDomainKeywordPlaceholder')}
                                    />
                                </label>

                                <label>
                                    <span class="field-label" title={t('customRuleSrcIPCIDRTooltip')}>{t('customRuleSrcIPCIDR')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.src_ip_cidr"
                                        class="input"
                                        placeholder={t('customRuleSrcIPCIDRPlaceholder')}
                                    />
                                </label>

                                <label>
                                    <span class="field-label">{t('customRuleIPCIDR')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.ip_cidr"
                                        class="input"
                                        placeholder={t('customRuleIPCIDRPlaceholder')}
                                    />
                                </label>

                                <label>
                                    <span class="field-label" title={t('customRuleProtocolTooltip')}>{t('customRuleProtocol')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.protocol"
                                        class="input"
                                        placeholder={t('customRuleProtocolPlaceholder')}
                                    />
                                </label>

                                <label>
                                    <span class="field-label" title={t('customRuleGeoSiteTooltip')}>{t('customRuleGeoSite')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.site"
                                        class="input"
                                        placeholder={t('customRuleGeoSitePlaceholder')}
                                    />
                                </label>

                                <label>
                                    <span class="field-label" title={t('customRuleGeoIPTooltip')}>{t('customRuleGeoIP')}</span>
                                    <input
                                        type="text"
                                        x-model="rule.ip"
                                        class="input"
                                        placeholder={t('customRuleGeoIPPlaceholder')}
                                    />
                                </label>
                            </div>
                        </div>
                    </template>
                </div>

                <button type="button" class="add-rule-btn" x-on:click="addRule()">
                    + {t('addCustomRule')}
                </button>
                <div class="custom-toolbar" x-show="rules.length > 0" x-cloak>
                    <button type="button" class="text-btn danger" x-on:click="clearAll()">
                        {t('clearAll')}
                    </button>
                </div>
            </div>

            {/* JSON Mode */}
            <div x-show="mode === 'json'">
                <label class="field-label" for="customRulesJson">{t('customRuleJSON')}</label>
                <textarea
                    id="customRulesJson"
                    name="customRulesJson"
                    class="input custom-json-input"
                    rows="8"
                    x-model="jsonContent"
                    spellcheck="false"
                    placeholder='[{"name": "MyRule", "src_ip_cidr": "192.168.1.13/32", "domain_suffix": "example.com", "outbound": "Proxy"}]'
                ></textarea>
                <div class="adv-actions custom-json-actions">
                    <button type="button" class="btn-outline" x-on:click="validateJson()">{t('validateJSON')}</button>
                </div>
                <p class="field-error" x-show="jsonError" x-cloak x-text="jsonError"></p>
                <p class="field-success" x-show="jsonValid" x-cloak>{t('allJSONValid')}</p>
            </div>

            {/* Hidden input to store the final JSON for form submission */}
            <input type="hidden" name="customRules" x-bind:value="JSON.stringify(rules)" />

            <script dangerouslySetInnerHTML={{
                __html: `
        function customRulesData() {
          return {
            mode: 'form',
            rules: [],
            jsonContent: '[]',
            jsonError: null,
            jsonValid: false,

            saveCustomRulesDraft(draft) {
              draft.customRules = { mode: this.mode, rules: this.rules, jsonContent: this.jsonContent };
            },

            init() {
              const draft = window.languageSwitchDraft?.customRules;
              if (draft) {
                this.mode = draft.mode;
                this.rules = draft.rules;
                this.jsonContent = draft.jsonContent;
              }

              // Watch for changes in rules to update JSON content
              this.$watch('rules', (value) => {
                if (this.mode === 'form') {
                  this.jsonContent = JSON.stringify(value, null, 2);
                }
              });

              // Watch for changes in JSON content to update rules
              this.$watch('jsonContent', (value) => {
                if (this.mode === 'json') {
                  try {
                    const parsed = JSON.parse(value);
                    if (Array.isArray(parsed)) {
                      this.rules = parsed;
                      this.jsonError = null;
                      this.jsonValid = true;
                      setTimeout(() => this.jsonValid = false, 3000);
                    } else {
                      this.jsonError = '${t('mustBeArray')}';
                    }
                  } catch (e) {
                    this.jsonError = e.message;
                  }
                }
              });

              // Listen for custom event to restore rules from URL parsing
              window.addEventListener('restore-custom-rules', (event) => {
                if (event.detail && Array.isArray(event.detail.rules)) {
                  this.rules = event.detail.rules;
                  this.jsonContent = JSON.stringify(event.detail.rules, null, 2);
                  this.mode = 'json'; // Switch to JSON mode to show imported rules
                }
              });
            },

            addRule() {
              this.rules.push({
                name: '',
                domain_suffix: '',
                domain_keyword: '',
                src_ip_cidr: '',
                ip_cidr: '',
                protocol: '',
                site: '',
                ip: '',
                outbound: '' // Will be set to name by default in backend or needs explicit field?
                             // In original logic, outbound name IS the rule name for custom rules.
              });
            },

            removeRule(index) {
              this.rules.splice(index, 1);
            },

            clearAll() {
              if (!confirm('${t('confirmClearAllRules')}')) {
                return;
              }

              this.$dispatch('custom-rules-clear');
              setTimeout(() => {
                this.rules = [];
                this.jsonContent = '[]';
              }, 200);
            },

            validateJson() {
              try {
                const parsed = JSON.parse(this.jsonContent);
                if (Array.isArray(parsed)) {
                  this.rules = parsed;
                  this.jsonError = null;
                  this.jsonValid = true;
                  setTimeout(() => this.jsonValid = false, 3000);
                } else {
                  this.jsonError = '${t('mustBeArray')}';
                }
              } catch (e) {
                this.jsonError = e.message;
              }
            }
          }
        }
      `}} />
        </div>
    );
};
