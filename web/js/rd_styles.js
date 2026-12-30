/**
 * ComfyUI-RefDirector — Cinema Studio Design System & Sidebar CSS Module (v1.5.0)
 * Pure native ES Module (zero build step).
 */

export const _RD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=";
export const _RD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3";

const STYLE_ID = "refdirector-sidebar-styles-v150";

export function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = `
    .rd-root {
      --rd-bg: #0b0e16;
      --rd-surf-1: #111623;
      --rd-surf-2: #161d2e;
      --rd-surf-3: #1d263b;
      --rd-hairline: rgba(148, 163, 184, 0.14);
      --rd-border-soft: rgba(148, 163, 184, 0.22);
      --rd-border-active: rgba(167, 139, 250, 0.56);
      --rd-text: #e2e8f0;
      --rd-text-hi: #f8fafc;
      --rd-text-muted: #94a3b8;
      --rd-text-dim: #64748b;
      --rd-violet: #8b5cf6;
      --rd-indigo: #6366f1;
      --rd-cyan: #38bdf8;
      --rd-rose: #f472b6;
      --rd-emerald: #34d399;
      --rd-amber: #fbbf24;

      display: flex;
      flex-direction: column;
      height: 100%;
      box-sizing: border-box;
      padding: 11px;
      gap: 9px;
      overflow-y: auto;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif;
      color: var(--rd-text);
      background: var(--rd-bg);
      font-size: 12px;
      scrollbar-width: thin;
      scrollbar-color: rgba(148, 163, 184, 0.25) transparent;
    }
    .rd-root * { box-sizing: border-box; }

    /* Minimal inline SVG icons */
    .rd-ico {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
      display: inline-block;
      vertical-align: -2px;
      stroke: currentColor;
      fill: none;
      stroke-width: 1.85;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .rd-ico-sm { width: 12px; height: 12px; vertical-align: -1.5px; }

    /* Top Header */
    .rd-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 2px 2px 4px;
    }
    .rd-title {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 13.5px;
      font-weight: 700;
      color: var(--rd-text-hi);
      letter-spacing: 0.2px;
    }
    .rd-brand-badge {
      width: 22px;
      height: 22px;
      border-radius: 7px;
      background: linear-gradient(135deg, #6366f1 0%, #a855f7 100%);
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 10px rgba(99, 102, 241, 0.35);
      flex-shrink: 0;
    }
    .rd-ver-tag {
      font-size: 10.5px;
      font-weight: 600;
      color: var(--rd-text-dim);
      background: rgba(148, 163, 184, 0.08);
      border: 1px solid var(--rd-hairline);
      border-radius: 999px;
      padding: 1px 6px;
      cursor: pointer;
      transition: all 0.15s;
    }
    .rd-ver-tag:hover { color: #c4b5fd; border-color: rgba(167, 139, 250, 0.45); }

    /* Pills & Buttons */
    .rd-pill {
      font-size: 10.5px;
      padding: 2px 7px;
      border-radius: 999px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    .rd-pill-ok { background: rgba(16, 185, 129, 0.13); color: #6ee7b7; border: 1px solid rgba(52, 211, 153, 0.28); }
    .rd-pill-warn { background: rgba(245, 158, 11, 0.14); color: #fcd34d; border: 1px solid rgba(251, 191, 36, 0.32); cursor: pointer; }
    .rd-pill-err { background: rgba(239, 68, 68, 0.16); color: #fca5a5; border: 1px solid rgba(248, 113, 113, 0.38); }
    .rd-pill-slot { background: rgba(139, 92, 246, 0.15); color: #ddd6fe; border: 1px solid rgba(167, 139, 250, 0.28); }
    .rd-pill-link { background: rgba(56, 189, 248, 0.13); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.28); }

    .rd-btn-row { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }
    .rd-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      background: var(--rd-surf-2);
      color: var(--rd-text);
      border: 1px solid var(--rd-hairline);
      border-radius: 7px;
      padding: 5px 9px;
      font-size: 11.5px;
      font-weight: 500;
      cursor: pointer;
      transition: background 0.15s, border-color 0.15s, transform 0.1s, box-shadow 0.15s;
    }
    .rd-btn:hover { background: var(--rd-surf-3); border-color: var(--rd-border-soft); color: var(--rd-text-hi); }
    .rd-btn:active { transform: translateY(0.5px); }
    .rd-btn:disabled { opacity: 0.45; cursor: not-allowed; transform: none; }
    .rd-btn-sm { padding: 3px 7px; font-size: 11px; border-radius: 6px; }
    .rd-btn-ghost { background: transparent; border-color: transparent; color: var(--rd-text-muted); }
    .rd-btn-ghost:hover { background: rgba(148, 163, 184, 0.1); border-color: var(--rd-hairline); color: var(--rd-text-hi); }
    .rd-btn-primary {
      background: linear-gradient(135deg, #5b4cf0 0%, #7c3aed 100%);
      border-color: rgba(167, 139, 250, 0.6);
      color: #ffffff;
      font-weight: 600;
      width: 100%;
      padding: 8px 12px;
      font-size: 12.5px;
      border-radius: 8px;
      box-shadow: 0 3px 14px rgba(109, 40, 217, 0.28);
    }
    .rd-btn-primary:hover {
      background: linear-gradient(135deg, #4f46e5 0%, #6d28d9 100%);
      box-shadow: 0 4px 18px rgba(109, 40, 217, 0.42);
    }
    .rd-btn-accent {
      background: linear-gradient(135deg, #059669 0%, #10b981 100%);
      border-color: rgba(52, 211, 153, 0.55);
      color: #ffffff;
      font-weight: 600;
      padding: 7px 11px;
      border-radius: 8px;
      box-shadow: 0 2px 12px rgba(16, 185, 129, 0.24);
    }
    .rd-btn-accent:hover { background: linear-gradient(135deg, #047857 0%, #059669 100%); }
    .rd-btn-queue {
      background: linear-gradient(135deg, #0284c7 0%, #6366f1 100%);
      border-color: rgba(56, 189, 248, 0.55);
      color: #ffffff;
      font-weight: 600;
      padding: 7px 10px;
      border-radius: 8px;
    }
    .rd-btn-queue:hover { filter: brightness(1.08); }
    .rd-btn-danger {
      background: rgba(136, 19, 55, 0.32);
      border-color: rgba(244, 63, 94, 0.4);
      color: #fda4af;
    }
    .rd-btn-danger:hover { background: rgba(136, 19, 55, 0.55); color: #ffe4e6; }

    /* Cards & Form Controls */
    .rd-card {
      background: var(--rd-surf-1);
      border: 1px solid var(--rd-hairline);
      border-radius: 11px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex-shrink: 0;
    }
    .rd-card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .rd-card-title { font-size: 12.5px; font-weight: 700; color: var(--rd-text-hi); }
    .rd-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .rd-field { display: flex; flex-direction: column; gap: 3px; }
    .rd-field label { font-size: 10.5px; color: var(--rd-text-muted); }
    .rd-input, .rd-select, .rd-textarea {
      width: 100%;
      background: rgba(8, 11, 19, 0.85);
      color: #f1f5f9;
      border: 1px solid var(--rd-hairline);
      border-radius: 7px;
      padding: 5px 8px;
      font-size: 11.5px;
      font-family: inherit;
      transition: border-color 0.15s, box-shadow 0.15s;
    }
    .rd-input:focus, .rd-select:focus, .rd-textarea:focus {
      outline: none;
      border-color: rgba(139, 92, 246, 0.65);
      box-shadow: 0 0 0 2px rgba(139, 92, 246, 0.14);
    }
    .rd-textarea {
      resize: vertical;
      min-height: 92px;
      line-height: 1.52;
    }
    .rd-check-row {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11.5px;
      color: #cbd5e1;
      cursor: pointer;
      user-select: none;
    }

    /* Primary Studio Workbench (Ambient Glow, Zero Box-in-Box Noise) */
    .rd-workbench {
      background:
        radial-gradient(120% 55% at 0% 0%, rgba(124, 58, 237, 0.13) 0%, rgba(56, 189, 248, 0.04) 45%, transparent 100%),
        var(--rd-surf-1);
      border: 1px solid rgba(167, 139, 250, 0.24);
      border-radius: 13px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex-shrink: 0;
    }
    .rd-workbench-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    /* Sleek 4-Step Track */
    .rd-stepper {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 3px;
      background: rgba(7, 10, 18, 0.72);
      border: 1px solid var(--rd-hairline);
      border-radius: 9px;
      padding: 3px;
    }
    .rd-step-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--rd-text-dim);
      border-radius: 6px;
      padding: 5px 3px;
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .rd-step-pill:hover { color: #cbd5e1; background: rgba(148, 163, 184, 0.08); }
    .rd-step-pill.active {
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.34), rgba(147, 51, 234, 0.30));
      border-color: rgba(167, 139, 250, 0.62);
      color: #f5f3ff;
      box-shadow: 0 1px 8px rgba(124, 58, 237, 0.22);
    }
    .rd-step-pill.done {
      color: #6ee7b7;
      background: rgba(16, 185, 129, 0.09);
      border-color: rgba(52, 211, 153, 0.22);
    }

    /* Step Blocks — Inactive = Sleek 1-Line Bar, Active = Elevated Focus Surface */
    .rd-step-block {
      background: rgba(10, 14, 24, 0.55);
      border: 1px solid var(--rd-hairline);
      border-radius: 10px;
      padding: 7px 9px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: border-color 0.18s, background 0.18s, box-shadow 0.18s;
    }
    .rd-step-block:not(.active):hover {
      background: rgba(19, 26, 43, 0.72);
      border-color: var(--rd-border-soft);
    }
    .rd-step-block.active {
      background: rgba(15, 21, 36, 0.92);
      border-color: var(--rd-border-active);
      padding: 10px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 4px 18px rgba(0, 0, 0, 0.24);
    }
    .rd-step-summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      cursor: pointer;
      font-size: 11.5px;
    }
    .rd-step-summary-txt {
      color: #cbd5e1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1;
    }
    .rd-sec-label {
      font-size: 10.5px;
      font-weight: 700;
      color: var(--rd-text-muted);
      letter-spacing: 0.3px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    /* LoRA Asset Rows with Thumbnails & Micro-Weight Bar */
    .rd-local-list {
      max-height: 185px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 1px 0;
    }
    .rd-local-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 7px;
      background: rgba(18, 25, 42, 0.76);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 5px 7px;
      font-size: 11px;
      transition: border-color 0.14s, background 0.14s;
    }
    .rd-local-row:hover { background: rgba(24, 33, 55, 0.92); border-color: var(--rd-border-soft); }
    .rd-local-row.selected {
      border-color: rgba(244, 114, 182, 0.65);
      background: rgba(131, 24, 67, 0.22);
    }
    .rd-lora-mini-thumb {
      width: 28px;
      height: 36px;
      border-radius: 5px;
      object-fit: cover;
      flex-shrink: 0;
      background: linear-gradient(135deg, #1b2439, #121828);
      border: 1px solid rgba(148, 163, 184, 0.18);
      transition: transform 0.16s ease;
    }
    .rd-lora-mini-thumb:hover { transform: scale(1.12); }
    .rd-lora-monogram {
      width: 28px;
      height: 36px;
      border-radius: 5px;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 700;
      color: #a5b4fc;
      background: linear-gradient(150deg, rgba(79, 70, 229, 0.24), rgba(15, 23, 42, 0.9));
      border: 1px solid rgba(129, 140, 248, 0.26);
    }
    .rd-lora-monogram.is-char {
      color: #f9a8d4;
      background: linear-gradient(150deg, rgba(219, 39, 119, 0.24), rgba(15, 23, 42, 0.9));
      border-color: rgba(244, 114, 182, 0.32);
    }
    .rd-mini-range {
      width: 58px;
      height: 4px;
      accent-color: #8b5cf6;
      cursor: pointer;
    }

    /* Segmented Tier Controls */
    .rd-tier-group {
      display: inline-flex;
      background: rgba(7, 10, 18, 0.78);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 2px;
      gap: 2px;
    }
    .rd-tier-btn {
      background: transparent;
      border: none;
      color: var(--rd-text-muted);
      font-size: 10.5px;
      font-weight: 500;
      padding: 4px 7px;
      border-radius: 6px;
      cursor: pointer;
      transition: all 0.14s;
    }
    .rd-tier-btn:hover { color: var(--rd-text-hi); }
    .rd-tier-btn.active {
      background: linear-gradient(135deg, #4338ca, #6d28d9);
      color: #f5f3ff;
      font-weight: 600;
      box-shadow: 0 1px 6px rgba(99, 102, 241, 0.28);
    }

    /* Compact 2-Column Switch Pill Cards (Anti-OOC & Micro-Expression) */
    .rd-switch-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .rd-switch-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(11, 16, 29, 0.72);
      border: 1px solid var(--rd-hairline);
      cursor: pointer;
      user-select: none;
      transition: border-color 0.15s, background 0.15s;
    }
    .rd-switch-card:hover { border-color: var(--rd-border-soft); background: rgba(19, 27, 45, 0.86); }
    .rd-switch-card.on {
      border-color: rgba(139, 92, 246, 0.5);
      background: rgba(91, 33, 182, 0.16);
    }
    .rd-switch-meta { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .rd-switch-meta b { font-size: 11px; color: var(--rd-text-hi); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rd-switch-meta span { font-size: 9.5px; color: var(--rd-text-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rd-switch-pill {
      position: relative;
      width: 28px;
      height: 16px;
      border-radius: 999px;
      background: #243047;
      border: 1px solid rgba(148, 163, 184, 0.25);
      flex-shrink: 0;
      transition: background 0.16s, border-color 0.16s;
    }
    .rd-switch-pill::after {
      content: "";
      position: absolute;
      top: 1.5px;
      left: 1.5px;
      width: 11px;
      height: 11px;
      border-radius: 50%;
      background: #cbd5e1;
      transition: transform 0.16s, background 0.16s;
    }
    .rd-switch-card.on .rd-switch-pill {
      background: #7c3aed;
      border-color: #a78bfa;
    }
    .rd-switch-card.on .rd-switch-pill::after {
      transform: translateX(12px);
      background: #ffffff;
    }

    /* Direction Cards */
    .rd-dir-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px;
    }
    .rd-dir-btn {
      background: rgba(17, 24, 41, 0.78);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 7px 8px;
      text-align: left;
      cursor: pointer;
      color: #cbd5e1;
      transition: all 0.15s;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .rd-dir-btn:hover { background: rgba(26, 36, 60, 0.92); border-color: var(--rd-border-soft); }
    .rd-dir-btn.active {
      background: linear-gradient(135deg, rgba(99, 102, 241, 0.30), rgba(147, 51, 234, 0.25));
      border-color: #a78bfa;
      color: #f8fafc;
      box-shadow: 0 2px 10px rgba(124, 58, 237, 0.2);
    }
    .rd-dir-btn b {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 11.5px;
      color: var(--rd-text-hi);
    }
    .rd-dir-btn span { font-size: 10px; color: var(--rd-text-muted); line-height: 1.32; }
    .rd-dir-btn.active span { color: #ddd6fe; }
    .rd-dir-btn-custom {
      width: 100%;
      background: linear-gradient(135deg, rgba(14, 116, 144, 0.18), rgba(79, 70, 229, 0.18));
      border: 1px dashed rgba(125, 211, 252, 0.45);
    }
    .rd-dir-btn-custom.active {
      border-style: solid;
      border-color: #38bdf8;
      background: linear-gradient(135deg, rgba(14, 116, 144, 0.36), rgba(79, 70, 229, 0.32));
    }
    .rd-dir-btn-samevibe {
      width: 100%;
      background: linear-gradient(135deg, rgba(6, 78, 99, 0.24), rgba(17, 24, 39, 0.85));
      border-color: rgba(56, 189, 248, 0.36);
    }
    .rd-dir-btn-samevibe.active {
      border-color: #38bdf8;
      background: linear-gradient(135deg, rgba(8, 145, 178, 0.34), rgba(79, 70, 229, 0.28));
    }
    .rd-dir-btn-delusion {
      width: 100%;
      background: linear-gradient(135deg, rgba(168, 85, 247, 0.22), rgba(245, 158, 11, 0.14));
      border-color: rgba(216, 180, 254, 0.42);
    }
    .rd-dir-btn-delusion:hover {
      border-color: rgba(251, 191, 36, 0.6);
      background: linear-gradient(135deg, rgba(168, 85, 247, 0.30), rgba(245, 158, 11, 0.20));
    }
    .rd-dir-btn-delusion.active {
      border-color: #f59e0b;
      background: linear-gradient(135deg, rgba(147, 51, 234, 0.40), rgba(217, 119, 6, 0.26));
      box-shadow: 0 2px 14px rgba(168, 85, 247, 0.26);
    }
    .rd-delusion-tag {
      background: rgba(245, 158, 11, 0.12);
      border: 1px solid rgba(251, 191, 36, 0.32);
      color: #fde68a;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 10px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.14s;
    }
    .rd-delusion-tag:hover { border-color: #fbbf24; background: rgba(245, 158, 11, 0.22); }
    .rd-delusion-tag.active {
      background: linear-gradient(135deg, rgba(147, 51, 234, 0.52), rgba(217, 119, 6, 0.46));
      border-color: #fbbf24;
      color: #fffbeb;
      font-weight: 700;
    }

    /* Optional Mood/Composition Reference Drop Strip (Step 3) */
    .rd-mood-drop {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 8px;
      background: rgba(9, 13, 24, 0.68);
      border: 1px dashed rgba(148, 163, 184, 0.26);
      cursor: pointer;
      transition: border-color 0.15s, background 0.15s;
    }
    .rd-mood-drop:hover, .rd-mood-drop.dragover {
      border-color: #38bdf8;
      background: rgba(14, 30, 52, 0.72);
    }
    .rd-mood-drop.has-img {
      border-style: solid;
      border-color: rgba(56, 189, 248, 0.55);
      background: rgba(14, 28, 48, 0.85);
    }
    .rd-mood-thumb {
      width: 40px;
      height: 40px;
      border-radius: 6px;
      object-fit: cover;
      border: 1px solid rgba(56, 189, 248, 0.45);
      flex-shrink: 0;
    }

    /* 3-Variant Storyboard Selector Cards (Step 4) */
    .rd-variant-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 5px;
    }
    .rd-variant-card {
      background: rgba(15, 22, 38, 0.82);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 6px 7px;
      cursor: pointer;
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 3px;
      transition: all 0.15s;
    }
    .rd-variant-card:hover { border-color: var(--rd-border-soft); background: rgba(24, 33, 55, 0.94); }
    .rd-variant-card.active {
      background: linear-gradient(155deg, rgba(99, 102, 241, 0.28), rgba(168, 85, 247, 0.22));
      border-color: #a78bfa;
      box-shadow: 0 2px 12px rgba(124, 58, 237, 0.24);
    }
    .rd-variant-tag {
      font-size: 10.5px;
      font-weight: 700;
      color: #e9d5ff;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .rd-variant-slot {
      width: 16px;
      height: 16px;
      border-radius: 4px;
      font-size: 10px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(139, 92, 246, 0.28);
      color: #f5f3ff;
    }
    .rd-variant-card.active .rd-variant-slot { background: #8b5cf6; }
    .rd-variant-desc {
      font-size: 9.8px;
      color: var(--rd-text-muted);
      line-height: 1.35;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .rd-variant-card.active .rd-variant-desc { color: #e2e8f0; }

    /* 3-Block Color-Coded Prompt Breakdown Viewer */
    .rd-blocks-view {
      display: flex;
      flex-direction: column;
      gap: 5px;
      background: rgba(8, 11, 19, 0.82);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 7px;
    }
    .rd-blk-seg {
      border-radius: 6px;
      padding: 5px 7px;
      font-size: 11px;
      line-height: 1.48;
      word-break: break-word;
      border-left: 3px solid transparent;
      background: rgba(17, 24, 39, 0.72);
    }
    .rd-blk-seg-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      font-weight: 700;
      margin-bottom: 2px;
    }
    .rd-blk-guard { border-left-color: #a78bfa; color: #ede9fe; }
    .rd-blk-guard .rd-blk-seg-head { color: #c4b5fd; }
    .rd-blk-subj { border-left-color: #f472b6; color: #fce7f3; }
    .rd-blk-subj .rd-blk-seg-head { color: #f9a8d4; }
    .rd-blk-env { border-left-color: #38bdf8; color: #e0f2fe; }
    .rd-blk-env .rd-blk-seg-head { color: #7dd3fc; }

    /* Module Targeted Re-roll Chips */
    .rd-reroll-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .rd-reroll-chip {
      background: rgba(19, 27, 45, 0.85);
      border: 1px solid var(--rd-hairline);
      color: #cbd5e1;
      border-radius: 999px;
      padding: 3px 8px;
      font-size: 10.5px;
      font-weight: 500;
      cursor: pointer;
      transition: all 0.14s;
    }
    .rd-reroll-chip:hover {
      border-color: rgba(167, 139, 250, 0.6);
      background: rgba(91, 33, 182, 0.24);
      color: #f5f3ff;
    }
    .rd-reroll-chip:disabled { opacity: 0.45; cursor: not-allowed; }

    /* Post-Gen 1-Sentence Surgical Refine Strip */
    .rd-refine-bar {
      background: rgba(10, 16, 28, 0.78);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 6px 7px;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    /* Staged Breathing Progress Indicator */
    @keyframes rdPulse {
      0%, 100% { opacity: 0.45; transform: scale(0.92); }
      50% { opacity: 1; transform: scale(1.12); }
    }
    @keyframes rdShimmer {
      0% { background-position: -200% 0; }
      100% { background-position: 200% 0; }
    }
    .rd-progress-stage {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 10px;
      border-radius: 8px;
      border: 1px solid rgba(139, 92, 246, 0.42);
      background: linear-gradient(
        90deg,
        rgba(79, 70, 229, 0.16) 0%,
        rgba(168, 85, 247, 0.26) 50%,
        rgba(79, 70, 229, 0.16) 100%
      );
      background-size: 200% 100%;
      animation: rdShimmer 2.4s linear infinite;
      color: #ede9fe;
      font-size: 11px;
      font-weight: 500;
    }
    .rd-progress-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #a78bfa;
      box-shadow: 0 0 8px #a78bfa;
      flex-shrink: 0;
      animation: rdPulse 1.3s ease-in-out infinite;
    }

    /* Character Profile Book Drawer */
    .rd-profbook-drawer {
      background: rgba(9, 13, 24, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.34);
      border-radius: 9px;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      max-height: 230px;
      overflow-y: auto;
    }

    /* Director Brief & Conflict Audit & History */
    .rd-dir-brief {
      background: rgba(16, 22, 39, 0.85);
      border: 1px solid rgba(167, 139, 250, 0.32);
      border-radius: 9px;
      padding: 7px 9px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 11px;
      line-height: 1.46;
      color: #e2e8f0;
    }
    .rd-notes-fold {
      margin-top: 2px;
      background: rgba(15, 23, 42, 0.65);
      border: 1px solid var(--rd-hairline);
      border-radius: 6px;
      padding: 4px 7px;
      font-size: 10.5px;
      color: #cbd5e1;
    }
    .rd-notes-fold > summary {
      cursor: pointer;
      color: #c4b5fd;
      font-weight: 600;
      user-select: none;
    }
    .rd-audit-bar {
      background: rgba(120, 53, 15, 0.22);
      border: 1px solid rgba(251, 191, 36, 0.42);
      border-radius: 8px;
      padding: 7px 8px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 11px;
      color: #fde68a;
    }
    .rd-audit-bar.rd-audit-err {
      background: rgba(127, 29, 29, 0.28);
      border-color: rgba(248, 113, 113, 0.52);
      color: #fecaca;
    }
    .rd-audit-item {
      line-height: 1.4;
      padding: 3px 6px;
      border-radius: 5px;
      background: rgba(10, 14, 24, 0.45);
    }
    .rd-history-drawer {
      background: rgba(10, 15, 26, 0.9);
      border: 1px solid var(--rd-hairline);
      border-radius: 8px;
      padding: 7px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      max-height: 210px;
      overflow-y: auto;
    }
    .rd-history-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      background: var(--rd-surf-2);
      border: 1px solid var(--rd-hairline);
      border-radius: 6px;
      padding: 5px 7px;
      font-size: 11px;
    }

    /* Sliders, Toasts, Chips, Details */
    .rd-slider-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 3px;
    }
    .rd-slider-row input[type="range"] { flex: 1; accent-color: #8b5cf6; }
    .rd-slider-val {
      width: 34px;
      text-align: right;
      font-family: Consolas, monospace;
      color: #c4b5fd;
      font-size: 11.5px;
      font-weight: 700;
    }
    .rd-toast {
      padding: 7px 9px;
      border-radius: 8px;
      font-size: 11px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .rd-toast-info { background: rgba(23, 32, 51, 0.9); border: 1px solid rgba(56, 189, 248, 0.25); color: #cbd5e1; }
    .rd-toast-ok { background: rgba(6, 78, 59, 0.42); border: 1px solid rgba(52, 211, 153, 0.55); color: #d1fae5; }
    .rd-toast-err { background: rgba(127, 29, 29, 0.45); border: 1px solid rgba(248, 113, 113, 0.55); color: #fecaca; }
    .rd-sec-note {
      font-size: 10.5px;
      color: #86efac;
      background: rgba(6, 78, 59, 0.28);
      border: 1px solid rgba(52, 211, 153, 0.25);
      border-radius: 7px;
      padding: 6px 8px;
      line-height: 1.45;
    }
    .rd-token-bar {
      font-size: 10.5px;
      color: #93c5fd;
      background: rgba(14, 22, 39, 0.85);
      border: 1px solid rgba(56, 189, 248, 0.22);
      border-radius: 6px;
      padding: 4px 8px;
    }
    .rd-link { color: #60a5fa; text-decoration: none; font-size: 11px; }
    .rd-link:hover { text-decoration: underline; }
    .rd-chip-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin: 4px 0;
    }
    .rd-chip {
      background: var(--rd-surf-2);
      border: 1px solid var(--rd-hairline);
      color: #cbd5e1;
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 10.5px;
      cursor: pointer;
      transition: all 0.13s;
    }
    .rd-chip:hover { background: var(--rd-surf-3); color: #f8fafc; }
    .rd-chip.on, .rd-chip.active { background: #4f46e5; border-color: #818cf8; color: #ffffff; }
    .rd-vibe-chip {
      background: var(--rd-surf-2);
      border: 1px solid var(--rd-hairline);
      color: #cbd5e1;
      border-radius: 999px;
      padding: 2px 7px;
      font-size: 10.5px;
      cursor: pointer;
      transition: all 0.12s;
    }
    .rd-vibe-chip:hover { border-color: #f472b6; color: #fce7f3; }
    .rd-vibe-chip.on {
      background: rgba(236, 72, 153, 0.22);
      border-color: #f472b6;
      color: #fbcfe8;
      font-weight: 600;
    }
    .rd-char-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      max-height: 150px;
      overflow-y: auto;
      padding: 2px 0;
    }
    .rd-char-chip {
      background: rgba(15, 22, 38, 0.9);
      border: 1px solid var(--rd-hairline);
      color: #e2e8f0;
      border-radius: 6px;
      padding: 3px 7px;
      font-size: 10.5px;
      cursor: pointer;
      text-align: left;
      transition: background 0.12s, border-color 0.12s;
    }
    .rd-char-chip:hover { background: #1e2d4a; border-color: #38bdf8; color: #ffffff; }
    .rd-char-chip span { font-size: 9.5px; color: var(--rd-text-muted); }

    /* Offline Collapsible Box */
    .rd-details > summary {
      cursor: pointer;
      color: var(--rd-text-muted);
      font-size: 11px;
      font-weight: 600;
      user-select: none;
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 5px 8px;
      border-radius: 8px;
      background: rgba(17, 23, 37, 0.72);
      border: 1px solid var(--rd-hairline);
      transition: background 0.15s, border-color 0.15s, color 0.15s;
    }
    .rd-details > summary::-webkit-details-marker { display: none; }
    .rd-details > summary:hover {
      background: rgba(28, 38, 60, 0.9);
      border-color: var(--rd-border-soft);
      color: #f8fafc;
    }
    .rd-details > summary::after {
      content: "展开 ▾";
      font-size: 10px;
      font-weight: 600;
      color: #93c5fd;
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid rgba(56, 189, 248, 0.25);
      border-radius: 999px;
      padding: 1px 7px;
      white-space: nowrap;
      flex-shrink: 0;
    }
    .rd-details[open] > summary::after {
      content: "收起 ▴";
      color: #cbd5e1;
      background: rgba(100, 116, 139, 0.16);
      border-color: rgba(148, 163, 184, 0.3);
    }
    .rd-offline-box {
      background: rgba(14, 19, 31, 0.8);
      border: 1px dashed rgba(148, 163, 184, 0.22);
      border-radius: 11px;
      padding: 7px;
      flex-shrink: 0;
    }
    .rd-hidden { display: none !important; }
  `;
  document.head.appendChild(st);
}
