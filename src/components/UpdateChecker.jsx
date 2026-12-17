/** @jsxRuntime automatic */
/** @jsxImportSource hono/jsx */
import { APP_VERSION, GITHUB_REPO, GITHUB_API_RELEASES, DOCS_URL } from '../constants.js';

// UpdateChecker Component - Renders a toast notification when a new version is available
export const UpdateChecker = () => {
    const xData = `updateChecker('${APP_VERSION}', '${GITHUB_API_RELEASES}')`;
    const releaseUrl = `${GITHUB_REPO}/releases/latest`;
    const updateGuideUrl = `${DOCS_URL}/guide/faq`;

    return (
        <div
            x-data={xData}
            x-show="showUpdateToast"
            x-cloak
            class="update-toast"
        >
            <div class="update-card">
                <div class="update-row">
                    <div class="update-icon" aria-hidden="true">
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M8 12V4M4.5 7.5 8 4l3.5 3.5" />
                        </svg>
                    </div>
                    <div class="update-body">
                        <h4 class="update-title">
                            <span x-text="i18n.newVersionAvailable || 'New Version Available'"></span>
                            <span class="update-version" x-text="'v' + latestVersion"></span>
                        </h4>
                        <div class="update-actions">
                            <a href={releaseUrl} target="_blank" rel="noopener noreferrer">
                                <span x-text="i18n.viewRelease || 'View Release'"></span>
                            </a>
                            <span class="update-sep" aria-hidden="true"></span>
                            <button type="button" x-on:click="dismissUpdate()">
                                <span x-text="i18n.later || 'Later'"></span>
                            </button>
                            <span class="update-sep" aria-hidden="true"></span>
                            <a href={updateGuideUrl} target="_blank" rel="noopener noreferrer">
                                <span x-text="i18n.updateGuide || 'Update Guide'"></span>
                            </a>
                        </div>
                    </div>
                    <button
                        type="button"
                        x-on:click="dismissUpdate()"
                        class="update-close"
                        aria-label="Close"
                    >×</button>
                </div>
            </div>
        </div>
    );
};
