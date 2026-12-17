import { html } from 'hono/html'
import { APP_KEYWORDS } from '../constants.js';

export const Layout = (props) => {
  const { lang, title, children } = props
  return html`
    <!DOCTYPE html>
    <html lang="${lang}" x-data="appData()">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>${title}</title>
        <meta name="description" content="Convert and optimize your subscription links easily" />
        <meta name="keywords" content="${APP_KEYWORDS}" />
        <link rel="icon" type="image/x-icon" href="/favicon.ico" />
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
        <script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>
        <script src="https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/dist/js-yaml.min.js"></script>
        <script defer src="https://cdn.jsdelivr.net/npm/alpinejs@3.13.10/dist/cdn.min.js" onerror="window.__alpineFailed=true"></script>
        <script>
          try {
            const storedTheme = localStorage.getItem('theme');
            if (storedTheme === 'dark' || (!storedTheme && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
              document.documentElement.classList.add('dark');
            }
          } catch (error) {
            // Ignore storage restrictions and keep the light theme.
          }
        </script>
        <script>
          window.__alpineLoaded = false;
          document.addEventListener('alpine:init', () => { window.__alpineLoaded = true; });
          window.addEventListener('DOMContentLoaded', () => {
            if (window.__alpineFailed || !window.__alpineLoaded) {
              console.error('Failed to initialize Alpine.js. Interactive features are disabled.');
              const warning = document.createElement('div');
              warning.className = 'inline-error-banner';
              warning.textContent = '加载 Alpine.js 失败，页面交互功能不可用，请刷新或检查网络。';
              document.body.appendChild(warning);
            }
          });
        </script>
        <style>
          :root {
            color-scheme: light;
            --sans: Inter, "Segoe UI", "HarmonyOS Sans SC", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif;
            --mono: "Cascadia Code", "SFMono-Regular", Consolas, "Liberation Mono", monospace;
            --bg: #F4F6FB;
            --header-bg: rgba(255,255,255,.88);
            --panel: #FFFFFF;
            --panel-2: #F8FAFE;
            --field: #F6F8FC;
            --field-2: #EEF2F8;
            --ink: #172033;
            --muted: #65718A;
            --faint: #8C97AB;
            --line: #E4E9F2;
            --line-strong: #CBD4E2;
            --accent: #5968E8;
            --accent-hover: #4856D4;
            --accent-fg: #FFFFFF;
            --accent-soft: #EEF0FF;
            --teal: #138B7B;
            --teal-soft: #E8F7F3;
            --danger: #D34C59;
            --danger-soft: rgba(211,76,89,.09);
            --focus: #6676F1;
            --shadow: 0 16px 44px rgba(30, 43, 80, .07), 0 2px 8px rgba(30, 43, 80, .035);
          }
          html.dark {
            color-scheme: dark;
            --bg: #0D1322;
            --header-bg: rgba(13,19,34,.88);
            --panel: #151E31;
            --panel-2: #19253B;
            --field: #101A2D;
            --field-2: #202D46;
            --ink: #EFF3FF;
            --muted: #A6B1C7;
            --faint: #7887A2;
            --line: #293751;
            --line-strong: #3A4B69;
            --accent: #929CFF;
            --accent-hover: #AAB2FF;
            --accent-fg: #111832;
            --accent-soft: rgba(146,156,255,.13);
            --teal: #62CDBB;
            --teal-soft: rgba(98,205,187,.12);
            --danger: #FF8A94;
            --danger-soft: rgba(255,138,148,.12);
            --focus: #9AA4FF;
            --shadow: 0 18px 48px rgba(0,0,0,.24);
          }

          *, *::before, *::after { box-sizing: border-box; }
          html { -webkit-text-size-adjust: 100%; scroll-behavior: smooth; }
          html, body { scrollbar-width: none; -ms-overflow-style: none; }
          html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
          * { scrollbar-width: none; -ms-overflow-style: none; }
          *::-webkit-scrollbar { width: 0; height: 0; display: none; }
          body {
            margin: 0;
            min-height: 100vh;
            font-family: var(--sans);
            font-size: 14px;
            line-height: 1.6;
            color: var(--ink);
            background: var(--bg);
            background-image: radial-gradient(ellipse at 8% 0%, rgba(89,104,232,.07), transparent 34%),
                              radial-gradient(ellipse at 92% 12%, rgba(19,139,123,.045), transparent 28%);
            background-attachment: fixed;
            -webkit-font-smoothing: antialiased;
            text-rendering: optimizeLegibility;
          }
          button, input, textarea, select { font: inherit; color: inherit; }
          button { border-radius: 9px; }
          a { color: var(--teal); }
          .mono { font-family: var(--mono); }
          .meta {
            font-family: var(--mono);
            font-size: 10px;
            letter-spacing: .075em;
            color: var(--faint);
            font-variant-numeric: tabular-nums;
          }
          .shell { width: 100%; max-width: 1360px; margin: 0 auto; padding: 0 32px; }
          [hidden] { display: none !important; }
          [x-cloak] { display: none !important; }
          :focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
          ::selection { background: var(--accent-soft); color: var(--ink); }
          .skip-link {
            position: fixed; left: 16px; top: 10px; z-index: 50;
            padding: 9px 13px; background: var(--ink); color: var(--panel);
            border-radius: 8px; font-size: 12px; text-decoration: none;
            transform: translateY(-160%); transition: transform .18s ease;
          }
          .skip-link:focus { transform: translateY(0); }
          .app-root { min-height: 100vh; display: flex; flex-direction: column; }
          .app-root > main { flex: 1; width: 100%; }

          /* Top navigation */
          .site-header {
            position: sticky; top: 0; z-index: 20;
            border-bottom: 1px solid var(--line);
            background: var(--header-bg);
            backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
          }
          .header-inner {
            display: flex; align-items: center; justify-content: space-between;
            gap: 20px; height: 68px;
          }
          .brand {
            display: inline-flex; align-items: center; gap: 8px;
            color: var(--ink); text-decoration: none; min-width: 0;
          }
          .brand-word { font-size: 15px; font-weight: 700; letter-spacing: -.035em; white-space: nowrap; }
          .brand-word b { font-weight: 500; color: var(--muted); }
          .brand-tag {
            padding: 4px 9px;
            border: 1px solid var(--line); border-radius: 999px;
            background: var(--panel-2); color: var(--muted);
            font-family: var(--mono); font-size: 9.5px; letter-spacing: .04em; white-space: nowrap;
          }
          .nav { display: flex; align-items: center; gap: 7px; font-size: 13px; }
          .nav-link {
            padding: 8px 11px; color: var(--muted); text-decoration: none;
            border-radius: 8px; transition: color .16s, background .16s; white-space: nowrap;
          }
          .nav-link:hover { color: var(--ink); background: var(--field); }
          .nav-sep { width: 1px; height: 18px; background: var(--line); margin: 0 7px; }
          .lang-btn {
            display: inline-flex; align-items: center; gap: 4px; border: 0;
            background: transparent; padding: 7px 8px; cursor: pointer;
            font-family: var(--mono); font-size: 11px; color: var(--muted); text-decoration: none;
          }
          .lang-btn .on { color: var(--ink); font-weight: 700; }
          .lang-btn .slash { color: var(--faint); }
          .lang-btn:hover .off { color: var(--ink); }
          .theme-btn {
            width: 36px; height: 36px; display: grid; place-items: center;
            border: 1px solid var(--line); border-radius: 10px;
            background: var(--panel); color: var(--muted); cursor: pointer;
            transition: color .16s, border-color .16s, background .16s;
          }
          .theme-btn:hover { color: var(--ink); border-color: var(--line-strong); background: var(--field); }
          .theme-btn svg { width: 16px; height: 16px; }
          html:not(.dark) .icon-sun { display: none; }
          html.dark .icon-moon { display: none; }

          /* Page introduction */
          .page-head {
            display: flex; align-items: flex-end; justify-content: space-between;
            gap: 44px; padding: 42px 0 27px;
          }
          .eyebrow {
            display: flex; align-items: center; gap: 9px;
            margin: 0 0 12px; color: var(--muted);
            font-size: 11px; font-weight: 650; letter-spacing: .065em;
          }
          .eyebrow-dot { width: 7px; height: 7px; background: var(--accent); border-radius: 50%; flex: none; box-shadow: 0 0 0 4px var(--accent-soft); }
          .eyebrow .mono { margin-left: 3px; font-size: 9.5px; letter-spacing: .12em; color: var(--faint); }
          h1 {
            margin: 0; max-width: 720px; font-size: clamp(26px, 3vw, 34px);
            line-height: 1.28; font-weight: 700; letter-spacing: -.045em;
          }
          .page-note {
            margin: 0 0 3px; max-width: 350px; padding: 13px 16px;
            border: 1px solid var(--line); border-radius: 12px;
            background: var(--panel); box-shadow: 0 5px 18px rgba(30,43,80,.035);
            color: var(--muted); font-size: 12.5px; line-height: 1.7;
          }
          .page-note .mono { color: var(--accent); font-weight: 700; }

          /* Main work area: two independent cards */
          .workbench {
            display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.06fr);
            align-items: stretch; gap: 18px; overflow: visible;
            margin: 0;
          }
          .panel-input, .panel-output {
            min-width: 0; display: flex; flex-direction: column;
            padding: 25px 26px 23px; border: 1px solid var(--line);
            border-radius: 16px; background: var(--panel); box-shadow: var(--shadow);
          }
          .panel-output { background: var(--panel); }
          .field-head {
            display: flex; align-items: center; justify-content: space-between;
            gap: 12px; margin-bottom: 10px;
          }
          .field-title { display: flex; align-items: baseline; gap: 10px; }
          .field-title label { font-size: 14px; font-weight: 700; color: var(--ink); }
          .field-tools { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; justify-content: flex-end; }
          .text-btn {
            display: inline-flex; align-items: center; justify-content: center; gap: 5px;
            border: 0; background: transparent; color: var(--muted); cursor: pointer;
            padding: 6px 9px; border-radius: 7px; font-size: 11.5px; line-height: 1.4;
            transition: color .16s, background .16s;
          }
          .text-btn:hover { color: var(--ink); background: var(--field); }
          .text-btn.danger:hover { color: var(--danger); background: var(--danger-soft); }
          .text-btn:disabled { opacity: .45; cursor: not-allowed; }
          .text-btn:disabled:hover { background: transparent; color: var(--muted); }
          .text-link {
            display: inline-flex; align-items: center; gap: 5px;
            border: 0; background: transparent; padding: 4px 0;
            color: var(--accent); font-size: 11.5px; font-weight: 650; cursor: pointer;
          }
          .text-link:hover { color: var(--accent-hover); text-decoration: underline; text-underline-offset: 3px; }
          .text-link svg { width: 13px; height: 13px; }
          .source-input {
            display: block; width: 100%; min-height: 136px; max-height: 250px; resize: vertical;
            padding: 14px 15px; border: 1px solid var(--line); border-radius: 11px;
            background: var(--field); color: var(--ink); font-family: var(--mono);
            font-size: 12px; line-height: 1.8; transition: background .16s, border-color .16s, box-shadow .16s;
          }
          .source-input::placeholder { color: var(--faint); }
          .source-input:hover { border-color: var(--line-strong); }
          .source-input:focus { outline: none; border-color: var(--focus); background: var(--panel); box-shadow: 0 0 0 3px var(--accent-soft); }
          .source-status {
            display: flex; align-items: center; justify-content: space-between;
            gap: 12px; margin-top: 10px; color: var(--muted); font-size: 11px;
          }
          .status { display: inline-flex; align-items: center; gap: 8px; }
          .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--teal); box-shadow: 0 0 0 4px var(--teal-soft); flex: none; }
          .status.is-empty .dot { background: var(--faint); box-shadow: none; }

          .chain-row {
            display: flex; align-items: center; justify-content: space-between; gap: 16px;
            margin-top: 15px; padding: 12px 14px; border: 1px solid var(--line);
            border-radius: 11px; background: var(--panel-2);
          }
          .chain-title { display: block; color: var(--ink); font-size: 12.5px; font-weight: 650; }
          .chain-note { display: block; margin-top: 2px; color: var(--faint); font-size: 10.5px; }
          .chain-panel {
            margin-top: 14px; padding: 14px; border: 1px solid var(--line);
            border-radius: 11px; background: var(--panel-2);
          }
          .chain-panel .source-input { min-height: 96px; background: var(--panel); }
          .switch { position: relative; display: inline-flex; width: 38px; height: 22px; flex: none; cursor: pointer; }
          .switch input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
          .switch .track { position: absolute; inset: 0; border-radius: 20px; border: 1px solid var(--line-strong); background: var(--field-2); transition: background .16s, border-color .16s; }
          .switch .track::after { content: ""; position: absolute; top: 3px; left: 3px; width: 14px; height: 14px; border-radius: 50%; background: var(--panel); box-shadow: 0 1px 3px rgba(0,0,0,.16); transition: transform .16s; }
          .switch input:checked + .track { background: var(--accent); border-color: var(--accent); }
          .switch input:checked + .track::after { transform: translateX(16px); }
          .switch input:focus-visible + .track { outline: 2px solid var(--focus); outline-offset: 3px; }

          /* Settings tabs */
          .tabs-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 23px; }
          .tabs {
            display: inline-flex; align-self: flex-start; gap: 3px; max-width: 100%;
            margin-top: 0; padding: 4px; border: 1px solid var(--line);
            border-radius: 11px; background: var(--field);
          }
          .rules-toggle {
            width: 36px; height: 36px; flex: none; display: grid; place-items: center;
            border: 1px solid var(--line); border-radius: 10px; background: var(--panel);
            color: var(--muted); cursor: pointer; transition: color .16s, border-color .16s, background .16s;
          }
          .rules-toggle:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .rules-toggle svg { width: 16px; height: 16px; transition: transform .18s; }
          .rules-toggle[aria-expanded="true"] svg { transform: rotate(180deg); }
          .tab {
            margin: 0; padding: 8px 13px; border: 0; border-radius: 8px;
            background: transparent; color: var(--muted); font-size: 11.5px;
            font-weight: 600; white-space: nowrap; cursor: pointer;
            transition: color .16s, background .16s, box-shadow .16s;
          }
          .tab:hover { color: var(--ink); }
          .tab[aria-selected="true"] { color: var(--accent); background: var(--panel); box-shadow: 0 1px 4px rgba(24,35,70,.11); }
          .tab-panel { padding-top: 17px; flex: 1; }

          /* Rule presets and check items */
          .preset-group { display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 7px; }
          .preset {
            min-height: 38px; border: 1px solid var(--line); border-radius: 9px;
            background: var(--panel); padding: 7px 5px; color: var(--muted);
            font-size: 11.5px; font-weight: 600; cursor: pointer;
            transition: border-color .16s, color .16s, background .16s;
          }
          .preset:hover { border-color: var(--line-strong); color: var(--ink); }
          .preset.active { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); box-shadow: inset 0 0 0 1px rgba(89,104,232,.08); }
          .rule-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 16px 0 9px; color: var(--muted); font-size: 11px; }
          .rule-count strong { color: var(--ink); font-weight: 700; font-variant-numeric: tabular-nums; }
          .preset-note { color: var(--faint); font-size: 10.5px; }
          .rule-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px 8px; }
          .rule {
            display: flex; align-items: center; gap: 9px; min-height: 36px;
            padding: 7px 10px; border: 1px solid transparent; border-radius: 8px;
            background: var(--field); color: var(--muted); font-size: 11.5px;
            cursor: pointer; transition: color .16s, background .16s, border-color .16s;
          }
          .rule:hover { color: var(--ink); border-color: var(--line-strong); }
          .rule:has(input:checked) { color: var(--ink); background: var(--accent-soft); border-color: rgba(89,104,232,.17); }
          .rule input { appearance: none; -webkit-appearance: none; display: grid; place-items: center; width: 16px; height: 16px; margin: 0; flex: none; border: 1.5px solid var(--line-strong); border-radius: 5px; background: var(--panel); cursor: pointer; transition: background .12s, border-color .12s; }
          .rule input::after { content: ""; width: 7px; height: 4px; margin-top: -2px; border-left: 1.8px solid white; border-bottom: 1.8px solid white; transform: rotate(-45deg) scale(0); opacity: 0; transition: transform .1s, opacity .1s; }
          .rule input:checked { background: var(--accent); border-color: var(--accent); }
          .rule input:checked::after { transform: rotate(-45deg) scale(1); opacity: 1; }
          .rule input:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }

          .subpanel { padding: 15px; border: 1px solid var(--line); border-radius: 11px; background: var(--panel-2); }
          .subpanel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 13px; }
          .subpanel-title { font-size: 12.5px; font-weight: 700; color: var(--ink); }
          .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
          .form-grid .full { grid-column: 1 / -1; }
          .field-label { display: block; margin-bottom: 5px; color: var(--muted); font-size: 10.5px; font-weight: 600; }
          .field-label em { color: var(--danger); font-style: normal; }
          .input { display: block; width: 100%; height: 37px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--ink); font-size: 11.5px; transition: border-color .16s, box-shadow .16s; }
          .input::placeholder { color: var(--faint); }
          .input:hover { border-color: var(--line-strong); }
          .input:focus { outline: none; border-color: var(--focus); box-shadow: 0 0 0 3px var(--accent-soft); }
          textarea.input { height: auto; min-height: 68px; padding: 9px 10px; line-height: 1.65; font-family: var(--mono); font-size: 11px; resize: vertical; }
          select.input { padding-right: 26px; cursor: pointer; }
          .select-inline { width: auto; height: 32px; font-size: 10.5px; }
          .add-rule-btn { width: 100%; margin-top: 10px; height: 38px; border: 1px dashed var(--line-strong); border-radius: 9px; background: transparent; color: var(--muted); font-size: 11.5px; font-weight: 600; cursor: pointer; transition: color .16s, border-color .16s, background .16s; }
          .add-rule-btn:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .empty-state { margin: 0; padding: 22px; border: 1px dashed var(--line-strong); border-radius: 11px; background: var(--panel-2); color: var(--muted); font-size: 12px; text-align: center; }
          .empty-state-text { margin: 0 0 12px; }
          .custom-rules-head { align-items: flex-start; }
          .custom-rules-tip { margin: 4px 0 0; max-width: 330px; }
          .custom-rule-list { display: flex; flex-direction: column; gap: 12px; }
          .custom-json-input { min-height: 16rem; }
          .custom-json-actions { justify-content: flex-start; margin-top: 8px; }
          .custom-toolbar { display: flex; justify-content: flex-end; margin-top: 8px; }
          .mode-switch { display: inline-flex; flex: none; gap: 3px; padding: 3px; border: 1px solid var(--line); border-radius: 9px; background: var(--field); }
          .mode-btn { padding: 6px 10px; border: 0; border-radius: 6px; background: transparent; color: var(--muted); font-size: 11px; font-weight: 600; white-space: nowrap; cursor: pointer; transition: color .16s, background .16s; }
          .mode-btn:hover { color: var(--ink); }
          .mode-btn.active { background: var(--panel); color: var(--accent); box-shadow: 0 1px 3px rgba(24,35,70,.1); }
          .hint-text { margin: 0 0 9px; color: var(--muted); font-size: 11px; line-height: 1.65; }
          .mono-url { margin: 0; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; background: var(--field); color: var(--muted); font-family: var(--mono); font-size: 10.5px; word-break: break-all; }
          .field-error { margin: 8px 0 0; color: var(--danger); font-size: 11px; }
          .field-success { margin: 8px 0 0; color: var(--teal); font-size: 11px; }

          .adv-list { display: flex; flex-direction: column; gap: 0; }
          .adv-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 11px 2px; border-bottom: 1px solid var(--line); cursor: pointer; }
          .adv-row strong { display: block; font-size: 11.5px; font-weight: 650; color: var(--ink); }
          .adv-row small { display: block; margin-top: 3px; font-size: 10.5px; color: var(--faint); }
          .adv-field { padding-top: 14px; }
          .adv-field + .adv-field { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line); }
          .adv-actions { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 4px; margin-top: 7px; }

          .cta-row { display: flex; align-items: center; gap: 10px; margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--line); }
          .btn-primary {
            flex: 1; min-height: 46px; display: inline-flex; align-items: center; justify-content: center; gap: 9px;
            border: 0; border-radius: 10px; background: var(--accent); color: var(--accent-fg);
            font-size: 13px; font-weight: 700; letter-spacing: .01em; cursor: pointer;
            box-shadow: 0 5px 14px rgba(89,104,232,.2); transition: background .16s, box-shadow .16s;
          }
          .btn-primary:hover { background: var(--accent-hover); box-shadow: 0 7px 18px rgba(89,104,232,.25); }
          .btn-primary:disabled { opacity: .65; cursor: not-allowed; }
          .btn-primary svg { width: 16px; height: 16px; }

          /* Generated links */
          .output-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
          .output-head h2 { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: -.02em; color: var(--ink); }
          .output-status { display: flex; align-items: center; gap: 9px; margin-top: 6px; color: var(--muted); font-size: 11px; }
          .output-tools { display: flex; align-items: center; gap: 2px; padding-top: 1px; }
          .output-tools .text-btn { color: var(--accent); font-weight: 650; }
          .output-tools .text-btn:hover { background: var(--accent-soft); }
          .output-list { list-style: none; margin: 0; padding: 0; border: 0; }
          .output-row {
            display: grid; grid-template-columns: 104px minmax(0,1fr) auto; align-items: center; gap: 12px;
            margin-bottom: 9px; padding: 12px 11px; border: 1px solid var(--line); border-radius: 11px;
            background: var(--panel-2); transition: border-color .16s, background .16s;
          }
          .output-row:hover { border-color: var(--line-strong); }
          .client { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding-left: 10px; border-left: 3px solid var(--accent); }
          .output-row:nth-child(2) .client { border-left-color: #279B82; }
          .output-row:nth-child(3) .client { border-left-color: #D28B3F; }
          .output-row:nth-child(4) .client { border-left-color: #8C6AE8; }
          .client-code { font-family: var(--mono); font-size: 10.5px; font-weight: 700; letter-spacing: .025em; line-height: 1.35; color: var(--ink); text-transform: uppercase; }
          .client-meta { font-family: var(--mono); font-size: 9px; color: var(--faint); white-space: nowrap; }
          .link-url { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--teal); font-family: var(--mono); font-size: 10.5px; text-decoration: none; }
          .link-url:hover { text-decoration: underline; text-underline-offset: 3px; }
          .link-url.is-empty { color: var(--faint); pointer-events: none; text-decoration: none; }
          .row-actions { display: flex; align-items: center; gap: 3px; }
          .icon-btn { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; color: var(--faint); cursor: pointer; transition: color .16s, background .16s; }
          .icon-btn:hover { color: var(--ink); background: var(--field-2); }
          .icon-btn:disabled { opacity: .35; cursor: not-allowed; }
          .icon-btn:disabled:hover { color: var(--faint); background: transparent; }
          .icon-btn svg { width: 16px; height: 16px; }
          .copy-btn { height: 32px; padding: 0 11px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--muted); font-size: 10.5px; font-weight: 650; white-space: nowrap; cursor: pointer; transition: color .16s, border-color .16s, background .16s; }
          .copy-btn:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .copy-btn.copied { color: var(--teal); border-color: var(--teal); background: var(--teal-soft); }
          .shortcode-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; padding-top: 15px; }
          .shortcode-row label { color: var(--muted); font-size: 11px; font-weight: 650; white-space: nowrap; }
          .shortcode-input { width: 152px; height: 34px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--ink); font-family: var(--mono); font-size: 11px; }
          .shortcode-input::placeholder { color: var(--faint); }
          .shortcode-input:focus { outline: none; border-color: var(--focus); box-shadow: 0 0 0 3px var(--accent-soft); }
          .shortcode-hint { color: var(--faint); font-size: 10px; }
          .shortcode-row .btn-outline { margin-left: auto; }
          .run-summary { display: flex; flex-wrap: wrap; gap: 7px 16px; margin-top: 14px; padding: 12px 13px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel-2); color: var(--muted); font-family: var(--mono); font-size: 9.5px; font-variant-numeric: tabular-nums; }
          .run-summary span { display: inline-flex; align-items: baseline; gap: 6px; white-space: nowrap; }
          .run-summary b { color: var(--faint); font-family: var(--sans); font-size: 10px; font-weight: 500; }
          .output-note { display: flex; gap: 8px; align-items: flex-start; margin-top: auto; padding-top: 17px; color: var(--faint); font-size: 10.5px; line-height: 1.65; }
          .output-note svg { width: 14px; height: 14px; margin-top: 1px; flex: none; color: var(--teal); }

          /* Parsed nodes */
          .nodes-section { margin-top: 28px; scroll-margin-top: 86px; }
          .section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 12px; }
          .section-head h2 { margin: 0; font-size: 15px; font-weight: 700; letter-spacing: -.02em; color: var(--ink); }
          .section-sub { margin: 4px 0 0; color: var(--muted); font-size: 11.5px; }
          .section-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; justify-content: flex-end; }
          .btn-outline { height: 34px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--muted); font-size: 11px; font-weight: 650; cursor: pointer; transition: color .16s, border-color .16s, background .16s; }
          .btn-outline:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .btn-outline:disabled { opacity: .5; cursor: not-allowed; }
          .filter-btn svg { width: 14px; height: 14px; flex: none; }
          .filter-btn.active { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .filter-current { color: var(--accent); font-weight: 650; white-space: nowrap; }
          .select-all-btn { height: 34px; padding: 0 11px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--muted); font-size: 11px; font-weight: 650; cursor: pointer; transition: color .16s, border-color .16s, background .16s; }
          .select-all-btn:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .select-all-btn.checked { color: var(--ink); border-color: var(--line-strong); background: var(--panel); }
          .select-all-btn.checked:hover { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .select-all-box { width: 14px; height: 14px; display: grid; place-items: center; flex: none; border: 1.5px solid var(--line-strong); border-radius: 4px; background: var(--panel); color: transparent; transition: border-color .16s, background .16s, color .16s; }
          .select-all-btn:hover .select-all-box { border-color: var(--accent); }
          .select-all-btn.checked .select-all-box { border-color: var(--accent); background: var(--accent); color: var(--accent-fg); }
          .select-all-box svg { width: 10px; height: 10px; display: block; }
          .filter-panel { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 11px; background: var(--panel-2); }
          .filter-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; color: var(--muted); font-size: 11px; font-weight: 650; }
          .filter-options { display: flex; flex-wrap: wrap; gap: 7px; max-height: 220px; overflow-y: auto; padding-right: 2px; }
          .filter-option { height: 30px; padding: 0 10px; display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--muted); font-size: 11px; font-weight: 600; cursor: pointer; transition: color .16s, border-color .16s, background .16s; }
          .filter-option:hover, .filter-option.active { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .filter-count { padding: 1px 5px; border-radius: 5px; background: var(--field); color: var(--faint); font-family: var(--mono); font-size: 9px; line-height: 1.5; }
          .filter-option.active .filter-count { background: var(--panel); color: var(--accent); }
          .add-node-panel { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; padding: 14px; border: 1px solid var(--line); border-radius: 11px; background: var(--panel-2); }
          .add-node-panel .input { background: var(--panel); }
          .add-node-panel .adv-actions { margin-top: 0; }
          .nodes-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; overflow: visible; background: transparent; border: 0; border-radius: 0; box-shadow: none; }
          .node-row { position: relative; display: flex; flex-direction: column; gap: 7px; min-width: 0; padding: 12px 13px 9px; border: 1px solid var(--line); border-radius: 11px; background: var(--panel); box-shadow: 0 4px 14px rgba(30, 43, 80, .035); font-size: 11.5px; cursor: pointer; transition: border-color .15s, box-shadow .15s, background .15s; }
          .node-row:hover { border-color: var(--line-strong); box-shadow: 0 6px 18px rgba(30, 43, 80, .06); }
          .node-row.selected { border-color: #5CC400; background: #C8FF4D; box-shadow: 0 0 0 1px rgba(98, 200, 0, .5), 0 0 20px rgba(170, 255, 70, .4); }
          .node-row.selected:hover { border-color: #4EB300; background: #C8FF4D; box-shadow: 0 0 0 1px rgba(98, 200, 0, .6), 0 0 24px rgba(170, 255, 70, .5); }
          .node-row.selected .node-name,
          .node-row.selected .node-addr { color: #10240A; }
          .node-row.selected .proto,
          .node-row.selected .raw-btn { border-color: rgba(16, 36, 10, .26); background: rgba(255, 255, 255, .52); color: #17310B; }
          .node-row.selected .raw-btn:hover,
          .node-row.selected .raw-btn.active { border-color: #10240A; background: #10240A; color: #D6FF7A; }
          .node-row.selected .text-btn { color: #1D3A0E; }
          .node-row.selected .text-btn:hover { color: #10240A; background: rgba(16, 36, 10, .1); }
          .node-row.selected .text-btn.danger { color: #7C1A0B; }
          .node-row.selected .node-badge { border-color: rgba(16, 36, 10, .22); background: rgba(255, 255, 255, .5); color: #1B360D; }
          .node-row.selected .node-edit { border-top-color: rgba(16, 36, 10, .28); }
          .node-top { display: flex; align-items: center; justify-content: space-between; gap: 7px; min-width: 0; }
          .node-head-actions { display: flex; align-items: center; flex: none; gap: 5px; }
          .raw-btn { height: 22px; padding: 0 7px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); color: var(--muted); font-size: 9.5px; font-weight: 650; line-height: 1; white-space: nowrap; cursor: pointer; transition: color .16s, border-color .16s, background .16s; }
          .raw-btn:hover, .raw-btn.active { color: var(--accent); border-color: var(--accent); background: var(--accent-soft); }
          .raw-popover { position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); z-index: 30; display: flex; flex-direction: column; gap: 4px; padding: 9px 11px; border: 1px solid var(--line-strong); border-radius: 10px; background: var(--panel); box-shadow: 0 10px 28px rgba(15, 25, 50, .18); }
          .raw-popover::after { content: ""; position: absolute; left: 20px; top: 100%; width: 9px; height: 9px; background: var(--panel); border-right: 1px solid var(--line-strong); border-bottom: 1px solid var(--line-strong); transform: translateY(-50%) rotate(45deg); pointer-events: none; }
          .raw-popover-label { color: var(--faint); font-size: 9px; font-weight: 600; letter-spacing: .02em; }
          .raw-link { margin: 0; max-height: 112px; overflow-y: auto; color: var(--ink); font-family: var(--mono); font-size: 10px; line-height: 1.55; word-break: break-all; overflow-wrap: anywhere; user-select: text; }
          .node-name { min-width: 0; color: var(--ink); font-weight: 650; }
          .node-name.truncate { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          .proto { flex: none; padding: 3px 7px; border: 1px solid var(--line); border-radius: 6px; background: var(--field); color: var(--muted); font-family: var(--mono); font-size: 9px; font-weight: 650; letter-spacing: .025em; text-transform: uppercase; }
          .node-addr { flex: 1 1 auto; min-width: 0; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); font-family: var(--mono); font-size: 10px; line-height: 1.5; }
          .node-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
          .node-badges { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
          .node-actions { display: flex; align-items: center; flex: none; gap: 0; margin-left: auto; }
          .node-actions .text-btn { padding: 2px 4px; font-size: 10.5px; line-height: 1.5; }
          .node-badge { padding: 2px 6px; border: 1px solid rgba(19,139,123,.25); border-radius: 5px; background: var(--teal-soft); color: var(--teal); font-size: 9px; font-weight: 650; line-height: 1.5; white-space: nowrap; }
          .node-edit { display: flex; flex-direction: column; gap: 7px; padding-top: 8px; margin-top: 2px; border-top: 1px dashed var(--line); }
          .node-edit .adv-actions { margin-top: 0; }

          /* QR modal */
          .qr-modal { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; padding: 20px; background: rgba(8, 15, 25, .45); backdrop-filter: blur(4px); }
          .qr-card { width: 100%; max-width: 320px; padding: 20px; border: 1px solid var(--line); border-radius: 16px; background: var(--panel); box-shadow: var(--shadow); }
          .qr-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; color: var(--ink); font-size: 12.5px; font-weight: 700; }
          .qr-box { display: grid; place-items: center; min-height: 200px; padding: 12px; border: 1px solid var(--line); border-radius: 11px; background: #FFFFFF; color: #172033; font-family: var(--mono); font-size: 10px; word-break: break-all; }
          .qr-box svg { display: block; width: 100%; height: auto; }
          .qr-url { margin: 10px 0 0; color: var(--muted); font-family: var(--mono); font-size: 10px; word-break: break-all; }

          /* Update toast */
          .update-toast { position: fixed; right: 24px; bottom: 24px; z-index: 70; width: min(360px, calc(100vw - 32px)); }
          .update-card { padding: 15px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); box-shadow: var(--shadow); }
          .update-row { display: flex; align-items: flex-start; gap: 11px; }
          .update-icon { width: 28px; height: 28px; display: grid; place-items: center; flex: none; border-radius: 8px; background: var(--accent-soft); color: var(--accent); }
          .update-icon svg { width: 15px; height: 15px; }
          .update-body { flex: 1; min-width: 0; }
          .update-title { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin: 0; color: var(--ink); font-size: 12.5px; font-weight: 700; }
          .update-version { padding: 2px 6px; border: 1px solid var(--line); border-radius: 5px; background: var(--field); color: var(--accent); font-family: var(--mono); font-size: 9.5px; font-weight: 600; }
          .update-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; font-size: 10.5px; }
          .update-actions a { color: var(--accent); text-decoration: none; font-weight: 600; }
          .update-actions a:hover { text-decoration: underline; }
          .update-sep { width: 1px; height: 10px; background: var(--line); }
          .update-actions button { border: 0; background: transparent; padding: 0; color: var(--muted); font-size: 10.5px; cursor: pointer; }
          .update-actions button:hover { color: var(--ink); }
          .update-close { border: 0; background: transparent; color: var(--faint); padding: 2px 4px; cursor: pointer; font-size: 16px; line-height: 1; }

          .inline-error-banner {
            position: fixed; right: 16px; bottom: 16px; z-index: 90;
            padding: 10px 14px; border: 1px solid var(--danger); border-radius: 10px;
            background: var(--panel); color: var(--danger); font-size: 12px; box-shadow: var(--shadow);
          }

          /* Footer */
          .site-footer { margin-top: 36px; padding: 19px 0 30px; border-top: 1px solid var(--line); }
          .footer-inner { display: flex; align-items: center; justify-content: space-between; gap: 16px; color: var(--faint); font-size: 10.5px; }
          .footer-left { display: flex; align-items: center; gap: 10px; }
          .footer-version { padding: 2px 7px; border: 1px solid var(--line); border-radius: 6px; background: var(--panel); color: var(--muted); font-family: var(--mono); font-size: 9px; text-decoration: none; }
          .footer-version:hover { color: var(--accent); border-color: var(--accent); }
          .footer-links { display: flex; align-items: center; gap: 18px; }
          .footer-links a { color: var(--muted); text-decoration: none; }
          .footer-links a:hover { color: var(--accent); }

          /* Responsive */
          @media (max-width: 1050px) {
            .shell { padding-left: 24px; padding-right: 24px; }
            .workbench { grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: 14px; }
            .panel-input, .panel-output { padding: 21px 20px; }
            .output-row { grid-template-columns: 90px minmax(0,1fr) auto; gap: 8px; }
            .client { padding-left: 8px; }
          }
          @media (max-width: 820px) {
            .workbench { grid-template-columns: 1fr; }
            .panel-input, .panel-output { padding: 23px; }
            .page-head { align-items: flex-start; flex-direction: column; gap: 14px; padding-top: 31px; }
            .page-note { max-width: 560px; }
            .output-note { margin-top: 18px; }
          }
          @media (max-width: 700px) {
            .shell { padding-left: 18px; padding-right: 18px; }
            .brand-tag { display: none; }
            .nav { gap: 1px; }
            .nav-link { padding: 7px 7px; font-size: 12px; }
            .nodes-list { grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
            .section-actions .meta { display: none; }
          }
          @media (max-width: 560px) {
            .shell { padding-left: 14px; padding-right: 14px; }
            .header-inner { height: 60px; gap: 8px; }
            .brand { gap: 6px; }
            .brand-word { font-size: 13.5px; }
            .nav-link { font-size: 11px; padding: 6px 5px; }
            .nav-sep { margin: 0 2px; }
            .lang-btn { padding: 6px 4px; }
            .theme-btn { width: 32px; height: 32px; }
            .page-head { padding: 25px 0 19px; gap: 12px; }
            h1 { font-size: 25px; }
            .page-note { padding: 11px 13px; font-size: 11.5px; }
            .panel-input, .panel-output { padding: 18px 15px; border-radius: 13px; }
            .tabs-row { gap: 6px; }
            .tabs-row .tabs { flex: 1; min-width: 0; width: auto; justify-content: space-between; gap: 2px; }
            .tab { flex: 1; padding: 8px 5px; font-size: 10.5px; }
            .rules-toggle { width: 34px; height: 34px; }
            .preset-group { gap: 5px; }
            .preset { font-size: 10.5px; }
            .rule-grid { gap: 6px; }
            .rule { padding: 7px 8px; font-size: 10.5px; }
            .output-row { grid-template-columns: minmax(0,1fr) auto; gap: 7px 9px; padding: 11px; }
            .client { grid-column: 1 / -1; flex-direction: row; align-items: baseline; gap: 8px; padding-left: 8px; }
            .link-url { grid-column: 1; font-size: 10px; }
            .row-actions { grid-column: 2; grid-row: 2; }
            .copy-btn { padding: 0 8px; }
            .form-grid { grid-template-columns: 1fr; }
            .section-head { align-items: flex-start; flex-direction: column; }
            .section-actions { justify-content: flex-start; }
            .footer-inner { align-items: flex-start; flex-direction: column; gap: 10px; }
            .shortcode-row .btn-outline { margin-left: 0; }
            .update-toast { right: 16px; bottom: 16px; }
          }
          @media (max-width: 380px) {
            .nav-link { display: none; }
            .nav-sep { display: none; }
            .rule-grid { grid-template-columns: 1fr; }
            .shortcode-input { width: 130px; }
          }
          @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after { transition-duration: .01ms !important; animation-duration: .01ms !important; scroll-behavior: auto !important; }
          }
        </style>
        <script>
          const languageSwitchDraftKey = 'sublink_language_switch_draft';

          try {
            const saved = JSON.parse(sessionStorage.getItem(languageSwitchDraftKey));
            sessionStorage.removeItem(languageSwitchDraftKey);
            if (saved?.target === location.pathname + location.search) {
              window.languageSwitchDraft = saved.draft;
            }
          } catch {
            // Language links still work when browser storage is unavailable.
          }

          function appData() {
            return {
              switchLanguage(event) {
                if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

                const target = new URL(location.href);
                target.searchParams.set('lang', event.currentTarget.hreflang);
                const draft = {};
                window.dispatchEvent(new CustomEvent('language-switch', { detail: draft }));
                try {
                  sessionStorage.setItem(languageSwitchDraftKey, JSON.stringify({
                    target: target.pathname + target.search,
                    draft
                  }));
                } catch {
                  // Storage restrictions should not block the language change.
                }
                event.preventDefault();
                location.assign(target.href);
              },
              darkMode: localStorage.getItem('theme') === 'dark' || (!localStorage.getItem('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches),
              toggleDarkMode() {
                this.darkMode = !this.darkMode;
                localStorage.setItem('theme', this.darkMode ? 'dark' : 'light');
                if (this.darkMode) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              },
              init() {
                if (this.darkMode) {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              }
            }
          }

          // Version update checker Alpine.js component
          function updateChecker(currentVersion, apiUrl) {
            return {
              currentVersion: currentVersion,
              latestVersion: '',
              showUpdateToast: false,
              i18n: {
                newVersionAvailable: getUpdateI18n('newVersionAvailable'),
                currentVersion: getUpdateI18n('currentVersion'),
                viewRelease: getUpdateI18n('viewRelease'),
                updateGuide: getUpdateI18n('updateGuide'),
                later: getUpdateI18n('later')
              },
              init() {
                // Check for updates after a short delay to not block initial render
                setTimeout(() => this.checkForUpdates(), 3000);
              },
              async checkForUpdates() {
                try {
                  // Check if user dismissed this version before
                  const dismissedVersion = localStorage.getItem('sublink_dismissed_version');
                  const lastCheck = localStorage.getItem('sublink_last_version_check');
                  const now = Date.now();

                  // Only check once per hour to avoid rate limiting
                  if (lastCheck && (now - parseInt(lastCheck)) < 3600000) {
                    const cachedVersion = localStorage.getItem('sublink_latest_version');
                    if (cachedVersion && cachedVersion !== dismissedVersion && this.compareVersions(cachedVersion, this.currentVersion) > 0) {
                      this.latestVersion = cachedVersion;
                      this.showUpdateToast = true;
                    }
                    return;
                  }

                  const response = await fetch(apiUrl, {
                    headers: { 'Accept': 'application/vnd.github.v3+json' }
                  });

                  if (!response.ok) return;

                  const data = await response.json();
                  const latestVersion = (data.tag_name || '').replace(/^v/, '');

                  // Cache the result
                  localStorage.setItem('sublink_latest_version', latestVersion);
                  localStorage.setItem('sublink_last_version_check', now.toString());

                  // Compare versions
                  if (latestVersion && latestVersion !== dismissedVersion && this.compareVersions(latestVersion, this.currentVersion) > 0) {
                    this.latestVersion = latestVersion;
                    this.showUpdateToast = true;
                  }
                } catch (error) {
                  console.debug('Version check failed:', error.message);
                }
              },
              compareVersions(v1, v2) {
                const parts1 = v1.split('.').map(Number);
                const parts2 = v2.split('.').map(Number);
                for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
                  const p1 = parts1[i] || 0;
                  const p2 = parts2[i] || 0;
                  if (p1 > p2) return 1;
                  if (p1 < p2) return -1;
                }
                return 0;
              },
              dismissUpdate() {
                this.showUpdateToast = false;
                localStorage.setItem('sublink_dismissed_version', this.latestVersion);
              }
            }
          }

          // i18n helper for update checker
          function getUpdateI18n(key) {
            const lang = document.documentElement.lang;
            const translations = {
              'zh-CN': {
                newVersionAvailable: '发现新版本',
                currentVersion: '当前版本',
                viewRelease: '查看更新',
                updateGuide: '更新指南',
                later: '稍后提醒'
              },
              'zh-TW': {
                newVersionAvailable: '發現新版本',
                currentVersion: '當前版本',
                viewRelease: '查看更新',
                updateGuide: '更新指南',
                later: '稍後提醒'
              },
              'en-US': {
                newVersionAvailable: 'New Version Available',
                currentVersion: 'Current',
                viewRelease: 'View Release',
                updateGuide: 'Update Guide',
                later: 'Later'
              },
              'fa': {
                newVersionAvailable: 'نسخه جدید موجود است',
                currentVersion: 'نسخه فعلی',
                viewRelease: 'مشاهده نسخه',
                updateGuide: 'راهنمای به‌روزرسانی',
                later: 'بعداً'
              },
              'ru': {
                newVersionAvailable: 'Доступна новая версия',
                currentVersion: 'Текущая',
                viewRelease: 'Посмотреть',
                updateGuide: 'Руководство по обновлению',
                later: 'Позже'
              }
            };
            const langKey = Object.keys(translations).find(k => lang.startsWith(k.split('-')[0])) || 'en-US';
            return translations[langKey][key] || translations['en-US'][key];
          }
        </script>
      </head>
      <body>
        ${children}
      </body>
    </html>
  `
}
