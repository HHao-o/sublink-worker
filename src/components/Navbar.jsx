/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */
import { APP_NAME, GITHUB_REPO, DOCS_URL } from '../constants.js';

const SHORT_LANG_LABELS = {
    'zh-CN': '中',
    'en-US': 'EN',
    'fa': 'FA',
    'ru': 'RU'
};

export const Navbar = ({ t, lang, switchLang, switchHref }) => {
    const switchTitle = switchLang === 'zh-CN' ? '切换到中文' : `Switch to ${switchLang}`;
    const currentLabel = SHORT_LANG_LABELS[lang] || SHORT_LANG_LABELS['zh-CN'];
    const targetLabel = SHORT_LANG_LABELS[switchLang] || 'EN';
    const [brandFirst, ...brandRest] = APP_NAME.split(' ');

    return (
        <header class="site-header">
            <div class="shell header-inner">
                <a class="brand" href="/" aria-label={`${APP_NAME} 首页`}>
                    <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
                        <rect x="1" y="1" width="26" height="26" rx="5" fill="#17233D" stroke="rgba(255,255,255,0.09)" />
                        <path d="M7 9h6c2.1 0 2.7 1.2 4.1 2.8L20 14.5" stroke="#929CFF" stroke-width="2" stroke-linecap="round" />
                        <path d="M7 19h5.4c2.1 0 2.9-1.1 4.3-2.7L20 14.5" stroke="#55C7B3" stroke-width="2" stroke-linecap="round" />
                        <circle cx="7" cy="9" r="2.1" fill="#929CFF" />
                        <circle cx="7" cy="19" r="2.1" fill="#55C7B3" />
                        <circle cx="20" cy="14.5" r="2.1" fill="#F1F4FF" />
                    </svg>
                    <span class="brand-word">{brandFirst} <b>{brandRest.join(' ')}</b></span>
                    <span class="brand-tag">{t('brandTag')}</span>
                </a>
                <nav class="nav" aria-label="Main navigation">
                    <a
                        class="nav-link"
                        href={DOCS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {t('navDocs')}
                    </a>
                    <a
                        class="nav-link"
                        href={GITHUB_REPO}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        GitHub
                    </a>
                    <span class="nav-sep" aria-hidden="true"></span>
                    <a
                        href={switchHref}
                        lang={switchLang}
                        hreflang={switchLang}
                        aria-label={switchTitle}
                        title={switchTitle}
                        x-on:click="switchLanguage($event)"
                        class="lang-btn"
                    >
                        <span class="on">{currentLabel}</span><span class="slash">/</span><span class="off">{targetLabel}</span>
                    </a>
                    <button
                        class="theme-btn"
                        type="button"
                        x-on:click="toggleDarkMode()"
                        aria-label={t('navToggleTheme')}
                        title={t('navToggleTheme')}
                    >
                        <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M20.5 14.2A8.6 8.6 0 0 1 9.8 3.5 8.6 8.6 0 1 0 20.5 14.2Z" />
                        </svg>
                        <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <circle cx="12" cy="12" r="4" />
                            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                        </svg>
                    </button>
                </nav>
            </div>
        </header>
    );
};
