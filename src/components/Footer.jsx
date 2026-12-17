/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */
import { APP_NAME, GITHUB_REPO, DOCS_URL, APP_VERSION } from '../constants.js';

export const Footer = ({ t }) => {
    const currentYear = new Date().getFullYear();
    const releaseUrl = `${GITHUB_REPO}/releases/tag/v${APP_VERSION}`;

    return (
        <footer class="site-footer">
            <div class="shell footer-inner">
                <div class="footer-left">
                    <span>© {currentYear} {APP_NAME}</span>
                    <a
                        class="footer-version"
                        href={releaseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`View release notes for v${APP_VERSION}`}
                    >
                        v{APP_VERSION}
                    </a>
                </div>
                <div class="footer-links">
                    <a href={DOCS_URL} target="_blank" rel="noopener noreferrer">{t('navDocs')}</a>
                    <a href={GITHUB_REPO} target="_blank" rel="noopener noreferrer">GitHub</a>
                    <a href={`${GITHUB_REPO}/releases`} target="_blank" rel="noopener noreferrer">{t('releaseNotes')}</a>
                </div>
            </div>
        </footer>
    );
};
