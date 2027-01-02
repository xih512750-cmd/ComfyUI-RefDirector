/**
 * ComfyUI-RefDirector — Fullscreen Style Gallery & Character Studio Modal CSS (modal layer)
 * Pure native ES Module (zero side effects on import).
 */

export const _RSL_GALLERY_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=";
export const _RSL_GALLERY_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3";

const MODAL_STYLE_ID = "refstyle-gallery-modal-styles-v161";

export function injectModalStyles() {
  if (document.getElementById(MODAL_STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = MODAL_STYLE_ID;
  st.textContent = `
    .rdg-backdrop {
      position: fixed;
      inset: 0;
      z-index: 99990;
      background: rgba(6, 8, 14, 0.80);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 14px;
      box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      color: #e2e8f0;
    }
    .rdg-modal {
      width: min(1600px, 96vw);
      height: min(940px, 92vh);
      background: #10131b;
      border: 1px solid #263042;
      border-radius: 14px;
      box-shadow: 0 28px 80px rgba(0, 0, 0, 0.75);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .rdg-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 18px;
      background: #151924;
      border-bottom: 1px solid #222b3d;
      flex-shrink: 0;
      flex-wrap: wrap;
    }
    .rdg-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .rdg-main-tabs {
      display: inline-flex;
      background: #0c0f16;
      border: 1px solid #263145;
      border-radius: 9px;
      padding: 3px;
      gap: 4px;
    }
    .rdg-main-tab {
      background: transparent;
      border: none;
      color: #94a3b8;
      font-size: 13px;
      font-weight: 700;
      padding: 6px 14px;
      border-radius: 7px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s;
    }
    .rdg-main-tab:hover { color: #e2e8f0; }
    .rdg-main-tab.active {
      background: #1e293b;
      color: #f8fafc;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
    }
    .rdg-main-tab .tab-pill {
      font-size: 10.5px;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.16);
      color: #7dd3fc;
      font-variant-numeric: tabular-nums;
    }
    .rdg-formula-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11.5px;
      color: #cbd5e1;
      background: #0d111a;
      border: 1px solid #222c3f;
      border-radius: 8px;
      padding: 4px 10px;
      max-width: 440px;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .rdg-top-tools {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .rdg-search {
      width: 230px;
      background: #0d1017;
      border: 1px solid #283347;
      color: #f1f5f9;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12.5px;
      outline: none;
    }
    .rdg-search:focus { border-color: #38bdf8; }
    .rdg-btn {
      background: #1b2231;
      color: #e2e8f0;
      border: 1px solid #2e3a50;
      border-radius: 7px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.14s, border-color 0.14s;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
    }
    .rdg-btn:hover { background: #263147; border-color: #4b5e80; }
    .rdg-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .rdg-btn-sm { padding: 3px 8px; font-size: 11px; }
    .rdg-btn-gold {
      background: rgba(245, 158, 11, 0.15);
      border-color: rgba(251, 191, 36, 0.45);
      color: #fde68a;
    }
    .rdg-btn-gold:hover { background: rgba(245, 158, 11, 0.25); }
    .rdg-btn-emerald {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(52, 211, 153, 0.48);
      color: #a7f3d0;
    }
    .rdg-btn-emerald:hover { background: rgba(16, 185, 129, 0.26); }
    .rdg-btn-primary {
      background: linear-gradient(135deg, #059669, #10b981);
      border-color: #34d399;
      color: #ffffff;
      padding: 9px 14px;
      font-size: 13px;
    }
    .rdg-btn-primary:hover { background: linear-gradient(135deg, #047857, #059669); }
    .rdg-catbar {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 8px 18px;
      background: #121620;
      border-bottom: 1px solid #1e2738;
      overflow-x: auto;
      flex-shrink: 0;
    }
    .rdg-cat {
      background: #181e2c;
      border: 1px solid #263145;
      color: #94a3b8;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.14s;
      font-variant-numeric: tabular-nums;
    }
    .rdg-cat:hover { color: #e2e8f0; border-color: #425372; }
    .rdg-cat.active {
      background: rgba(56, 189, 248, 0.16);
      border-color: rgba(56, 189, 248, 0.55);
      color: #e0f2fe;
      font-weight: 600;
    }
    .rdg-cat.active-green {
      background: rgba(16, 185, 129, 0.18);
      border-color: rgba(52, 211, 153, 0.58);
      color: #a7f3d0;
      font-weight: 600;
    }
    .rdg-body {
      flex: 1;
      display: flex;
      min-height: 0;
      overflow: hidden;
    }
    .rdg-left {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
      overflow: hidden;
    }
    .rdg-collector {
      background: #151b28;
      border-bottom: 1px solid #29364d;
      padding: 12px 18px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      flex-shrink: 0;
    }
    .rdg-collector-grid {
      display: grid;
      grid-template-columns: 185px 1fr;
      gap: 14px;
      align-items: start;
    }
    .rdg-drop {
      border: 1.5px dashed #3b4c6b;
      border-radius: 10px;
      background: #0d1119;
      min-height: 150px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 10px;
      cursor: pointer;
      color: #94a3b8;
      font-size: 12px;
      overflow: hidden;
    }
    .rdg-drop:hover, .rdg-drop.dragover { border-color: #60a5fa; color: #e0f2fe; }
    .rdg-drop img { width: 100%; height: 148px; object-fit: cover; border-radius: 6px; }
    .rdg-grid-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 14px 18px 22px;
    }
    .rdg-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(212px, 1fr));
      grid-auto-flow: dense;
      gap: 12px;
    }
    .rdg-card {
      position: relative;
      border-radius: 10px;
      overflow: hidden;
      background: #161b26;
      border: 1.5px solid #232d40;
      cursor: pointer;
      transition: transform 0.16s, border-color 0.16s, box-shadow 0.16s;
      display: flex;
      flex-direction: column;
    }
    .rdg-card:hover {
      transform: translateY(-2px);
      border-color: #4b5e80;
      box-shadow: 0 10px 24px rgba(0, 0, 0, 0.45);
    }
    .rdg-card.selected {
      border-color: #38bdf8;
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.28), 0 12px 26px rgba(0, 0, 0, 0.52);
    }
    .rdg-card-imgwrap {
      position: relative;
      width: 100%;
      aspect-ratio: 4 / 3;
      background: #0b0e14;
      overflow: hidden;
    }
    .rdg-card-imgwrap img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 0.28s ease;
    }
    .rdg-card:hover .rdg-card-imgwrap img { transform: scale(1.045); }
    .rdg-ar-chip {
      position: absolute;
      top: 7px;
      left: 7px;
      z-index: 3;
      padding: 2px 7px;
      border-radius: 6px;
      font-size: 10.5px;
      font-weight: 700;
      backdrop-filter: blur(6px);
      border: 1px solid rgba(255, 255, 255, 0.22);
      cursor: pointer;
      user-select: none;
      font-variant-numeric: tabular-nums;
      transition: transform 0.12s;
    }
    .rdg-ar-chip:hover { transform: scale(1.08); }
    .rdg-ar-v { background: rgba(37, 99, 235, 0.78); color: #eff6ff; }
    .rdg-ar-h { background: rgba(217, 119, 6, 0.78); color: #fffbeb; }
    .rdg-ar-s { background: rgba(124, 58, 237, 0.78); color: #f5f3ff; }
    .rdg-card-top-right {
      position: absolute;
      top: 7px;
      right: 7px;
      z-index: 3;
      display: flex;
      gap: 4px;
    }
    .rdg-mini-badge {
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 10px;
      font-weight: 600;
      background: rgba(12, 16, 24, 0.78);
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.25);
      backdrop-filter: blur(4px);
      font-variant-numeric: tabular-nums;
    }
    .rdg-mini-badge.ok { color: #6ee7b7; border-color: rgba(52, 211, 153, 0.42); }
    .rdg-mini-badge.user { color: #fde68a; border-color: rgba(251, 191, 36, 0.5); }
    .rdg-card-meta {
      padding: 8px 10px 9px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .rdg-card-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #f1f5f9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rdg-card-sub {
      font-size: 11px;
      color: #94a3b8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    /* Merged LoRA-Recipe Stacked Cards & Collapsible Reference Drawer */
    .rdg-card.rdg-stacked {
      box-shadow: 0 3px 0 -1px #1d2638, 0 5px 0 -2px rgba(99, 102, 241, 0.36);
    }
    .rdg-card.rdg-stacked.rdg-expanded {
      border-color: #818cf8;
      box-shadow: 0 0 0 2px rgba(129, 140, 248, 0.32), 0 10px 24px rgba(0, 0, 0, 0.45);
    }
    .rdg-stack-pill {
      position: absolute;
      right: 7px;
      bottom: 7px;
      z-index: 4;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      font-size: 10.5px;
      font-weight: 700;
      color: #e0e7ff;
      background: rgba(30, 27, 75, 0.86);
      border: 1px solid rgba(129, 140, 248, 0.65);
      backdrop-filter: blur(6px);
      cursor: pointer;
      transition: background 0.14s, transform 0.12s, border-color 0.14s;
      font-variant-numeric: tabular-nums;
    }
    .rdg-stack-pill:hover {
      background: rgba(67, 56, 202, 0.94);
      border-color: #a5b4fc;
      transform: translateY(-1px);
    }
    .rdg-stack-pill.open {
      background: rgba(79, 70, 229, 0.94);
      border-color: #c7d2fe;
      color: #ffffff;
    }
    .rdg-stack-thumbs {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-top: 4px;
      padding-top: 5px;
      border-top: 1px dashed rgba(99, 102, 241, 0.25);
    }
    .rdg-stack-thumb {
      width: 30px;
      height: 22px;
      border-radius: 4px;
      overflow: hidden;
      border: 1.5px solid #2a354d;
      padding: 0;
      background: #0b0e14;
      cursor: pointer;
      flex-shrink: 0;
      transition: border-color 0.12s, transform 0.12s;
    }
    .rdg-stack-thumb:hover {
      border-color: #818cf8;
      transform: translateY(-1px);
    }
    .rdg-stack-thumb.active {
      border-color: #38bdf8;
      box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.45);
    }
    .rdg-stack-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .rdg-stack-more {
      font-size: 10px;
      font-weight: 700;
      color: #a5b4fc;
      background: rgba(99, 102, 241, 0.16);
      border: 1px solid rgba(129, 140, 248, 0.35);
      border-radius: 4px;
      padding: 2px 5px;
      cursor: pointer;
      line-height: 1.2;
      margin-left: auto;
    }
    .rdg-stack-more:hover {
      background: rgba(99, 102, 241, 0.3);
      color: #e0e7ff;
    }
    .rdg-stack-drawer {
      grid-column: 1 / -1;
      background: linear-gradient(180deg, rgba(22, 28, 46, 0.96), rgba(15, 19, 31, 0.98));
      border: 1.5px solid rgba(129, 140, 248, 0.48);
      border-radius: 12px;
      padding: 12px 14px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(165, 180, 252, 0.14);
    }
    .rdg-drawer-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(129, 140, 248, 0.22);
    }
    .rdg-drawer-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #e0e7ff;
      display: flex;
      align-items: center;
      gap: 7px;
      flex-wrap: wrap;
    }
    .rdg-drawer-loras {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .rdg-drawer-chip {
      font-size: 10.5px;
      color: #c7d2fe;
      background: rgba(99, 102, 241, 0.15);
      border: 1px solid rgba(129, 140, 248, 0.3);
      border-radius: 999px;
      padding: 1px 7px;
      max-width: 170px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .rdg-stack-subgrid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
      gap: 9px;
    }
    .rdg-subcard {
      position: relative;
      border-radius: 8px;
      overflow: hidden;
      background: #141a26;
      border: 1.5px solid #263248;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      transition: transform 0.14s, border-color 0.14s, box-shadow 0.14s;
    }
    .rdg-subcard:hover {
      transform: translateY(-1px);
      border-color: #6366f1;
    }
    .rdg-subcard.selected {
      border-color: #38bdf8;
      box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.3);
    }
    .rdg-subcard-img {
      position: relative;
      width: 100%;
      aspect-ratio: 4 / 3;
      background: #090c12;
      overflow: hidden;
    }
    .rdg-subcard-img img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .rdg-subcard-meta {
      padding: 6px 8px 7px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .rdg-subcard-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #f1f5f9;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rdg-subcard-sub {
      font-size: 10.2px;
      color: #94a3b8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    /* Inspector Collapsible Sibling Reference Strip */
    .rdg-siblings-box {
      background: #0e1422;
      border: 1px solid rgba(129, 140, 248, 0.38);
      border-radius: 10px;
      padding: 8px 10px;
    }
    .rdg-siblings-box summary {
      cursor: pointer;
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 11.5px;
      font-weight: 700;
      color: #c7d2fe;
      user-select: none;
    }
    .rdg-siblings-box summary::-webkit-details-marker { display: none; }
    .rdg-siblings-box summary::after {
      content: "▾";
      font-size: 11px;
      color: #818cf8;
      transition: transform 0.16s;
    }
    .rdg-siblings-box:not([open]) summary::after {
      transform: rotate(-90deg);
    }
    .rdg-siblings-strip {
      display: flex;
      gap: 7px;
      overflow-x: auto;
      padding: 8px 2px 4px;
      scrollbar-width: thin;
      scrollbar-color: #334155 transparent;
    }
    .rdg-sib-item {
      flex: 0 0 84px;
      display: flex;
      flex-direction: column;
      gap: 3px;
      background: #141b2a;
      border: 1.5px solid #263248;
      border-radius: 7px;
      padding: 3px;
      cursor: pointer;
      transition: border-color 0.14s, transform 0.12s;
      text-align: left;
    }
    .rdg-sib-item:hover {
      border-color: #818cf8;
      transform: translateY(-1px);
    }
    .rdg-sib-item.selected {
      border-color: #38bdf8;
      background: rgba(56, 189, 248, 0.14);
      box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.42);
    }
    .rdg-sib-item img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: 4px;
      display: block;
      background: #080b11;
    }
    .rdg-sib-title {
      font-size: 10px;
      color: #cbd5e1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      padding: 0 1px;
    }
    .rdg-sib-item.selected .rdg-sib-title {
      color: #7dd3fc;
      font-weight: 700;
    }
    /* Dedicated Character Picker Grid (Tab 2) */
    .rdg-char-toolbar {
      padding: 12px 18px;
      background: #121620;
      border-bottom: 1px solid #1e2738;
      display: flex;
      flex-direction: column;
      gap: 9px;
      flex-shrink: 0;
    }
    .rdg-char-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
      gap: 10px;
    }
    .rdg-char-card {
      background: #161b26;
      border: 1.5px solid #232d40;
      border-radius: 10px;
      padding: 11px 12px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 5px;
      transition: border-color 0.14s, background 0.14s, transform 0.12s;
    }
    .rdg-char-card:hover {
      border-color: #4b5e80;
      background: #1b2230;
      transform: translateY(-1px);
    }
    .rdg-char-card.selected {
      border-color: #10b981;
      background: rgba(16, 185, 129, 0.11);
      box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.24);
    }
    .rdg-char-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .rdg-char-name {
      font-size: 13.5px;
      font-weight: 700;
      color: #f8fafc;
    }
    .rdg-char-en {
      font-size: 11px;
      color: #94a3b8;
    }
    .rdg-char-lock {
      font-size: 11px;
      color: #7dd3fc;
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    /* Right Sticky Inspector */
    .rdg-right {
      width: 440px;
      flex-shrink: 0;
      background: #131722;
      border-left: 1px solid #222b3d;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .rdg-right-scroll {
      flex: 1;
      overflow-y: auto;
      padding: 13px 16px;
      display: flex;
      flex-direction: column;
      gap: 11px;
    }
    .rdg-preview-row {
      display: grid;
      grid-template-columns: 155px 1fr;
      gap: 12px;
      align-items: center;
      background: #0d111a;
      border: 1px solid #222c3e;
      border-radius: 10px;
      padding: 9px;
    }
    .rdg-preview-stage {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 132px;
      overflow: hidden;
      background: #080a10;
      border-radius: 7px;
    }
    .rdg-preview-frame {
      max-width: 146px;
      max-height: 126px;
      height: 122px;
      width: auto;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid rgba(56, 189, 248, 0.38);
      transition: aspect-ratio 0.2s ease;
    }
    .rdg-preview-frame img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .rdg-sec-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #94a3b8;
      letter-spacing: 0.25px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .rdg-lora-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 5px 8px;
      border-radius: 7px;
      background: #181e2c;
      border: 1px solid #243045;
      font-size: 11.5px;
    }
    .rdg-lora-row.missing { opacity: 0.65; border-style: dashed; }
    .rdg-lora-name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: #e2e8f0;
    }
    .rdg-num {
      font-variant-numeric: tabular-nums;
      font-size: 11px;
      color: #7dd3fc;
      width: 34px;
      text-align: right;
    }
    /* 3-Block 1:1 Prompt Planner */
    .rdg-planner {
      background: #0f1420;
      border: 1px solid #253249;
      border-radius: 10px;
      padding: 10px 11px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .rdg-roadmap {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
      font-size: 10.5px;
      padding-bottom: 6px;
      border-bottom: 1px solid #1e293b;
    }
    .rdg-step-chip {
      padding: 2px 7px;
      border-radius: 5px;
      font-weight: 700;
    }
    .rdg-s1 { background: rgba(139, 92, 246, 0.18); color: #ddd6fe; border: 1px solid rgba(167, 139, 250, 0.35); }
    .rdg-s2 { background: rgba(16, 185, 129, 0.22); color: #a7f3d0; border: 1px solid rgba(52, 211, 153, 0.52); }
    .rdg-s3 { background: rgba(56, 189, 248, 0.16); color: #bae6fd; border: 1px solid rgba(56, 189, 248, 0.35); }
    .rdg-block {
      border-radius: 8px;
      padding: 8px 9px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }
    .rdg-block-1 {
      background: rgba(139, 92, 246, 0.08);
      border: 1px solid rgba(167, 139, 250, 0.28);
    }
    .rdg-block-2 {
      background: rgba(16, 185, 129, 0.10);
      border: 1.5px solid rgba(52, 211, 153, 0.55);
      box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.12);
    }
    .rdg-block-3 {
      background: rgba(56, 189, 248, 0.07);
      border: 1px solid rgba(56, 189, 248, 0.28);
    }
    .rdg-details > summary {
      cursor: pointer;
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      user-select: none;
    }
    .rdg-details > summary::-webkit-details-marker { display: none; }
    .rdg-details > summary::after {
      content: "展开 ▾";
      font-size: 10.5px;
      font-weight: 600;
      color: #7dd3fc;
      background: rgba(56, 189, 248, 0.12);
      border: 1px solid rgba(56, 189, 248, 0.30);
      border-radius: 999px;
      padding: 1px 7px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .rdg-details[open] > summary::after {
      content: "收起 ▴";
      color: #cbd5e1;
      background: rgba(100, 116, 139, 0.18);
      border-color: rgba(148, 163, 184, 0.32);
    }
    .rdg-encoder-preview {
      background: #0a0d14;
      border: 1px solid #1f2a3d;
      border-radius: 7px;
      padding: 7px 9px;
      font-size: 11px;
      line-height: 1.5;
      max-height: 105px;
      overflow-y: auto;
      word-break: break-word;
    }
    .rdg-enc-t1 { color: #c4b5fd; font-weight: 600; }
    .rdg-enc-t2 { color: #6ee7b7; background: rgba(16, 185, 129, 0.16); padding: 1px 3px; border-radius: 3px; font-weight: 600; }
    .rdg-enc-t3 { color: #94a3b8; }
    .rdg-input, .rdg-select, .rdg-textarea {
      width: 100%;
      box-sizing: border-box;
      background: #0b0e15;
      border: 1px solid #283347;
      color: #f1f5f9;
      border-radius: 7px;
      padding: 6px 9px;
      font-size: 12px;
      outline: none;
      font-family: inherit;
    }
    .rdg-input:focus, .rdg-select:focus, .rdg-textarea:focus { border-color: #38bdf8; }
    .rdg-textarea { min-height: 64px; resize: vertical; line-height: 1.45; }
    .rdg-footer {
      padding: 11px 16px;
      background: #151924;
      border-top: 1px solid #222b3d;
      display: flex;
      flex-direction: column;
      gap: 7px;
      flex-shrink: 0;
    }
    .rdg-toast {
      font-size: 11.5px;
      padding: 6px 9px;
      border-radius: 7px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.35);
      color: #a7f3d0;
      line-height: 1.45;
      white-space: pre-line;
    }
    .rdg-toast.err {
      background: rgba(239, 68, 68, 0.14);
      border-color: rgba(248, 113, 113, 0.4);
      color: #fecaca;
    }
    .rdg-hidden { display: none !important; }
    @media (max-width: 1020px) {
      .rdg-body { flex-direction: column; }
      .rdg-right { width: 100%; max-height: 52%; border-left: none; border-top: 1px solid #222b3d; }
    }
  `;
  document.head.appendChild(st);
}
