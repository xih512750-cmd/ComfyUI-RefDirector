/**
 * ComfyUI-RefDirector — Cinema Studio Guided 4-Step Visual Director Workbench (v1.5.3)
 *
 * Online-First 4-Step Guided Flow (Primary Stage):
 *   Step 1: Auto-sync canvas LoRA loader with thumbnails & micro weight bars -> confirm Style Base LoRAs
 *   Step 2: Auto-detect Character LoRA -> 4-tier visual grounding + Character Profile Book -> else local LoRA / name search
 *   Step 3: Sleek Canvas Prompt Check -> Outfit Policy & Creativity Dial -> Custom / Same-Vibe / 4 Directions ->
 *           Optional Mood/Composition Ref Image (Ctrl+V) -> Compact 2-Col Anti-OOC & Micro-Expression Switches
 *   Step 4: Auto Workflow Aspect + 3-Storyboard Parallel Divergence + Targeted Block Re-roll + Series Continuity Shoot +
 *           3-Block Color Prompt Viewer + 1-Click Write & Queue + Post-Gen 1-Sentence Surgical Refine
 *
 * Bottom Single Collapsible Box:
 *   Offline Floor Toolbox (0-API · 94 Gallery + 136 Built-in Characters + Offline Outfits)
 */

import { app } from "../../../scripts/app.js";
import { injectStyles } from "./rd_styles.js";
import {
  escapeHtml,
  safeHttpUrl,
  buildApiUrl,
  apiGet,
  apiPost,
  apiDelete,
} from "./rd_api.js";
import {
  readActiveLorasFromCanvas,
  setNodeWidgetVal,
  applyLorasToCanvas,
  findPrimaryPositivePromptWidget,
  readPromptFromCanvas,
  writePromptToCanvas,
  writeNegativePromptToCanvas,
  findClosestRatioPreset,
  findPrimaryResolutionTarget,
  readResolutionFromCanvas,
  applyResolutionToCanvas,
  grabLatestComfyOutput,
  queueCurrentCanvasPrompt,
  pushHistorySnapshot,
  listHistorySnapshots,
  restoreHistorySnapshot,
  hasHistoryUndo,
} from "./rd_canvas.js";
import { openDirectorGalleryModal } from "./rd_gallery_modal.js";

const _RD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=";
const _RD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3";

let _persistedDirectorInstance = null;

const THEME_CHIPS = [
  "古风国韵",
  "校园青春",
  "甜酷街拍",
  "轻奢礼服",
  "海边度假",
  "赛博都市",
  "奇幻童话",
  "运动活力",
];

const DELUSION_FLAVORS = [
  { id: "extreme_framing", label: "🔥 极限构图破局", tip: "不改世界观，把镜头透视、光影反差与动态张力逼到年度画集封面级别" },
  { id: "megastructure_spectacle", label: "🌌 巨物奇观狂想", tip: "把微小日常动作吹成百倍夸张的倒悬都市/万米星云/巨物奇观" },
  { id: "absurd_contrast", label: "🎭 荒诞反差剧场", tip: "事件极度离谱夸张 × 角色微表情极度淡定或得意的强喜剧反差" },
  { id: "minimal_high_impact", label: "✂️ 极简高压暴击", tip: "删掉 40% 冗余铺垫与流水账，只留高爆点核心奇观把爆发权交还给底模" },
];

// Minimal monochrome inline SVG icons (clean studio aesthetic)
const ICO = {
  film: `<svg class="rd-ico" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/></svg>`,
  pen: `<svg class="rd-ico" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  orbit: `<svg class="rd-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a8 8 0 0 0 0-6M4.6 9a8 8 0 0 0 0 6"/><path d="M8.5 4.8a8 8 0 0 1 7 0M15.5 19.2a8 8 0 0 1-7 0"/></svg>`,
  camera: `<svg class="rd-ico" viewBox="0 0 24 24"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`,
  heart: `<svg class="rd-ico" viewBox="0 0 24 24"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
  layers: `<svg class="rd-ico" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  spark: `<svg class="rd-ico" viewBox="0 0 24 24"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z"/></svg>`,
  bolt: `<svg class="rd-ico" viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
  book: `<svg class="rd-ico rd-ico-sm" viewBox="0 0 24 24"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`,
  image: `<svg class="rd-ico" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>`,
  settings: `<svg class="rd-ico rd-ico-sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
};

function renderLoraThumbHtml(relPath, displayName, hasThumb, isChar = false, profileKey = "") {
  const ch = String(displayName || relPath || "?").trim().slice(0, 1).toUpperCase() || "L";
  if (hasThumb && (relPath || profileKey)) {
    const qs = new URLSearchParams();
    if (relPath) qs.set("rel_path", relPath);
    if (profileKey) qs.set("profile_key", profileKey);
    const url = buildApiUrl(`/refdirector/lora_thumb?${qs.toString()}`);
    return `<img class="rd-lora-mini-thumb" src="${escapeHtml(url)}" alt="" loading="lazy" />`;
  }
  return `<span class="rd-lora-monogram ${isChar ? "is-char" : ""}">${escapeHtml(ch)}</span>`;
}

function renderRefDirectorPanel(container) {
  if (!container) return;
  injectStyles();
  if (_persistedDirectorInstance) {
    if (_persistedDirectorInstance.root.parentNode === container) return;
    container.innerHTML = "";
    container.appendChild(_persistedDirectorInstance.root);
    _persistedDirectorInstance.onReattach();
    return;
  }
  container.innerHTML = "";

  const root = document.createElement("div");
  root.className = "rd-root";
  root.dataset.rdSig = _RD_PROVENANCE_ID;
  root.tabIndex = 0;

  const FRONTEND_VERSION = "1.5.3";
  const state = {
    statusData: null,
    cachedConfig: null,
    // Wizard step state (1..4)
    activeStep: 1,
    stepDone: { 1: false, 2: false, 3: false },
    // Step 1: Canvas style base LoRAs (auto-read & confirmed by user)
    canvasLoras: [],
    lastCanvasSig: "",
    selectedGalleryCard: null,
    // Step 2: Character source (canvas_lora | local_lora | ai_name | none)
    charTab: "local",
    charSourceType: "none",
    selectedCharLora: null,
    selectedCharNameInfo: null,
    charProfileInfo: null,
    charRefImageB64: "",
    charProfileEditorOpen: false,
    profileBookOpen: false,
    profileBookItems: [],
    localCharLoras: [],
    localCharShowAll: false,
    charLookupResult: null,
    // Step 3: Canvas prompt check + divergence controls + mood ref image
    canvasPromptText: "",
    canvasPromptNodeName: "",
    canvasPromptConfirmed: "unconfirmed",
    canvasPromptExpanded: false,
    breakOutfit: true,
    autoLowerCharWeight: true,
    creativityLevel: "cinematic", // grounded | cinematic | wild
    useCharacterLore: true,
    direction: "daily_candid",
    themeTag: "古风国韵",
    delusionFlavor: "extreme_framing",
    mood: "auto",
    moodRefImageB64: "",
    enhanceMicroExpr: false,
    exprLoraStatus: null,
    exprLoraWeight: 0.72,
    // Step 4: Storyboards, Blocks, Series, Auto Aspect & Quick Refine
    workflowW: 832,
    workflowH: 1248,
    workflowArId: "2:3",
    workflowNodeName: "",
    storyboard3x: false,
    variants: [],
    activeVariantIdx: 0,
    currentBlocks: { global_guard: "", subject_expression: "", environment_props: "" },
    promptViewMode: "blocks", // "blocks" | "text"
    seriesBeatIndex: 0,
    avoidScenarios: [],
    usedRerollAxes: [],
    rerollCount: 0,
    lastDirectorMeta: null,
    lastLoraAudit: null,
    lastDirectorNegPatch: [],
    sessionTokens: 0,
    progressTimer: null,
    // Bottom Offline Toolbox state
    builtinCatalog: null,
    builtinFidelityFilter: "all",
    builtinFranchiseFilter: "全部",
    outfitCatalog: null,
    selectedOfflineVibe: "daily",
    lastOfflineOutfit: null,
    recentOfflineOutfits: [],
    lastAppliedOfflineOutfitText: "",
    baseModelInitialized: false,
  };

  const BASE_PRESETS = {
    krea2: { id: "krea2", label: "Krea 2", default_prompt_mode: "natural_en" },
    moss: { id: "moss", label: "MOSS-Image", default_prompt_mode: "moss_tags" },
    nai: { id: "nai", label: "NAI (NovelAI V4/V4.5)", default_prompt_mode: "nai_artist" },
    illustrious: { id: "illustrious", label: "Illustrious (IL)", default_prompt_mode: "danbooru_tags" },
    noobai: { id: "noobai", label: "NoobAI", default_prompt_mode: "danbooru_tags" },
    pony: { id: "pony", label: "Pony", default_prompt_mode: "danbooru_tags" },
    flux: { id: "flux", label: "Flux.1 D", default_prompt_mode: "natural_en" },
    sdxl: { id: "sdxl", label: "SDXL 1.0", default_prompt_mode: "danbooru_tags" },
    zimage: { id: "zimage", label: "Z-Image / Qwen", default_prompt_mode: "natural_en" },
    sd15: { id: "sd15", label: "SD 1.5", default_prompt_mode: "danbooru_tags" },
    all: { id: "all", label: "All (全部底模)", default_prompt_mode: "natural_en" },
    custom: { id: "custom", label: "自定义底模", default_prompt_mode: "natural_en" },
  };

  root.innerHTML = `
    <!-- Compact Cinema Studio Header -->
    <div class="rd-header">
      <div class="rd-title">
        <span class="rd-brand-badge">${ICO.film}</span>
        <span>视觉导演</span>
        <span class="rd-ver-tag" data-role="version-tag" data-act="check-update" title="点击检查 GitHub 最新版本">v${FRONTEND_VERSION}</span>
      </div>
      <div class="rd-btn-row" style="gap:4px;">
        <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-profile-book" title="管理已自动存档的角色外貌与身高档案">${ICO.book} 档案本</button>
        <span class="rd-pill rd-pill-slot" data-role="provider-pill" data-act="open-settings-pill" style="cursor:pointer;">检测 API...</span>
        <button type="button" class="rd-btn rd-btn-sm" data-act="settings" data-role="settings-toggle-btn">${ICO.settings} 设置</button>
      </div>
    </div>

    <!-- Auto Update Notice & 1-Click Self-Update Banner -->
    <div data-role="update-banner" class="rd-toast rd-toast-info rd-hidden" style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; border-color:rgba(139,92,246,0.5); background:rgba(91,33,182,0.18); color:#ede9fe;">
      <span data-role="update-text" style="flex:1; min-width:130px;">🆕 发现新版本</span>
      <div class="rd-btn-row" style="gap:4px; flex-wrap:nowrap;">
        <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="apply-update" data-role="apply-update-btn" style="padding:2px 8px; white-space:nowrap;">⬇️ 一键更新</button>
        <a data-role="update-link" class="rd-btn rd-btn-sm rd-link" style="color:#c4b5fd; white-space:nowrap;" href="#" target="_blank" rel="noopener noreferrer">日志 ↗</a>
        <button type="button" class="rd-btn rd-btn-sm" data-act="dismiss-update" title="本次隐藏" style="padding:2px 6px;">✕</button>
      </div>
    </div>

    <!-- Character Profile Book Drawer -->
    <div class="rd-profbook-drawer rd-hidden" data-role="profile-book-drawer"></div>

    <!-- Settings Drawer (Auto-shares RefStyleLoRA API Key) -->
    <div class="rd-card rd-hidden" data-role="settings-drawer">
      <div class="rd-card-head">
        <span class="rd-card-title">⚙️ 在线视觉 API 设置</span>
        <button type="button" class="rd-btn rd-btn-sm" data-act="close-settings">收起</button>
      </div>
      <div class="rd-sec-note">
        🔒 密钥保存在仓外 <code>ComfyUI/user/default/ComfyUI-RefDirector/secrets.json</code>；如已装 <code>ComfyUI-RefStyleLoRA</code> 会自动共享同一份密钥。
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>模型服务商</label>
          <select class="rd-select" data-cfg="active_provider"></select>
        </div>
        <div class="rd-field">
          <label>思考强度（导演深度构思）</label>
          <select class="rd-select" data-cfg="thinking_mode">
            <option value="high">高度思考 · 构思最深</option>
            <option value="low">轻度思考 · 速度均衡</option>
            <option value="disabled">关闭思考 · 极速出词</option>
          </select>
        </div>
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>模型名</label>
          <input class="rd-input" data-cfg="model" placeholder="deepseek-flash" />
        </div>
        <div class="rd-field">
          <label>协议</label>
          <select class="rd-select" data-cfg="protocol">
            <option value="openai">OpenAI 兼容</option>
            <option value="ollama">Ollama 原生</option>
          </select>
        </div>
      </div>
      <div class="rd-field">
        <label>API Base URL</label>
        <input class="rd-input" data-cfg="api_base" placeholder="https://api.deepseek.com/v1" />
      </div>
      <div class="rd-field">
        <label>API Key <span data-role="vlm-key-state" style="color:#6ee7b7;"></span></label>
        <div style="display:flex; gap:6px;">
          <input type="password" class="rd-input" data-cfg="api_key" placeholder="留空保持原密钥或继续共享 RefStyle 密钥" autocomplete="new-password" />
          <button type="button" class="rd-btn rd-btn-danger rd-btn-sm" data-act="clear-vlm-key">清除</button>
        </div>
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>HTTP 代理（可选）</label>
          <input class="rd-input" data-cfg="http_proxy" placeholder="留空走系统代理" />
        </div>
        <div class="rd-field">
          <label>Civitai Key <span data-role="civ-key-state" style="color:#6ee7b7;"></span></label>
          <input type="password" class="rd-input" data-cfg="civitai_api_key" placeholder="可选" autocomplete="new-password" />
        </div>
      </div>
      <div class="rd-btn-row">
        <button type="button" class="rd-btn rd-btn-accent" style="flex:1;" data-act="save-settings">💾 安全保存</button>
        <button type="button" class="rd-btn" data-act="test-api">🔌 测试连通</button>
      </div>
      <div data-role="settings-msg" class="rd-toast rd-toast-info rd-hidden"></div>
    </div>

    <!-- ============================================================ -->
    <!-- PRIMARY STAGE: CINEMA STUDIO 4-STEP DIVERGENCE WORKBENCH     -->
    <!-- ============================================================ -->
    <div class="rd-workbench" data-role="main-workbench">
      <div class="rd-workbench-head">
        <div>
          <div style="font-size:12.5px; font-weight:700; color:#f8fafc;">在线 AI 发散导演台</div>
          <div style="font-size:10px; color:#94a3b8; margin-top:1px;">画布画风 → 锁外貌角色 → 创意方向 → 多分镜与精修</div>
        </div>
        <select class="rd-select" data-in="base_model" style="width:auto; padding:3px 7px; font-size:11px;" title="当前出图底模">
          <option value="krea2">Krea 2</option>
          <option value="moss">MOSS-Image</option>
          <option value="nai">NAI V4/V4.5</option>
          <option value="illustrious">Illustrious</option>
          <option value="noobai">NoobAI</option>
          <option value="pony">Pony</option>
          <option value="flux">Flux.1 D</option>
          <option value="sdxl">SDXL 1.0</option>
          <option value="zimage">Z-Image/Qwen</option>
          <option value="sd15">SD 1.5</option>
        </select>
      </div>

      <!-- Connected 4-Step Track -->
      <div class="rd-stepper" data-role="stepper">
        <button type="button" class="rd-step-pill active" data-act="goto-step" data-step="1">① 画风</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="2">② 角色</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="3">③ 发散</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="4">④ 分镜出图</button>
      </div>

      <!-- ================= STEP 1: STYLE BASE FROM CANVAS ================= -->
      <div class="rd-step-block active" data-role="step-card-1">
        <div class="rd-step-summary" data-act="goto-step" data-step="1">
          <span class="rd-step-summary-txt" data-role="step1-summary"><b>① 画风底子</b> · 读取画布 LoRA</span>
          <span class="rd-pill rd-pill-slot" data-role="step1-badge">进行中</span>
        </div>
        <div data-role="step1-body" style="display:flex; flex-direction:column; gap:7px;">
          <div class="rd-sec-label">
            <span>勾选作为画风基底的 LoRA（可直接微调权重）</span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="scan-canvas-loras" style="white-space:nowrap;">🔄 同步画布</button>
          </div>
          <div data-role="canvas-style-list" style="display:flex; flex-direction:column; gap:5px;"></div>
          <div data-role="gallery-card-banner" class="rd-hidden" style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:rgba(14,165,233,0.12); border:1px solid rgba(56,189,248,0.38); border-radius:7px; padding:5px 8px; font-size:11px; color:#bae6fd;">
            <span data-role="gallery-card-banner-text"></span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="clear-gallery-card" style="padding:1px 6px;">✕</button>
          </div>
          <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="padding:7px 10px;" data-act="confirm-step-1">确认画风底子，选角色 →</button>
        </div>
      </div>

      <!-- ================= STEP 2: CHARACTER & AUTO VISUAL GROUNDING ================= -->
      <div class="rd-step-block" data-role="step-card-2">
        <div class="rd-step-summary" data-act="goto-step" data-step="2">
          <span class="rd-step-summary-txt" data-role="step2-summary"><b>② 角色</b> · 自动识别画布或本机角色</span>
          <span class="rd-pill rd-pill-slot" data-role="step2-badge">待选</span>
        </div>
        <div data-role="step2-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:7px;">
          <div data-role="step2-selected-box" class="rd-hidden"></div>

          <div data-role="step2-picker-wrap" style="display:flex; flex-direction:column; gap:6px;">
            <div style="font-size:10.5px; color:#94a3b8;" data-role="step2-picker-hint">画布暂未挂角色 LoRA，请从本机库挑选或搜角色名：</div>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-char-tab" data-ctab="local">📂 本机 LoRA 库</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-char-tab" data-ctab="search">🔍 输入角色名搜索</button>
            </div>

            <div data-role="char-tab-local" style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px;">
                <input class="rd-input" data-in="local_char_filter" placeholder="搜本机角色文件名（如：Robin / Furina / 胡桃）" />
                <button type="button" class="rd-btn rd-btn-sm" data-act="refresh-local-char-loras" title="重新扫描本机 models/loras/">🔄</button>
              </div>
              <label class="rd-check-row" style="font-size:10.5px; color:#94a3b8;">
                <input type="checkbox" data-in="local_char_show_all" />
                <span>显示全部本地 LoRA（角色未放「角色」目录时勾选）</span>
              </label>
              <div class="rd-local-list" data-role="local-char-list">
                <div style="color:#64748b; font-size:11px; padding:6px;">正在读取本机角色 LoRA...</div>
              </div>
            </div>

            <div data-role="char-tab-search" class="rd-hidden" style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px;">
                <input class="rd-input" data-in="char_search_query" placeholder="输入任意角色名（如：胡桃 / 流萤 / 守岸人）" />
                <button type="button" class="rd-btn rd-btn-sm" data-act="run-char-search" style="white-space:nowrap;">🔍 搜角色</button>
              </div>
              <div data-role="char-search-result" style="display:flex; flex-direction:column; gap:5px;"></div>
            </div>
          </div>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="flex:1; padding:7px 10px;" data-act="confirm-step-2">确认角色，定发散方向 →</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="skip-step-2" title="不固定特定角色，由 AI 自由发挥原创人物">不指定角色</button>
          </div>
        </div>
      </div>

      <!-- ================= STEP 3: DIRECTION + CREATIVITY + MOOD REF + SWITCHES ================= -->
      <div class="rd-step-block" data-role="step-card-3">
        <div class="rd-step-summary" data-act="goto-step" data-step="3">
          <span class="rd-step-summary-txt" data-role="step3-summary"><b>③ 发散方向</b> · 穿搭、方向与氛围参考</span>
          <span class="rd-pill rd-pill-slot" data-role="step3-badge">待选</span>
        </div>
        <div data-role="step3-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:8px;">
          <!-- Sleek Adaptive Canvas Prompt Verification Card -->
          <div data-role="canvas-prompt-check-card"></div>

          <!-- Outfit Policy + Creativity Dial -->
          <div style="display:flex; flex-direction:column; gap:5px;">
            <div class="rd-sec-label"><span>服装策略 & 脑洞跨度</span></div>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-break-outfit" data-break="1">✨ 打破原皮换新穿搭</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-break-outfit" data-break="0">👗 保留原皮服装</button>
            </div>
            <label class="rd-check-row rd-hidden" data-role="auto-lower-char-wrap" style="font-size:10px; color:#fde68a;">
              <input type="checkbox" data-in="auto_lower_char_weight" checked />
              <span>打破原皮时自动将角色权重收敛到 0.72（防拉回原设服装）</span>
            </label>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-creativity" data-crea="grounded" title="克制自然，贴近真实日常质感">稳健日常</button>
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-creativity" data-crea="cinematic" title="强电影反差感 + 自动驱离咖啡馆捧杯等高频套路词">电影反差 · 推荐</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-creativity" data-crea="wild" title="大透视张力、高概念视觉构图与大胆光影">天马行空</button>
            </div>
          </div>

          <!-- Direction Cards (Minimalist Studio SVG Icons) -->
          <div style="display:flex; flex-direction:column; gap:5px;">
            <div class="rd-sec-label"><span>发散方向</span></div>
            <button type="button" class="rd-dir-btn rd-dir-btn-custom" data-act="set-direction" data-dir="custom">
              <b>${ICO.pen} 自定义发散方向（最高上限）</b>
              <span>不受任何模板束缚，直接写你想拍的脑洞、服装或故事瞬间</span>
            </button>
            <textarea class="rd-textarea rd-hidden" data-in="custom_direction" style="min-height:58px; font-size:11px;" placeholder="例：雨夜便利店屋檐下躲雨，手里捧着刚买的热关东煮，回头朝镜头俏皮一笑..."></textarea>

            <button type="button" class="rd-dir-btn rd-dir-btn-samevibe" data-act="set-direction" data-dir="same_vibe_diverge" data-role="same-vibe-dir-btn">
              <b>${ICO.orbit} 同类型视觉发散（保构成美学 · 非 1:1 复刻）</b>
              <span data-role="same-vibe-dir-sub">沿用上方确认后的画布视觉语法，按角色世界观转译符号并重构新构图</span>
            </button>

            <button type="button" class="rd-dir-btn rd-dir-btn-delusion" data-act="set-direction" data-dir="delusion">
              <b>${ICO.bolt} 妄想风格（极限夸张 · 破局思维链）</b>
              <span>把构图与脑洞目标往大了吹，删掉平庸水词，锁死外貌底线逼出封神级张力</span>
            </button>
            <div data-role="delusion-flavor-wrap" class="rd-chip-bar rd-hidden" style="margin:0;"></div>

            <div class="rd-dir-grid">
              <button type="button" class="rd-dir-btn active" data-act="set-direction" data-dir="daily_candid">
                <b>${ICO.camera} 日常抓拍</b>
                <span>街角/书店/天台自然瞬间</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="date_warm">
                <b>${ICO.heart} 温柔约会</b>
                <span>心动光影与甜美眼神互动</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="theme_shoot">
                <b>${ICO.layers} 主题大片</b>
                <span>古风/校园/甜酷/礼服/赛博</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="polish_only">
                <b>${ICO.spark} 保留提神态</b>
                <span>保原氛围，专注升级微表情</span>
              </button>
            </div>

            <div data-role="theme-chips-wrap" class="rd-chip-bar rd-hidden" style="margin:1px 0 0;"></div>
          </div>

          <!-- Optional Mood / Composition Reference Image Drop Strip (NEW v1.5.0!) -->
          <div style="display:flex; flex-direction:column; gap:4px;">
            <div class="rd-mood-drop" data-role="mood-ref-drop" data-act="pick-mood-ref-img" title="点击选择、拖入或按 Ctrl+V 粘贴任意电影构图/光影/穿搭参考图（自动剥离原人物）">
              <div style="display:flex; align-items:center; gap:7px; min-width:0; flex:1;" data-role="mood-ref-inner">
                <span style="color:#38bdf8;">${ICO.image}</span>
                <div style="min-width:0;">
                  <div style="font-size:11px; color:#e2e8f0; font-weight:600;">氛围 / 构图参考图（选填 · 支持拖入或 Ctrl+V）</div>
                  <div style="font-size:9.8px; color:#94a3b8;">自动剥离原人物，仅吸取光影、镜头构图与情绪氛围来发散当前角色</div>
                </div>
              </div>
              <button type="button" class="rd-btn rd-btn-sm rd-hidden" data-role="mood-ref-clear" data-act="clear-mood-ref-img" style="padding:1px 6px; font-size:10px;">✕</button>
              <input type="file" accept="image/*" data-role="mood-ref-input" class="rd-hidden" />
            </div>
          </div>

          <!-- Mood Selector + Compact 2-Column Switch Pill Cards -->
          <div style="display:flex; align-items:center; gap:6px;">
            <label style="font-size:10.5px; color:#94a3b8; white-space:nowrap;">光影气氛</label>
            <select class="rd-select" data-in="dir_mood" style="flex:1; padding:4px 6px; font-size:11px;">
              <option value="auto">🧠 跟着角色性格自动配光（防 OOC · 推荐）</option>
              <option value="bright_energetic">☀️ 明亮元气 · 阳光高饱和</option>
              <option value="gentle_healing">🌸 温柔治愈 · 午后暖光</option>
              <option value="lazy_cozy">☕ 慵懒松弛 · 日常胶片</option>
              <option value="cinematic_cool">🎬 电影质感 · 戏剧光影</option>
              <option value="follow_ref">🎨 顺着画风/参考图气氛走</option>
            </select>
          </div>

          <div class="rd-switch-grid">
            <div class="rd-switch-card on" data-role="lore-switch-card" data-act="toggle-lore-switch" title="开启后会先核对角色真实身高年龄与性格，不给幼态角色塞违和成人服饰；关闭可自由跨界 AU（仍死锁外貌与身高）">
              <div class="rd-switch-meta">
                <b>防 OOC 人设校准</b>
                <span>核对身高与性格</span>
              </div>
              <span class="rd-switch-pill"></span>
            </div>
            <div class="rd-switch-card" data-role="expr-switch-card" data-act="toggle-expr-switch" title="增强微表情生动度并可选挂载 Better Expression LoRA">
              <div class="rd-switch-meta">
                <b>微表情加强</b>
                <span>生动眼神与侧面</span>
              </div>
              <span class="rd-switch-pill"></span>
            </div>
          </div>
          <div data-role="expr-lora-status-box" class="rd-hidden" style="background:rgba(9,13,24,0.72); border:1px solid var(--rd-hairline); border-radius:7px; padding:6px 8px; font-size:10.5px; color:#94a3b8; line-height:1.45;"></div>

          <input class="rd-input" data-in="extra_idea" style="font-size:11px;" placeholder="补充细节（选填）：如「手里端着热拿铁」「稍微有点不好意思」" />

          <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="padding:8px 10px;" data-act="confirm-step-3">下一步：生成分镜与写入画布 →</button>
        </div>
      </div>

      <!-- ================= STEP 4: STORYBOARD 3X + BLOCK REROLL + SERIES + QUICK REFINE ================= -->
      <div class="rd-step-block" data-role="step-card-4">
        <div class="rd-step-summary" data-act="goto-step" data-step="4">
          <span class="rd-step-summary-txt" data-role="step4-summary"><b>④ 分镜生成 & 出图</b></span>
          <span class="rd-pill rd-pill-slot" data-role="step4-badge">待生成</span>
        </div>
        <div data-role="step4-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:7px;">
          <!-- Auto Workflow Aspect + 3-Storyboard Toggle -->
          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px; background:rgba(8,12,22,0.75); border:1px solid var(--rd-hairline); border-radius:7px; padding:5px 7px; font-size:10.5px;">
            <span data-role="workflow-ar-badge" style="color:#a5b4fc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">📐 正在识别画布比例...</span>
            <button type="button" class="rd-btn rd-btn-sm" data-role="storyboard-3x-btn" data-act="toggle-storyboard-3x" style="padding:2px 7px; font-size:10px;" title="一次看图并行输出 A 叙事近景 / B 动态构图 / C 氛围切片 3 组差异分镜，省图 Token">🎬 3组分镜：关</button>
            <button type="button" class="rd-btn rd-btn-sm" style="padding:2px 5px; font-size:10px;" data-act="refresh-workflow-ar" title="重读画布宽高">🔄</button>
          </div>

          <!-- Primary Generation Actions -->
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-primary" style="flex:1.45; padding:8px 10px;" data-act="run-director-generate" data-role="director-run-btn">✨ 生成发散提示词</button>
            <button type="button" class="rd-btn" style="flex:0.75; padding:8px 6px; border-color:rgba(167,139,250,0.45); color:#e9d5ff;" data-act="run-director-reroll" data-role="director-reroll-btn" title="避开刚生成过的场景，换一个全新脑洞">🎲 换脑洞</button>
            <button type="button" class="rd-btn" style="flex:0.8; padding:8px 6px; border-color:rgba(56,189,248,0.45); color:#bae6fd;" data-act="run-series-next" data-role="series-next-btn" disabled title="锁住本次穿搭与视觉语法，续拍同系列下一镜头景别">🎞️ 续拍</button>
          </div>

          <!-- Staged Breathing Progress Indicator -->
          <div data-role="progress-stage" class="rd-progress-stage rd-hidden">
            <span class="rd-progress-dot"></span>
            <span data-role="progress-stage-text">正在核对外貌与画风底子...</span>
          </div>

          <!-- 3-Variant Storyboard Selector (Visible when 3x generated) -->
          <div data-role="storyboard-bar" class="rd-hidden" style="display:flex; flex-direction:column; gap:5px;"></div>

          <!-- Director Story Summary + Collapsible Director Thinking Notes -->
          <div data-role="dir-story-brief" class="rd-dir-brief rd-hidden"></div>

          <!-- Zero-Token LoRA Conflict Safety Bar -->
          <div data-role="lora-audit-bar" class="rd-audit-bar rd-hidden"></div>

          <!-- Module-Level Targeted Re-roll Chips -->
          <div data-role="reroll-part-bar" class="rd-reroll-bar rd-hidden">
            <span style="font-size:10px; color:#94a3b8; font-weight:600;">局部重骰:</span>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="outfit">👗 换穿搭</button>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="expression_pose">😊 换表情动作</button>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="scene_lighting">🌤️ 换场景光影</button>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="camera_angle">📐 换镜头</button>
          </div>

          <!-- Prompt Header + Color-Block / Raw Text Switcher -->
          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" data-role="prompt-view-toggle" data-act="toggle-prompt-view" style="padding:2px 7px; font-size:10px;">🎨 结构色块</button>
              <select class="rd-select" data-pw="style_mode" style="width:auto; padding:2px 5px; font-size:10px;">
                <option value="natural_en">自然英文</option>
                <option value="natural_zh">中文描述</option>
                <option value="moss_tags">MOSS 标签</option>
                <option value="nai_artist">NAI 标签</option>
                <option value="danbooru_tags">Danbooru标签</option>
              </select>
            </div>
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" style="padding:2px 6px; font-size:10px;" data-act="pw-read-canvas">📥 读画布</button>
              <button type="button" class="rd-btn rd-btn-sm" style="padding:2px 6px; font-size:10px;" data-act="pw-copy">复制</button>
            </div>
          </div>

          <!-- 3-Block Color-Coded Prompt Viewer -->
          <div data-role="prompt-blocks-view" class="rd-blocks-view rd-hidden"></div>

          <!-- Editable Pure Prompt Textarea -->
          <textarea class="rd-textarea" data-pw="editor" placeholder="点上方「✨ 生成发散提示词」后，这里会自动填好纯净、带生动微表情与视觉层次的提示词..."></textarea>

          <!-- Primary Write & Queue Action Bar -->
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-accent" style="flex:1.1;" data-act="apply-all">🚀 写入画布</button>
            <button type="button" class="rd-btn rd-btn-queue" style="flex:1;" data-act="apply-and-queue" title="写入 LoRA 与提示词并立即提交 ComfyUI 出图">⚡ 写入并出图</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="undo-canvas-write" data-role="undo-btn" disabled title="撤销上次写入">↩</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-history" data-role="history-btn">📜 历史</button>
          </div>
          <div data-role="history-drawer" class="rd-history-drawer rd-hidden"></div>

          <!-- Post-Gen 1-Sentence Surgical Refine Bar (NEW v1.5.0!) -->
          <div class="rd-refine-bar" data-role="quick-refine-box">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
              <span style="font-size:10.5px; font-weight:600; color:#cbd5e1;">💬 出图后一句话精修（不重跑 4 步）</span>
              <label class="rd-check-row" style="font-size:10px; color:#7dd3fc;">
                <input type="checkbox" data-in="refine_with_output" checked />
                <span>📸 看最新成图</span>
              </label>
            </div>
            <div style="display:flex; gap:5px;">
              <input class="rd-input" data-in="quick_refine_input" style="font-size:11px; padding:4px 7px;" placeholder="如：头发飘动感加大、眼神看向镜头、背景再冷暗一点..." />
              <button type="button" class="rd-btn rd-btn-sm" style="white-space:nowrap; border-color:rgba(56,189,248,0.45); color:#bae6fd;" data-act="run-quick-refine" data-role="quick-refine-btn">✨ 精修</button>
            </div>
          </div>
        </div>
      </div>

      <div data-role="main-msg" class="rd-toast rd-toast-info rd-hidden"></div>
      <div data-role="token-bar" class="rd-token-bar rd-hidden"></div>
    </div>

    <!-- ============================================================ -->
    <!-- BOTTOM COLLAPSED BOX: OFFLINE FLOOR TOOLBOX                  -->
    <!-- ============================================================ -->
    <details class="rd-details rd-offline-box" data-role="offline-toolbox">
      <summary style="color:#94a3b8; font-size:11px;">📦 离线保底工具箱（免 API · 94 画廊 / 136 内置角色 / 固定换装 · 备注：发散有限）</summary>
      <div style="display:flex; flex-direction:column; gap:9px; margin-top:8px;">
        <div style="font-size:10.5px; color:#94a3b8; background:rgba(8,11,19,0.72); border:1px solid var(--rd-hairline); border-radius:6px; padding:5px 7px; line-height:1.4;">
          ℹ️ <b>离线版本说明</b>：未接 API 时可用这里保底出图（94 套画廊 + 136 个内置角色 + 离线穿搭），受限于固定词库<b>创意上限较低</b>；高上限原创大片请使用上方在线导演台。
        </div>

        <div style="display:flex; flex-direction:column; gap:5px; padding-bottom:7px; border-bottom:1px solid var(--rd-hairline);">
          <div style="font-size:11.5px; font-weight:700; color:#7dd3fc;">🏛️ 离线 94 套风格画廊（0 API 直接套用）</div>
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-sm" style="flex:1; border-color:rgba(56,189,248,0.4); color:#bae6fd;" data-act="open-gallery" data-role="gallery-btn">🏛️ 打开 94 套大屏画廊</button>
            <button type="button" class="rd-btn rd-btn-sm" style="border-color:rgba(52,211,153,0.4); color:#a7f3d0;" data-act="open-gallery-chars">🎭 大屏挑内置角色</button>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:5px; padding-bottom:7px; border-bottom:1px solid var(--rd-hairline);">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
            <span style="font-size:11.5px; font-weight:700; color:#f9a8d4;" data-role="offline-char-title">🎭 离线 136 位内置角色（免 LoRA）</span>
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" data-act="extlib-import-btn" style="font-size:10px;">📥 导入词库</button>
              <input type="file" accept=".json,.csv" data-role="extlib-file-input" class="rd-hidden" />
            </div>
          </div>
          <div class="rd-chip-bar" data-role="builtin-fidelity-bar"></div>
          <input class="rd-input" data-in="builtin_char_filter" style="font-size:11px;" placeholder="筛选 136 位内置角色（如：芙宁娜 / 胡桃 / 知更鸟 / 初音）" />
          <div class="rd-chip-bar" data-role="builtin-franchise-bar"></div>
          <div class="rd-char-grid" data-role="builtin-char-grid"></div>
        </div>

        <div style="display:flex; flex-direction:column; gap:5px;">
          <div style="font-size:11.5px; font-weight:700; color:#f472b6;">👗 离线换装预设 & 离线组合抽卡（免 API）</div>
          <div class="rd-chip-bar" data-role="vibe-theme-bar" style="margin:0;"></div>
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-sm" style="flex:1; border-color:rgba(244,114,182,0.45); color:#fbcfe8;" data-act="offline-outfit-draw">🎲 离线随机抽一套穿搭</button>
          </div>
          <div data-role="offline-outfit-result" class="rd-hidden" style="background:rgba(23,17,34,0.85); border:1px solid rgba(244,114,182,0.38); border-radius:6px; padding:6px; font-size:10.5px; display:flex; flex-direction:column; gap:4px;"></div>
          <div style="display:flex; align-items:center; gap:5px;">
            <select class="rd-select" data-in="outfit_preset_select" style="flex:1; padding:3px 6px; font-size:11px;">
              <option value="">从 45 套固定换装预设挑选...</option>
            </select>
            <button type="button" class="rd-btn rd-btn-sm" data-act="apply-offline-preset">套用</button>
          </div>
        </div>
      </div>
    </details>
  `;

  container.appendChild(root);
  const $ = (sel) => root.querySelector(sel);
  const pwEditor = $('[data-pw="editor"]');

  function showToast(role, text, kind = "info") {
    const el = $(`[data-role="${role}"]`);
    if (!el) return;
    el.className = `rd-toast rd-toast-${kind}`;
    el.textContent = text;
    el.classList.remove("rd-hidden");
  }

  function startProgressStage(stages) {
    stopProgressStage();
    const box = $('[data-role="progress-stage"]');
    const txt = $('[data-role="progress-stage-text"]');
    if (!box || !txt) return;
    const list = Array.isArray(stages) && stages.length ? stages : ["正在构思发散画面..."];
    let idx = 0;
    txt.textContent = list[0];
    box.classList.remove("rd-hidden");
    state.progressTimer = setInterval(() => {
      idx = Math.min(list.length - 1, idx + 1);
      txt.textContent = list[idx];
    }, 3600);
  }

  function stopProgressStage() {
    if (state.progressTimer) {
      clearInterval(state.progressTimer);
      state.progressTimer = null;
    }
    $('[data-role="progress-stage"]')?.classList.add("rd-hidden");
  }

  function recordTokens(usage) {
    if (!usage || !Number(usage.total_tokens || 0)) return "";
    const tot = Number(usage.total_tokens || 0);
    state.sessionTokens += tot;
    const tb = $('[data-role="token-bar"]');
    if (tb) {
      tb.textContent = `📊 本次 ${tot.toLocaleString()} Tokens ｜ 累计 ${state.sessionTokens.toLocaleString()}`;
      tb.classList.remove("rd-hidden");
    }
    return `（${tot.toLocaleString()} Tokens）`;
  }

  function getSelectedBaseModelInfo() {
    const id = $('[data-in="base_model"]')?.value || "krea2";
    const p = BASE_PRESETS[id] || BASE_PRESETS.krea2;
    return { ...p, customName: "", displayName: p.label };
  }

  function syncSettingsToggleBtn() {
    const drawer = $('[data-role="settings-drawer"]');
    const btn = $('[data-role="settings-toggle-btn"]');
    if (!drawer || !btn) return;
    btn.innerHTML = drawer.classList.contains("rd-hidden") ? `${ICO.settings} 设置` : `${ICO.settings} 收起`;
  }

  // ===== Auto-Detect Active Workflow Aspect Ratio =====
  function syncActiveWorkflowAspect() {
    const r = readResolutionFromCanvas();
    const badge = $('[data-role="workflow-ar-badge"]');
    if (r.ok && r.width >= 256 && r.height >= 256) {
      state.workflowW = Math.round(r.width);
      state.workflowH = Math.round(r.height);
      state.workflowNodeName = r.nodeName || "";
      const cl = findClosestRatioPreset(state.workflowW, state.workflowH);
      state.workflowArId = cl.preset?.id || (state.workflowW > state.workflowH ? "16:9" : state.workflowW < state.workflowH ? "2:3" : "1:1");
      const ori = state.workflowW > state.workflowH ? "横图" : state.workflowW < state.workflowH ? "竖图" : "方图";
      if (badge) {
        badge.style.color = "#6ee7b7";
        badge.textContent = `📐 画布 ${state.workflowW}×${state.workflowH}（${ori} ${state.workflowArId}）`;
        badge.title = `自动读取自画布节点「${state.workflowNodeName}」`;
      }
    } else if (badge) {
      badge.style.color = "#94a3b8";
      badge.textContent = `📐 默认构图比例 ${state.workflowW}×${state.workflowH}`;
    }
  }

  // ===== Character Profile Book Drawer (NEW v1.5.0!) =====
  async function loadAndRenderProfileBook() {
    const drawer = $('[data-role="profile-book-drawer"]');
    if (!drawer) return;
    drawer.innerHTML = `<div style="font-size:11px; color:#94a3b8;">正在读取已存档角色外貌与身高档案...</div>`;
    try {
      const res = await apiGet("/refdirector/char_profiles");
      state.profileBookItems = res?.ok && Array.isArray(res.items) ? res.items : [];
      renderProfileBookDrawer();
    } catch {
      drawer.innerHTML = `<div style="font-size:11px; color:#fca5a5;">读取角色档案本失败。</div>`;
    }
  }

  function renderProfileBookDrawer() {
    const drawer = $('[data-role="profile-book-drawer"]');
    if (!drawer) return;
    const items = state.profileBookItems || [];
    const head = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding-bottom:4px; border-bottom:1px solid var(--rd-hairline);">
        <span style="font-size:11.5px; font-weight:700; color:#bae6fd;">🪪 我的角色外貌档案本（${items.length} 位）</span>
        <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-profile-book" style="padding:1px 6px; font-size:10px;">收起</button>
      </div>`;
    if (!items.length) {
      drawer.innerHTML = head + `<div style="font-size:10.5px; color:#94a3b8; padding:6px 2px; line-height:1.45;">还没有存档记录——首次用任意本地角色 LoRA 生成时会自动看图提取发色/发型/身高并存入这里，方便一键复用与管理。</div>`;
      return;
    }
    drawer.innerHTML =
      head +
      items
        .map((it, idx) => {
          const thumb = renderLoraThumbHtml(it.rel_path, it.name, it.has_thumb, true, it.profile_key);
          const brief = it.summary_zh || `${it.age_body_lock || ""} ${it.visual_invariants || ""}`.trim().slice(0, 68);
          return `
            <div class="rd-local-row">
              ${thumb}
              <div style="min-width:0; flex:1;">
                <div style="color:#f8fafc; font-weight:600; font-size:11px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(it.name)}${it.franchise ? ` <span style="color:#94a3b8; font-weight:400;">· ${escapeHtml(it.franchise)}</span>` : ""}</div>
                <div style="color:#94a3b8; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(brief)}">${escapeHtml(brief || "已存档外貌档案")}</div>
              </div>
              <div class="rd-btn-row" style="gap:3px; flex-wrap:nowrap;">
                <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" style="padding:2px 7px; font-size:10px;" data-act="apply-profile-book-item" data-pbidx="${idx}">选用</button>
                <button type="button" class="rd-btn rd-btn-sm rd-btn-danger" style="padding:2px 5px; font-size:10px;" data-act="delete-profile-book-item" data-pbkey="${escapeHtml(it.profile_key)}" title="删除该角色缓存档案">✕</button>
              </div>
            </div>`;
        })
        .join("");
  }

  // ===== Guided 4-Step Wizard Navigation & Compact Summaries =====
  function updateStepSummaries() {
    const confirmedStyles = state.canvasLoras.filter((l) => l.role !== "character" && l.role !== "expression" && l.useAsStyle);
    const s1 = $('[data-role="step1-summary"]');
    const b1 = $('[data-role="step1-badge"]');
    if (s1) {
      if (state.selectedGalleryCard) {
        s1.innerHTML = `<b>① 画风</b> · 画廊「${escapeHtml(state.selectedGalleryCard.title)}」`;
      } else if (confirmedStyles.length) {
        const names = confirmedStyles.slice(0, 2).map((x) => x.display_name || x.filename).join(" + ");
        s1.innerHTML = `<b>① 画风</b> · ${confirmedStyles.length} 款（${escapeHtml(names)}${confirmedStyles.length > 2 ? " 等" : ""}）`;
      } else {
        s1.innerHTML = `<b>① 画风</b> · ${state.stepDone[1] ? "纯文字发散" : "等待确认画布 LoRA"}`;
      }
    }
    if (b1) {
      b1.className = state.stepDone[1] ? "rd-pill rd-pill-ok" : "rd-pill rd-pill-slot";
      b1.textContent = state.activeStep === 1 ? "进行中" : state.stepDone[1] ? "✓ 修改" : "待确认";
    }

    const s2 = $('[data-role="step2-summary"]');
    const b2 = $('[data-role="step2-badge"]');
    if (s2) {
      if (state.charSourceType === "canvas_lora" && state.selectedCharLora) {
        s2.innerHTML = `<b>② 角色</b> · 画布「${escapeHtml(state.selectedCharLora.display_name || state.selectedCharLora.filename)}」`;
      } else if (state.charSourceType === "local_lora" && state.selectedCharLora) {
        s2.innerHTML = `<b>② 角色</b> · 本机「${escapeHtml(state.selectedCharLora.display_name || state.selectedCharLora.filename)}」`;
      } else if (state.charSourceType === "ai_name" && state.selectedCharNameInfo) {
        s2.innerHTML = `<b>② 角色</b> · AI「${escapeHtml(state.selectedCharNameInfo.name_zh || state.selectedCharNameInfo.name_en)}」`;
      } else {
        s2.innerHTML = `<b>② 角色</b> · ${state.stepDone[2] ? "不指定（自由原创）" : "等待选定角色"}`;
      }
    }
    if (b2) {
      b2.className = state.stepDone[2] ? "rd-pill rd-pill-ok" : "rd-pill rd-pill-slot";
      b2.textContent = state.activeStep === 2 ? "进行中" : state.stepDone[2] ? "✓ 修改" : "待选";
    }

    const delLbl = (DELUSION_FLAVORS.find((d) => d.id === state.delusionFlavor)?.label || "极限构图破局").replace(/^[^\u4e00-\u9fff]+/, "");
    const dirLabels = {
      custom: "自定义",
      same_vibe_diverge: "同类型发散",
      delusion: `妄想·${delLbl}`,
      daily_candid: "日常抓拍",
      date_warm: "温柔约会",
      theme_shoot: `主题·${state.themeTag}`,
      polish_only: "保留提神态",
    };
    const s3 = $('[data-role="step3-summary"]');
    const b3 = $('[data-role="step3-badge"]');
    if (s3) {
      const wTxt = state.breakOutfit ? "新穿搭" : "原皮";
      const mTxt = state.moodRefImageB64 ? " · +氛围图" : "";
      const eTxt = state.enhanceMicroExpr ? " · +微表情" : "";
      s3.innerHTML = `<b>③ 发散</b> · ${wTxt} · ${escapeHtml(dirLabels[state.direction] || "日常抓拍")}${mTxt}${eTxt}`;
    }
    if (b3) {
      b3.className = state.stepDone[3] ? "rd-pill rd-pill-ok" : "rd-pill rd-pill-slot";
      b3.textContent = state.activeStep === 3 ? "进行中" : state.stepDone[3] ? "✓ 修改" : "待选";
    }

    const b4 = $('[data-role="step4-badge"]');
    if (b4) {
      b4.className = pwEditor.value.trim() ? "rd-pill rd-pill-ok" : "rd-pill rd-pill-slot";
      b4.textContent = state.activeStep === 4 ? "当前步骤" : pwEditor.value.trim() ? "已生成" : "待生成";
    }

    root.querySelectorAll('[data-act="goto-step"]').forEach((p) => {
      if (!p.classList.contains("rd-step-pill")) return;
      const sn = Number(p.getAttribute("data-step"));
      p.classList.toggle("active", sn === state.activeStep);
      p.classList.toggle("done", sn !== state.activeStep && Boolean(state.stepDone[sn]));
    });
  }

  function setActiveStep(stepNum) {
    state.activeStep = Math.max(1, Math.min(4, Number(stepNum) || 1));
    for (let i = 1; i <= 4; i++) {
      const card = $(`[data-role="step-card-${i}"]`);
      const body = $(`[data-role="step${i}-body"]`);
      if (card) card.classList.toggle("active", i === state.activeStep);
      if (body) body.classList.toggle("rd-hidden", i !== state.activeStep);
    }
    if (state.activeStep === 1) silentCheckCanvasLoraDrift();
    if (state.activeStep === 2 && !state.localCharLoras.length) loadLocalCharLoras();
    if (state.activeStep === 3) {
      if (!state.exprLoraStatus) loadExpressionLoraStatus();
      syncCanvasPromptRef(false);
    }
    if (state.activeStep === 4) {
      syncActiveWorkflowAspect();
      renderLoraAuditBar();
    }
    updateStepSummaries();
  }

  // ===== Step 3: Sleek Adaptive Canvas Prompt Verification Card =====
  function syncCanvasPromptRef(forceRefreshFromCanvas = false) {
    const r = readPromptFromCanvas();
    const incoming = r?.ok ? String(r.text || "").trim() : "";
    const nodeName = r?.ok ? String(r.nodeName || "正面提示词") : "";
    if (forceRefreshFromCanvas || !state.canvasPromptText || (incoming && incoming !== state.canvasPromptText && state.canvasPromptConfirmed === "unconfirmed")) {
      const changed = incoming !== state.canvasPromptText;
      state.canvasPromptText = incoming;
      state.canvasPromptNodeName = nodeName;
      if (changed && forceRefreshFromCanvas) state.canvasPromptConfirmed = "unconfirmed";
    }
    renderCanvasPromptCheckCard();
    syncDirectionUI();
  }

  function analyzeCanvasPromptMatch() {
    const txt = (state.canvasPromptText || "").trim();
    if (!txt) return { empty: true, hits: [], status: "empty" };
    const low = txt.toLowerCase();
    const hits = [];
    const seen = new Set();
    const pushHit = (tok) => {
      const clean = String(tok || "").trim();
      if (!clean || clean.length < 3) return;
      const k = clean.toLowerCase();
      if (seen.has(k)) return;
      if (low.includes(k)) { seen.add(k); hits.push(clean); }
    };
    state.canvasLoras
      .filter((l) => l.role !== "character" && l.role !== "expression" && l.useAsStyle)
      .forEach((l) => (l.triggers || []).forEach(pushHit));
    if (state.selectedCharLora) (state.selectedCharLora.triggers || []).forEach(pushHit);
    if (state.selectedCharNameInfo) {
      pushHit(state.selectedCharNameInfo.name_en);
      pushHit(state.selectedCharNameInfo.name_zh);
    }
    return { empty: false, hits: hits.slice(0, 4), status: hits.length > 0 ? "likely_match" : "uncertain" };
  }

  function renderCanvasPromptCheckCard() {
    const card = $('[data-role="canvas-prompt-check-card"]');
    if (!card) return;
    const chk = analyzeCanvasPromptMatch();
    const txt = (state.canvasPromptText || "").trim();
    const isMatch = state.canvasPromptConfirmed === "match" && Boolean(txt);
    const isIgnore = state.canvasPromptConfirmed === "ignore";

    // Ultra-compact 1-line strip when canvas prompt is empty and not expanded!
    if (chk.empty && !state.canvasPromptExpanded) {
      card.style.cssText = "background:rgba(10,15,27,0.68); border:1px solid var(--rd-hairline); border-radius:8px; padding:5px 8px; display:flex; align-items:center; justify-content:space-between; gap:6px;";
      card.innerHTML = `
        <span style="font-size:10.5px; color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📝 画布提示词为空（如需同类型发散可贴参考词）</span>
        <div class="rd-btn-row" style="gap:4px; flex-wrap:nowrap;">
          <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px; font-size:10px;" data-act="toggle-canvas-prompt-expand">手填词</button>
          <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 5px; font-size:10px;" data-act="refresh-canvas-prompt" title="重读画布正面提示词">🔄</button>
        </div>`;
      return;
    }

    let hintHtml = "";
    if (chk.empty) {
      hintHtml = `<span style="color:#94a3b8;">⚪ 粘贴任意参考提示词后点「✅ 是配套的」即可开启同类型视觉发散</span>`;
    } else if (chk.status === "likely_match") {
      hintHtml = `<span style="color:#6ee7b7;">🟢 命中触发词（<code>${escapeHtml(chk.hits.join(", "))}</code>），疑似配套，请确认：</span>`;
    } else {
      hintHtml = `<span style="color:#fde68a;">🟡 未命中当前 LoRA 词（可能是旧词），请确认是否配套：</span>`;
    }

    const previewBody = state.canvasPromptExpanded
      ? `<textarea class="rd-textarea" data-in="canvas_prompt_ref_edit" style="min-height:68px; font-size:10.5px; line-height:1.45;" placeholder="粘贴任意参考提示词用于「同类型视觉发散」...">${escapeHtml(txt)}</textarea>`
      : `<div style="background:rgba(7,10,18,0.85); border:1px solid var(--rd-hairline); border-radius:6px; padding:4px 7px; font-size:10px; color:#cbd5e1; line-height:1.4; max-height:38px; overflow:hidden; word-break:break-word;">${escapeHtml(txt.slice(0, 190))}${txt.length > 190 ? "..." : ""}</div>`;

    card.style.cssText = `background:rgba(10,16,28,0.82); border:1px solid ${isMatch ? "rgba(56,189,248,0.58)" : isIgnore ? "var(--rd-hairline)" : "rgba(148,163,184,0.22)"}; border-radius:8px; padding:7px 8px; display:flex; flex-direction:column; gap:5px;`;
    card.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <span style="font-size:10.5px; font-weight:700; color:#e0f2fe;">📝 画布提示词核对${state.canvasPromptNodeName ? ` <span style="font-weight:400; color:#64748b;">(${escapeHtml(state.canvasPromptNodeName)})</span>` : ""}</span>
        <div class="rd-btn-row" style="gap:4px;">
          <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px; font-size:10px;" data-act="toggle-canvas-prompt-expand">${state.canvasPromptExpanded ? "收起 ▴" : "展开/手填"}</button>
          <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 5px; font-size:10px;" data-act="refresh-canvas-prompt">🔄</button>
        </div>
      </div>
      <div style="font-size:10px; line-height:1.4;">${hintHtml}</div>
      ${previewBody}
      <div class="rd-tier-group" style="display:flex;">
        <button type="button" class="rd-tier-btn ${isMatch ? "active" : ""}" style="flex:1; text-align:center; font-size:10.5px;" data-act="confirm-canvas-prompt" data-cpv="match" ${!txt ? "disabled" : ""}>✅ 是配套的（同类型发散）</button>
        <button type="button" class="rd-tier-btn ${isIgnore ? "active" : ""}" style="flex:1; text-align:center; font-size:10.5px;" data-act="confirm-canvas-prompt" data-cpv="ignore">❌ 不是 / 忽略旧词</button>
      </div>`;

    card.querySelector('[data-in="canvas_prompt_ref_edit"]')?.addEventListener("input", (ev) => {
      state.canvasPromptText = String(ev.target.value || "").trim();
      if (!state.canvasPromptText && state.canvasPromptConfirmed === "match") state.canvasPromptConfirmed = "unconfirmed";
      const matchBtn = card.querySelector('[data-cpv="match"]');
      if (matchBtn) matchBtn.disabled = !state.canvasPromptText;
      syncDirectionUI();
    });
  }

  // ===== Step 1: Auto-Sync & Confirm Canvas LoRAs (with Thumbnails & Micro Weight Bars) =====
  function computeCanvasSig(raw) {
    return (raw || []).map((x) => `${x.rel_path || x.filename}:${Number(x.strength_model ?? 0.5).toFixed(2)}`).join("|");
  }

  function silentCheckCanvasLoraDrift() {
    const raw = readActiveLorasFromCanvas() || [];
    const sig = computeCanvasSig(raw);
    if (sig !== state.lastCanvasSig) {
      scanCanvasLoras(true);
    }
  }

  async function scanCanvasLoras(autoAdvanceChar = true) {
    const raw = readActiveLorasFromCanvas() || [];
    state.lastCanvasSig = computeCanvasSig(raw);
    const relPaths = raw.map((x) => x.rel_path || x.filename).filter(Boolean);
    let inspected = {};
    if (relPaths.length) {
      try {
        const res = await apiPost("/refdirector/inspect_loras", { rel_paths: relPaths });
        if (res?.ok && res.items) inspected = res.items;
      } catch {}
    }

    const prevMap = new Map(state.canvasLoras.map((x) => [x.canvas_raw_name || x.rel_path, x]));
    state.canvasLoras = raw.map((cl) => {
      const key = cl.rel_path || cl.filename;
      const meta = inspected[key] || {};
      const resolvedRel = meta.resolved_rel_path || key;
      const prev = prevMap.get(key) || prevMap.get(resolvedRel);
      const role = prev?.role || meta.suggested_role || (cl.slot === "character" ? "character" : "style");
      return {
        rel_path: resolvedRel,
        canvas_raw_name: key,
        loader_title: cl.loader_title || "",
        filename: meta.filename || cl.filename || key,
        display_name: meta.display_name || cl.display_name || cl.filename || key,
        strength_model: Number(cl.strength_model ?? 0.5),
        strength_clip: Number(cl.strength_clip ?? cl.strength_model ?? 0.5),
        triggers: meta.triggers || [],
        has_thumb: Boolean(meta.has_thumb),
        role,
        useAsStyle: prev ? prev.useAsStyle : role !== "character" && role !== "expression",
      };
    });

    if (autoAdvanceChar) {
      const canvasChar = state.canvasLoras.find((x) => x.role === "character");
      if (canvasChar && (state.charSourceType === "none" || state.charSourceType === "canvas_lora")) {
        const changed = state.selectedCharLora?.rel_path !== canvasChar.rel_path;
        state.charSourceType = "canvas_lora";
        state.selectedCharLora = { ...canvasChar, fromCanvas: true };
        state.stepDone[2] = true;
        if (changed) {
          state.charProfileInfo = null;
          state.charRefImageB64 = "";
          loadCharProfileInfo();
        }
      } else if (!canvasChar && state.charSourceType === "canvas_lora") {
        state.charSourceType = "none";
        state.selectedCharLora = null;
        state.charProfileInfo = null;
        state.charRefImageB64 = "";
        state.stepDone[2] = false;
      }
    }

    const canvasExpr = state.canvasLoras.find((x) => x.role === "expression");
    if (canvasExpr) {
      state.exprLoraWeight = Math.min(0.85, Math.max(0.4, Number(canvasExpr.strength_model || 0.72)));
    }

    renderCanvasStyleList();
    renderStep2CharUI();
    updateStepSummaries();
  }

  function renderCanvasStyleList() {
    const list = $('[data-role="canvas-style-list"]');
    if (!list) return;
    if (!state.canvasLoras.length) {
      list.innerHTML = `<div style="background:rgba(9,13,24,0.7); border:1px dashed var(--rd-border-soft); border-radius:8px; padding:9px; font-size:11px; color:#94a3b8; line-height:1.5;">
        未在画布检测到已启用的 LoRA 加载器。<br/>
        💡 支持 <b>LoraManager / Power Lora Loader / 链式原生 LoraLoader / Krea2 权重器 / CR LoRA Stack</b>；挂好后点「🔄 同步画布」，或直接继续纯文字发散。
      </div>`;
      return;
    }

    list.innerHTML = state.canvasLoras
      .map((l, idx) => {
        const isChar = l.role === "character";
        const isExpr = l.role === "expression";
        const thumb = renderLoraThumbHtml(l.rel_path, l.display_name, l.has_thumb, isChar);
        const roleTag = isChar
          ? `<span class="rd-pill rd-pill-warn" style="font-size:9.5px; padding:1px 5px;">角色</span>`
          : isExpr
            ? `<span class="rd-pill rd-pill-slot" style="font-size:9.5px; padding:1px 5px;">表情</span>`
            : `<span class="rd-pill rd-pill-ok" style="font-size:9.5px; padding:1px 5px;">画风</span>`;
        return `
          <div class="rd-local-row" style="${isChar ? "border-color:rgba(244,114,182,0.42);" : ""}">
            <input type="checkbox" data-cstyle="${idx}" ${l.useAsStyle ? "checked" : ""} ${isChar || isExpr ? "disabled" : ""} style="cursor:pointer;" />
            ${thumb}
            <div style="flex:1; min-width:0; display:flex; flex-direction:column; gap:2px;">
              <div style="color:#f1f5f9; font-weight:600; font-size:11px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(l.rel_path)}">${escapeHtml(l.display_name)}</div>
              <div style="display:flex; align-items:center; gap:5px;">
                <input type="range" class="rd-mini-range" min="0.10" max="1.20" step="0.05" value="${Number(l.strength_model).toFixed(2)}" data-cweight="${idx}" />
                <span data-cwval="${idx}" style="font-family:Consolas,monospace; font-size:10px; color:#c4b5fd; width:28px;">${Number(l.strength_model).toFixed(2)}</span>
                ${roleTag}
              </div>
            </div>
            ${!isExpr ? `<button type="button" class="rd-btn rd-btn-sm rd-btn-ghost" style="padding:2px 5px; font-size:10px;" data-act="toggle-lora-role" data-lidx="${idx}" title="切换此 LoRA 是画风还是角色">${isChar ? "改画风" : "改角色"}</button>` : ""}
          </div>`;
      })
      .join("");

    list.querySelectorAll("[data-cstyle]").forEach((chk) => {
      chk.addEventListener("change", (ev) => {
        const idx = Number(chk.getAttribute("data-cstyle"));
        if (state.canvasLoras[idx]) {
          state.canvasLoras[idx].useAsStyle = ev.target.checked;
          updateStepSummaries();
          renderLoraAuditBar();
        }
      });
    });
    list.querySelectorAll("[data-cweight]").forEach((rng) => {
      rng.addEventListener("input", (ev) => {
        const idx = Number(rng.getAttribute("data-cweight"));
        const v = Number(ev.target.value);
        if (state.canvasLoras[idx]) {
          state.canvasLoras[idx].strength_model = v;
          state.canvasLoras[idx].strength_clip = v;
          const lbl = list.querySelector(`[data-cwval="${idx}"]`);
          if (lbl) lbl.textContent = v.toFixed(2);
          if (state.selectedCharLora && state.selectedCharLora.rel_path === state.canvasLoras[idx].rel_path) {
            state.selectedCharLora.strength_model = v;
            state.selectedCharLora.strength_clip = v;
          }
          renderLoraAuditBar();
        }
      });
    });
  }

  // ===== Step 2: Character Selection & Auto Visual Grounding =====
  async function loadLocalCharLoras() {
    const box = $('[data-role="local-char-list"]');
    const q = ($('[data-in="local_char_filter"]')?.value || "").trim();
    try {
      const res = await apiGet(`/refdirector/local_char_loras?q=${encodeURIComponent(q)}&all=${state.localCharShowAll ? "1" : "0"}`);
      if (res?.ok) {
        state.localCharLoras = res.items || [];
        renderLocalCharLoraList();
      }
    } catch {
      if (box) box.innerHTML = `<div style="color:#fca5a5; font-size:11px; padding:4px;">读取本机 LoRA 失败，请确认 ComfyUI 已重启。</div>`;
    }
  }

  function renderLocalCharLoraList() {
    const box = $('[data-role="local-char-list"]');
    if (!box) return;
    if (!state.localCharLoras.length) {
      box.innerHTML = `<div style="color:#94a3b8; font-size:11px; padding:6px;">本机未匹配到角色 LoRA（可勾选上方「显示全部本地 LoRA」或切右侧搜角色名）。</div>`;
      return;
    }
    const selPath = state.selectedCharLora?.rel_path || "";
    box.innerHTML = state.localCharLoras
      .slice(0, 50)
      .map((it, idx) => {
        const thumb = renderLoraThumbHtml(it.rel_path, it.display_name, it.has_thumb, true);
        return `
          <div class="rd-local-row ${selPath === it.rel_path ? "selected" : ""}">
            ${thumb}
            <div style="min-width:0; flex:1;">
              <div style="color:#f1f5f9; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(it.rel_path)}">${escapeHtml(it.display_name)}</div>
              <div style="color:#64748b; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(it.folder)}${it.triggers?.length ? ` · ${escapeHtml(it.triggers.slice(0, 2).join(", "))}` : ""}</div>
            </div>
            <button type="button" class="rd-btn rd-btn-sm ${selPath === it.rel_path ? "rd-btn-accent" : ""}" data-act="pick-local-char-lora" data-lcidx="${idx}" style="white-space:nowrap;">${selPath === it.rel_path ? "✓ 已选" : "选用"}</button>
          </div>`;
      })
      .join("");
  }

  function getCurrentCharTarget() {
    if ((state.charSourceType === "canvas_lora" || state.charSourceType === "local_lora") && state.selectedCharLora) {
      return {
        rel_path: state.selectedCharLora.rel_path || "",
        name: state.selectedCharLora.display_name || state.selectedCharLora.filename || "",
      };
    }
    if (state.charSourceType === "ai_name" && state.selectedCharNameInfo) {
      return {
        rel_path: "",
        name: state.selectedCharNameInfo.name_zh || state.selectedCharNameInfo.name_en || "",
      };
    }
    return { rel_path: "", name: "" };
  }

  async function loadCharProfileInfo() {
    const tgt = getCurrentCharTarget();
    if (!tgt.rel_path && !tgt.name) {
      state.charProfileInfo = null;
      return;
    }
    try {
      const res = await apiGet(`/refdirector/char_profile?rel_path=${encodeURIComponent(tgt.rel_path)}&name=${encodeURIComponent(tgt.name)}`);
      const nowTgt = getCurrentCharTarget();
      if (nowTgt.rel_path !== tgt.rel_path || nowTgt.name !== tgt.name) return;
      if (res?.ok) {
        state.charProfileInfo = res;
        renderStep2CharUI();
      }
    } catch {}
  }

  function buildCharGroundingHtml(hasLoraChar) {
    const info = state.charProfileInfo;
    const prof = info?.profile || null;
    let statusLine = `<span style="color:#94a3b8;">🔍 正在检测外貌档案与预览图...</span>`;
    if (state.charRefImageB64) {
      statusLine = `<span style="color:#6ee7b7;">🖼️ 已附角色参考图：本次将直接按此图死锁发色、发型与身高！</span>`;
    } else if (prof && (prof.summary_zh || prof.visual_invariants || prof.age_body_lock)) {
      const brief = prof.summary_zh || `${prof.age_body_lock || ""} ${prof.visual_invariants || ""}`.trim().slice(0, 78);
      const srcTag = info.profile_source === "builtin" ? "内置精编" : info.profile_source === "user_edited" ? "已手校" : "已存档";
      statusLine = `<span style="color:#6ee7b7;">🪪 外貌/身高已锁（${srcTag}）：</span><span style="color:#cbd5e1;">${escapeHtml(brief)}</span>`;
    } else if (info?.can_auto_vision) {
      statusLine = `<span style="color:#7dd3fc;">👁️ 首次生成将自动看 LoRA 预览图锁死发色/发型/身高并存档</span>`;
    } else if (info && info.ok && hasLoraChar && !info.can_auto_vision) {
      statusLine = `<span style="color:#fde68a;">⚠️ 未找到此 LoRA 预览图：防盲猜请点右侧「✏️ 纠偏/贴图」贴一张角色图</span>`;
    } else if (!hasLoraChar && state.selectedCharNameInfo) {
      statusLine = `<span style="color:#7dd3fc;">🧠 将按角色名与人设自动校验发色、发型与身高</span>`;
    }

    const editorHtml = state.charProfileEditorOpen
      ? `<div style="margin-top:5px; padding-top:6px; border-top:1px dashed var(--rd-border-soft); display:flex; flex-direction:column; gap:5px;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            ${state.charRefImageB64 ? `<img src="${escapeHtml(state.charRefImageB64)}" style="width:36px; height:36px; object-fit:cover; border-radius:5px; border:1px solid #38bdf8;" />` : ""}
            <button type="button" class="rd-btn rd-btn-sm" data-act="pick-char-ref-img" style="font-size:10.5px;">📷 贴/传角色图（支持 Ctrl+V）</button>
            <input type="file" accept="image/*" data-role="char-ref-input" class="rd-hidden" />
            ${state.charRefImageB64 ? `<button type="button" class="rd-btn rd-btn-sm" data-act="clear-char-ref-img" style="padding:1px 6px; font-size:10px;">✕</button>` : ""}
          </div>
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="age_body_lock" value="${escapeHtml(prof?.age_body_lock || "")}" placeholder="年龄与身高体型（如：petite 140cm young teen girl）" />
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="visual_invariants" value="${escapeHtml(prof?.visual_invariants || "")}" placeholder="死锁外貌特征（如：silver-grey hair, low twin tails, golden eyes）" />
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="lore_personality" value="${escapeHtml(prof?.lore_personality || "")}" placeholder="性格与故事设定（选填，用于防 OOC）" />
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="ooc_taboos" value="${escapeHtml(prof?.ooc_taboos || "")}" placeholder="违和雷区（选填，如：幼态禁穿成人吊带裙）" />
          <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="save-char-profile" style="font-size:10.5px;">💾 保存为永久外貌档案</button>
        </div>`
      : "";

    return `
      <div style="background:rgba(9,14,26,0.78); border:1px solid var(--rd-hairline); border-radius:7px; padding:5px 7px; font-size:10.5px; line-height:1.45;">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:6px;">
          <div style="flex:1; min-width:0;">${statusLine}</div>
          <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-char-profile-edit" style="padding:1px 6px; font-size:10px; white-space:nowrap;">${state.charProfileEditorOpen ? "收起 ▴" : "✏️ 纠偏/贴图"}</button>
        </div>
        ${editorHtml}
      </div>`;
  }

  function wireCharGroundingInputs(selBox) {
    const fileIn = selBox.querySelector('[data-role="char-ref-input"]');
    if (fileIn) {
      fileIn.addEventListener("change", (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            state.charRefImageB64 = reader.result;
            renderStep2CharUI();
          }
        };
        reader.readAsDataURL(f);
      });
    }
  }

  function renderStep2CharUI() {
    const selBox = $('[data-role="step2-selected-box"]');
    const pickWrap = $('[data-role="step2-picker-wrap"]');
    const hint = $('[data-role="step2-picker-hint"]');
    const autoLowWrap = $('[data-role="auto-lower-char-wrap"]');

    const hasLoraChar = (state.charSourceType === "canvas_lora" || state.charSourceType === "local_lora") && state.selectedCharLora;
    if (autoLowWrap) autoLowWrap.classList.toggle("rd-hidden", !(hasLoraChar && state.breakOutfit));

    if (hasLoraChar) {
      const lc = state.selectedCharLora;
      const fromTag = state.charSourceType === "canvas_lora" ? "🟢 已从画布自动识别" : "📂 已选本机角色 LoRA";
      const extraCanvasChars = state.canvasLoras.filter((x) => x.role === "character");
      const multiWarn = extraCanvasChars.length > 1
        ? `<div style="color:#fca5a5; font-size:10px;">🔴 注意：画布同时开了 ${extraCanvasChars.length} 个角色 LoRA，写入时将自动清理多余旧角色。</div>`
        : "";
      const thumb = renderLoraThumbHtml(lc.rel_path, lc.display_name || lc.filename, Boolean(lc.has_thumb || state.charProfileInfo?.has_local_preview || state.charProfileInfo?.has_cached_thumbs), true);
      selBox.innerHTML = `
        <div style="background:rgba(131,24,67,0.14); border:1px solid rgba(244,114,182,0.45); border-radius:9px; padding:8px; display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; align-items:center; gap:8px;">
            ${thumb}
            <div style="min-width:0; flex:1;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                <span style="font-size:10px; color:#6ee7b7; font-weight:600;">${fromTag}</span>
                <button type="button" class="rd-btn rd-btn-sm" data-act="change-step2-char" style="padding:1px 6px; font-size:10px;">换角色</button>
              </div>
              <div style="font-weight:700; color:#fbcfe8; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(lc.display_name || lc.filename)}</div>
              <div style="font-size:10px; color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;"><code>${escapeHtml(lc.filename)}</code>${lc.triggers?.length ? ` · ${escapeHtml(lc.triggers.slice(0, 2).join(", "))}` : ""}</div>
            </div>
          </div>
          <div class="rd-slider-row">
            <span style="font-size:10.5px; color:#94a3b8;">角色权重</span>
            <input type="range" min="0.30" max="1.20" step="0.05" value="${Number(lc.strength_model || 0.80).toFixed(2)}" data-in="step2_char_weight" />
            <span class="rd-slider-val" data-role="step2-char-wval">${Number(lc.strength_model || 0.80).toFixed(2)}</span>
          </div>
          ${multiWarn}
          ${buildCharGroundingHtml(true)}
        </div>`;
      selBox.querySelector('[data-in="step2_char_weight"]')?.addEventListener("input", (ev) => {
        const v = Number(ev.target.value);
        state.selectedCharLora.strength_model = v;
        state.selectedCharLora.strength_clip = v;
        const vl = selBox.querySelector('[data-role="step2-char-wval"]');
        if (vl) vl.textContent = v.toFixed(2);
        renderLoraAuditBar();
      });
      wireCharGroundingInputs(selBox);
      selBox.classList.remove("rd-hidden");
      pickWrap?.classList.add("rd-hidden");
    } else if (state.charSourceType === "ai_name" && state.selectedCharNameInfo) {
      const ci = state.selectedCharNameInfo;
      selBox.innerHTML = `
        <div style="background:rgba(14,165,233,0.10); border:1px solid rgba(56,189,248,0.45); border-radius:9px; padding:8px; display:flex; flex-direction:column; gap:5px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:10px; color:#7dd3fc; font-weight:600;">✨ 不装 LoRA · 在线模型直接锁外貌</span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="change-step2-char" style="padding:1px 6px; font-size:10px;">换角色</button>
          </div>
          <div style="font-weight:700; color:#e0f2fe; font-size:12px;">${escapeHtml(ci.name_zh || ci.name_en)}${ci.name_en && ci.name_en !== ci.name_zh ? ` / ${escapeHtml(ci.name_en)}` : ""}</div>
          ${ci.hair_eye_lock ? `<div style="font-size:10px; color:#94a3b8;">${escapeHtml(ci.hair_eye_lock)}</div>` : ""}
          ${buildCharGroundingHtml(false)}
        </div>`;
      wireCharGroundingInputs(selBox);
      selBox.classList.remove("rd-hidden");
      pickWrap?.classList.add("rd-hidden");
    } else {
      selBox.classList.add("rd-hidden");
      selBox.innerHTML = "";
      pickWrap?.classList.remove("rd-hidden");
      if (hint) hint.textContent = "画布暂未挂角色 LoRA，请从本机库挑选或搜角色名：";
    }
    updateStepSummaries();
  }

  // ===== Step 3: Direction, Mood Ref Image & Compact Switch Pills =====
  function renderMoodRefStrip() {
    const drop = $('[data-role="mood-ref-drop"]');
    const inner = $('[data-role="mood-ref-inner"]');
    const clr = $('[data-role="mood-ref-clear"]');
    if (!drop || !inner) return;
    if (state.moodRefImageB64) {
      drop.classList.add("has-img");
      inner.innerHTML = `
        <img class="rd-mood-thumb" src="${escapeHtml(state.moodRefImageB64)}" alt="" />
        <div style="min-width:0;">
          <div style="font-size:11px; color:#bae6fd; font-weight:600;">已载入氛围 / 构图参考图</div>
          <div style="font-size:9.8px; color:#94a3b8;">自动剥离原人物，仅吸取构图、光影与情绪（点击可更换）</div>
        </div>`;
      clr?.classList.remove("rd-hidden");
    } else {
      drop.classList.remove("has-img");
      inner.innerHTML = `
        <span style="color:#38bdf8;">${ICO.image}</span>
        <div style="min-width:0;">
          <div style="font-size:11px; color:#e2e8f0; font-weight:600;">氛围 / 构图参考图（选填 · 支持拖入或 Ctrl+V）</div>
          <div style="font-size:9.8px; color:#94a3b8;">自动剥离原人物，仅吸取光影、镜头构图与情绪氛围来发散当前角色</div>
        </div>`;
      clr?.classList.add("rd-hidden");
    }
    updateStepSummaries();
  }

  function loadMoodRefFile(file) {
    if (!file || !file.type?.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        state.moodRefImageB64 = reader.result;
        renderMoodRefStrip();
        showToast("main-msg", "🖼️ 已载入氛围/构图参考图！生成时将剥离原人物，仅吸取光影构图氛围。", "ok");
      }
    };
    reader.readAsDataURL(file);
  }

  function renderThemeChips() {
    const wrap = $('[data-role="theme-chips-wrap"]');
    if (!wrap) return;
    wrap.innerHTML = THEME_CHIPS.map(
      (t) => `<button type="button" class="rd-chip ${state.themeTag === t ? "active" : ""}" data-act="pick-theme-tag" data-ttag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
    ).join("");
    wrap.classList.toggle("rd-hidden", state.direction !== "theme_shoot");
  }

  function renderDelusionFlavorChips() {
    const wrap = $('[data-role="delusion-flavor-wrap"]');
    if (!wrap) return;
    wrap.innerHTML = DELUSION_FLAVORS.map(
      (d) => `<button type="button" class="rd-delusion-tag ${state.delusionFlavor === d.id ? "active" : ""}" data-act="pick-delusion-flavor" data-dflav="${escapeHtml(d.id)}" title="${escapeHtml(d.tip)}">${escapeHtml(d.label)}</button>`
    ).join("");
    wrap.classList.toggle("rd-hidden", state.direction !== "delusion");
  }

  function syncSwitchCardsUI() {
    $('[data-role="lore-switch-card"]')?.classList.toggle("on", state.useCharacterLore);
    $('[data-role="expr-switch-card"]')?.classList.toggle("on", state.enhanceMicroExpr);
    const exprBox = $('[data-role="expr-lora-status-box"]');
    if (exprBox) {
      exprBox.classList.toggle("rd-hidden", !state.enhanceMicroExpr);
    }
    updateStepSummaries();
  }

  async function loadExpressionLoraStatus() {
    const box = $('[data-role="expr-lora-status-box"]');
    try {
      const res = await apiGet("/refdirector/expression_lora_status");
      if (!res?.ok) return;
      state.exprLoraStatus = res;
      renderExpressionLoraBox();
    } catch {
      if (box) box.textContent = "未能检测本机表情 LoRA 状态。";
    }
  }

  function renderExpressionLoraBox() {
    const box = $('[data-role="expr-lora-status-box"]');
    const st = state.exprLoraStatus;
    if (!box || !st) return;
    const civ = st.civitai_info || {};
    if (st.installed) {
      box.innerHTML = `
        <div style="color:#6ee7b7;">✅ 本机已装：<code>${escapeHtml(st.filename)}</code>（写入画布时自动挂载）</div>
        <div class="rd-slider-row" style="margin-top:4px;">
          <span style="font-size:10px; color:#94a3b8;">表情权重</span>
          <input type="range" min="0.40" max="0.90" step="0.05" value="${Number(state.exprLoraWeight || 0.72).toFixed(2)}" data-in="expr_lora_weight" />
          <span class="rd-slider-val" data-role="expr-wval">${Number(state.exprLoraWeight || 0.72).toFixed(2)}</span>
        </div>`;
      box.querySelector('[data-in="expr_lora_weight"]')?.addEventListener("input", (ev) => {
        state.exprLoraWeight = Number(ev.target.value);
        const vl = box.querySelector('[data-role="expr-wval"]');
        if (vl) vl.textContent = state.exprLoraWeight.toFixed(2);
        renderLoraAuditBar();
      });
    } else {
      const civUrl = safeHttpUrl(civ.civitai_url || "https://civitai.com/models/3072027?modelVersionId=3506157");
      box.innerHTML = `
        <div style="color:#fde68a;">⚠️ 本机暂未安装微表情 LoRA（<b>${escapeHtml(civ.name || "Better Expression")}</b>）</div>
        <div class="rd-btn-row" style="gap:5px; margin-top:4px;">
          <a class="rd-btn rd-btn-sm rd-link" href="${escapeHtml(civUrl)}" target="_blank" rel="noopener noreferrer" style="border-color:rgba(251,191,36,0.45); color:#fde68a;">🌐 C站原页 ↗</a>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="install-expr-lora" style="padding:2px 8px;">⬇️ 一键安装入库</button>
        </div>
        <div style="color:#94a3b8; font-size:9.8px; margin-top:2px;">暂不安装也可直接强化提示词微表情描写。</div>`;
    }
  }

  // ===== Zero-Token LoRA Conflict & Face-Shield Auditor =====
  const _DARK_RE = /(?:chiaroscuro|drkm4ge|dark[_ -]?mood|dark[_ -]?style|noir|gothic|gloomy|abyss|shadow[_ -]?light|high[_ -]?contrast|暗调|明暗对照|暗黑|深渊)/i;
  const _BRIGHT_RE = /(?:元气|活泼|开朗|阳光|明朗|搞怪|俏皮|治愈|甜美|灿烂|活力|欢快|可爱|午后|咖啡|日系|晴天|白天|日常|约会|cheerful|energetic|sunny|playful|bright|warm|afternoon|cafe|daylight)/i;
  const _DARK_SCENE_RE = /(?:深夜|暗黑|哥特|废墟|雨夜|暗调|赛博夜景|恐怖|暗影|卡拉瓦乔|明暗对照|noir|gothic|midnight|horror|abyss|chiaroscuro|tenebrism|nighttime|dark\s+background|moonlit|neon\s+night)/i;
  const _WHITE_CANVAS_RE = /(?:off-white|clean\s+white|pure\s+white|white\s+background|white\s+canvas|minimalist\s+(?:light|white|cream)|ivory\s+canvas|high-key|sunlit|daylight|极简白底|冷白留白|白色画布)/i;

  function collectActiveLorasForDirector() {
    const out = [];
    const seen = new Set();
    const push = (item) => {
      if (!item?.rel_path) return;
      const k = String(item.rel_path).replace(/\\/g, "/").toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      out.push({ ...item, checked: true });
    };
    state.canvasLoras
      .filter((l) => l.role !== "character" && l.role !== "expression" && l.useAsStyle)
      .forEach((l) => push({ ...l, role: _DARK_RE.test(`${l.filename} ${l.display_name}`) ? "dark_contrast" : "style" }));
    if ((state.charSourceType === "canvas_lora" || state.charSourceType === "local_lora") && state.selectedCharLora) {
      const effW = state.breakOutfit && state.autoLowerCharWeight && state.selectedCharLora.strength_model > 0.78
        ? 0.72
        : Number(state.selectedCharLora.strength_model || 0.8);
      push({ ...state.selectedCharLora, role: "character", strength_model: effW, strength_clip: effW });
    }
    if (state.enhanceMicroExpr && state.exprLoraStatus?.installed && state.exprLoraStatus.rel_path) {
      push({
        rel_path: state.exprLoraStatus.rel_path,
        filename: state.exprLoraStatus.filename,
        display_name: state.exprLoraStatus.display_name || state.exprLoraStatus.filename,
        role: "expression",
        strength_model: Number(state.exprLoraWeight || 0.72),
        strength_clip: Number(state.exprLoraWeight || 0.72),
        triggers: [],
      });
    }
    return out;
  }

  function computeLocalAudit() {
    const enabled = collectActiveLorasForDirector();
    const warnings = [];
    const canvasChars = state.canvasLoras.filter((x) => x.role === "character");
    if (canvasChars.length > 1) {
      warnings.push({
        kind: "multi_char",
        severity: "err",
        title: `画布同时开了 ${canvasChars.length} 个角色 LoRA（易串脸）`,
        detail: "写入画布时会自动清理多余旧角色，只保留主角色。",
      });
    }
    if (state.breakOutfit && state.selectedCharLora && !state.autoLowerCharWeight && state.selectedCharLora.strength_model > 0.78) {
      warnings.push({
        kind: "char_weight_high",
        severity: "warn",
        title: `打破原皮时角色权重偏高（${Number(state.selectedCharLora.strength_model).toFixed(2)}）`,
        detail: "高于 0.78 容易把新衣服拉回原皮，建议降至 0.72。",
        action: "lower_char",
      });
    }
    const sceneHintTxt = `${$('[data-in="custom_direction"]')?.value || ""} ${$('[data-in="extra_idea"]')?.value || ""}`;
    const refPromptConfirmed = state.canvasPromptConfirmed === "match" ? (state.canvasPromptText || "").trim() : "";
    const wantsBright = state.direction === "same_vibe_diverge" && state.mood === "auto"
      ? (_WHITE_CANVAS_RE.test(refPromptConfirmed) && !_DARK_SCENE_RE.test(refPromptConfirmed))
      : ["bright_energetic", "gentle_healing", "lazy_cozy"].includes(state.mood) ||
        (state.mood === "auto" && !_DARK_SCENE_RE.test(sceneHintTxt) && (["daily_candid", "date_warm"].includes(state.direction) || _BRIGHT_RE.test(sceneHintTxt)));
    if (wantsBright) {
      const cap = ["bright_energetic", "gentle_healing"].includes(state.mood) ? 0.18 : 0.22;
      enabled.filter((x) => x.role === "dark_contrast" && x.strength_model > 0.25).forEach((dk) => {
        warnings.push({
          kind: "dark_mood_clash",
          severity: "warn",
          title: `明亮/日常场景下暗调 LoRA 偏高（${dk.strength_model.toFixed(2)}）`,
          detail: `《${dk.display_name}》易把浅发染偏青暗，建议降至 ${cap.toFixed(2)}。`,
          lora_key: dk.rel_path,
          suggested_weight: cap,
          action: "adjust_style",
        });
      });
    }
    if (state.enhanceMicroExpr && state.exprLoraStatus?.installed && state.exprLoraWeight > 0.85) {
      warnings.push({
        kind: "expr_weight_high",
        severity: "warn",
        title: `微表情 LoRA 权重过高（${state.exprLoraWeight.toFixed(2)}）`,
        detail: "高于 0.85 容易表情过夸张，建议调回 0.75。",
        action: "lower_expr",
      });
    }
    const styleItems = enabled.filter((x) => x.role === "style" || x.role === "dark_contrast");
    const styleSum = Number(styleItems.reduce((s, x) => s + Number(x.strength_model || 0), 0).toFixed(2));
    const activeCharItem = enabled.find((x) => x.role === "character");
    if (activeCharItem && styleItems.length) {
      const charW = Number(activeCharItem.strength_model || 0.72);
      const faceCap = Number(Math.min(3.5, Math.max(1.55, charW * 2.2)).toFixed(2));
      if (styleSum > faceCap + 0.08) {
        const ratio = Number((faceCap / styleSum).toFixed(3));
        warnings.push({
          kind: "style_overpower_char",
          severity: "warn",
          title: `画风总权重碾压角色（画风 ${styleSum.toFixed(2)} vs 角色 ${charW.toFixed(2)}）`,
          detail: `建议一键按 ${Math.round(ratio * 100)}% 等比收敛至 ${faceCap.toFixed(2)} 护脸。`,
          scale_ratio: ratio,
          suggested_weight: faceCap,
          action: "scale_down",
        });
      }
    }
    return { has_conflicts: warnings.length > 0, severity: warnings.some((w) => w.severity === "err") ? "err" : warnings.length ? "warn" : "ok", warnings };
  }

  function renderLoraAuditBar() {
    const bar = $('[data-role="lora-audit-bar"]');
    if (!bar) return;
    const audit = computeLocalAudit();
    state.lastLoraAudit = audit;
    if (!audit.has_conflicts) {
      bar.classList.add("rd-hidden");
      bar.innerHTML = "";
      return;
    }
    bar.className = `rd-audit-bar${audit.severity === "err" ? " rd-audit-err" : ""}`;
    bar.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <b>🩺 LoRA 冲突提醒（${audit.warnings.length} 项）</b>
        <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" style="padding:2px 8px; font-size:10px;" data-act="apply-audit-fixes">⚡ 一键护脸调参</button>
      </div>
      ${audit.warnings.map((w) => `<div class="rd-audit-item">${w.severity === "err" ? "🔴" : "⚠️"} <b>${escapeHtml(w.title)}</b>：${escapeHtml(w.detail)}</div>`).join("")}
    `;
    bar.classList.remove("rd-hidden");
  }

  // ===== Step 4: 3-Block Color Viewer, Storyboard Cards, Brief & Actions =====
  function hasStructuredBlocks(blk) {
    return Boolean(blk && (blk.global_guard || blk.subject_expression || blk.environment_props));
  }

  function renderPromptBlocksView() {
    const view = $('[data-role="prompt-blocks-view"]');
    const toggleBtn = $('[data-role="prompt-view-toggle"]');
    const hasBlk = hasStructuredBlocks(state.currentBlocks);
    if (toggleBtn) {
      toggleBtn.textContent = state.promptViewMode === "blocks" && hasBlk ? "📝 切纯文本编辑" : "🎨 切结构色块";
      toggleBtn.disabled = !hasBlk;
    }
    if (!view) return;
    if (!hasBlk || state.promptViewMode !== "blocks") {
      view.classList.add("rd-hidden");
      pwEditor.classList.remove("rd-hidden");
      return;
    }
    const b = state.currentBlocks;
    view.innerHTML = `
      ${b.global_guard ? `<div class="rd-blk-seg rd-blk-guard"><div class="rd-blk-seg-head"><span>🟣 角色触发 · 身高外貌死锁 · 景别</span></div><div>${escapeHtml(b.global_guard)}</div></div>` : ""}
      ${b.subject_expression ? `<div class="rd-blk-seg rd-blk-subj"><div class="rd-blk-seg-head"><span>🌸 穿搭 · 姿势 · 微表情五件套</span></div><div>${escapeHtml(b.subject_expression)}</div></div>` : ""}
      ${b.environment_props ? `<div class="rd-blk-seg rd-blk-env"><div class="rd-blk-seg-head"><span>🌤️ 视觉点缀 · 场景光影 · 画风尾词</span></div><div>${escapeHtml(b.environment_props)}</div></div>` : ""}
    `;
    view.classList.remove("rd-hidden");
    pwEditor.classList.add("rd-hidden");
  }

  function renderDirectorBrief(meta, variantObj) {
    const brief = $('[data-role="dir-story-brief"]');
    if (!brief || !variantObj) return;
    const propsStr = (variantObj.foreground_props_zh || []).join(" · ");
    const transStr = (variantObj.transcreated_motifs_zh || []).join(" ｜ ");
    const scrubbedStr = (meta?.scrubbed_dark_triggers || []).join(", ");
    const badges = [];
    if (meta?.is_series_next && meta?.series_beat_label) badges.push(`<span class="rd-pill rd-pill-link" style="font-size:9.5px; padding:1px 5px;">🎞️ ${escapeHtml(meta.series_beat_label)}</span>`);
    if (meta?.direction === "delusion") badges.push(`<span class="rd-pill rd-pill-warn" style="font-size:9.5px; padding:1px 5px;">⚡ 妄想破局</span>`);
    if (meta?.used_canvas_prompt_ref) badges.push(`<span class="rd-pill rd-pill-link" style="font-size:9.5px; padding:1px 5px;">同源视觉语法</span>`);
    if (meta?.used_mood_ref_image) badges.push(`<span class="rd-pill rd-pill-link" style="font-size:9.5px; padding:1px 5px;">🖼️ 氛围图驱动</span>`);
    if (meta?.char_vision_source && meta.char_vision_source !== "none") badges.push(`<span class="rd-pill rd-pill-link" style="font-size:9.5px; padding:1px 5px;">👁️ 看图锁外貌</span>`);
    if (meta?.use_character_lore) badges.push(`<span class="rd-pill rd-pill-ok" style="font-size:9.5px; padding:1px 5px;">防OOC</span>`);

    const slotLabel = variantObj.slot_tag ? ` · ${escapeHtml(variantObj.slot_tag)}` : "";
    const delBreak = variantObj.delusion_breakthrough_zh || meta?.delusion_breakthrough_zh || "";
    brief.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
        <b style="color:#e9d5ff;">🎬 ${escapeHtml(meta?.direction_label || "导演方案")}${slotLabel}</b>
        <div style="display:flex; gap:3px; flex-wrap:wrap;">${badges.join("")}</div>
      </div>
      ${delBreak ? `<div style="color:#fde68a;">⚡ <b>妄想破局点：</b>${escapeHtml(delBreak)}</div>` : ""}
      ${meta?.character_profile?.summary_zh ? `<div style="color:#bae6fd;">🪪 <b>外貌身高锁：</b>${escapeHtml(meta.character_profile.summary_zh)}</div>` : ""}
      ${transStr ? `<div style="color:#c4b5fd;">🎨 <b>母题转译：</b>${escapeHtml(transStr)}</div>` : ""}
      ${scrubbedStr ? `<div style="color:#a7f3d0;">🛡️ <b>防偏色清洗：</b><code>${escapeHtml(scrubbedStr)}</code></div>` : ""}
      ${variantObj.story_summary_zh ? `<div>📖 <b>画面故事：</b>${escapeHtml(variantObj.story_summary_zh)}</div>` : ""}
      ${variantObj.micro_expression_zh ? `<div>✨ <b>微表情动作：</b>${escapeHtml(variantObj.micro_expression_zh)}</div>` : ""}
      ${propsStr ? `<div>🎞️ <b>前景/视觉元素：</b>${escapeHtml(propsStr)}</div>` : ""}
      ${variantObj.director_notes_zh ? `<details class="rd-notes-fold"><summary>🧠 导演构思笔记</summary><div style="margin-top:3px; line-height:1.45;">${escapeHtml(variantObj.director_notes_zh)}</div></details>` : ""}
      ${(meta?.lora_slider_tips || []).length ? `<div style="color:#fde68a;">💡 ${escapeHtml(meta.lora_slider_tips.join("；"))}</div>` : ""}
    `;
    brief.classList.remove("rd-hidden");
  }

  function renderStoryboardBar() {
    const bar = $('[data-role="storyboard-bar"]');
    if (!bar) return;
    if (!state.variants || state.variants.length <= 1) {
      bar.classList.add("rd-hidden");
      bar.innerHTML = "";
      return;
    }
    bar.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <span style="font-size:10.5px; font-weight:700; color:#e9d5ff;">🎬 3 组差异分镜已就绪（点卡片切换）</span>
        <button type="button" class="rd-btn rd-btn-sm rd-btn-queue" style="padding:2px 8px; font-size:10px;" data-act="queue-all-variants">⚡ 3组连跑进队</button>
      </div>
      <div class="rd-variant-grid">
        ${state.variants
          .map(
            (v, idx) => `
            <button type="button" class="rd-variant-card ${idx === state.activeVariantIdx ? "active" : ""}" data-act="select-variant" data-vidx="${idx}">
              <div class="rd-variant-tag"><span class="rd-variant-slot">${escapeHtml(v.slot_id || String.fromCharCode(65 + idx))}</span><span>${escapeHtml(v.slot_tag || "分镜")}</span></div>
              <div class="rd-variant-desc">${escapeHtml(v.story_summary_zh || v.final_prompt.slice(0, 40))}</div>
            </button>`
          )
          .join("")}
      </div>`;
    bar.classList.remove("rd-hidden");
  }

  function applySelectedVariantToUI(idx) {
    const v = state.variants[idx];
    if (!v) return;
    state.activeVariantIdx = idx;
    pwEditor.value = v.final_prompt || "";
    state.currentBlocks = v.blocks || { global_guard: "", subject_expression: "", environment_props: "" };
    state.lastDirectorNegPatch = Array.isArray(v.negative_prompt_patch) ? v.negative_prompt_patch : [];
    renderStoryboardBar();
    renderDirectorBrief(state.lastDirectorMeta, v);
    renderPromptBlocksView();
    $('[data-role="reroll-part-bar"]')?.classList.remove("rd-hidden");
    const snBtn = $('[data-role="series-next-btn"]');
    if (snBtn) snBtn.disabled = !pwEditor.value.trim();
    updateStepSummaries();
  }

  function syncStoryboardToggleUI() {
    const b = $('[data-role="storyboard-3x-btn"]');
    const runBtn = $('[data-role="director-run-btn"]');
    if (b) {
      b.textContent = state.storyboard3x ? "🎬 3组分镜：开" : "🎬 3组分镜：关";
      b.style.borderColor = state.storyboard3x ? "rgba(167,139,250,0.7)" : "";
      b.style.color = state.storyboard3x ? "#e9d5ff" : "";
      b.style.background = state.storyboard3x ? "rgba(109,40,217,0.28)" : "";
    }
    if (runBtn) {
      if (state.direction === "delusion") {
        const dl = (DELUSION_FLAVORS.find((d) => d.id === state.delusionFlavor)?.label || "妄想").replace(/^[^\u4e00-\u9fff]+/, "");
        runBtn.textContent = state.storyboard3x ? `⚡ 3组分镜 · ${dl}` : `⚡ 生成 · ${dl}`;
      } else {
        runBtn.textContent = state.storyboard3x ? "✨ 一次出 3 组差异分镜" : "✨ 生成发散提示词";
      }
    }
  }

  function buildCharInfoPayload(extraIdea = "") {
    const unsavedAge = ($('[data-cprof="age_body_lock"]')?.value || "").trim();
    const unsavedInv = ($('[data-cprof="visual_invariants"]')?.value || "").trim();
    const unsavedLore = ($('[data-cprof="lore_personality"]')?.value || "").trim();
    const unsavedTaboo = ($('[data-cprof="ooc_taboos"]')?.value || "").trim();
    if (state.charSourceType === "ai_name" && state.selectedCharNameInfo) {
      return {
        ...state.selectedCharNameInfo,
        ...(unsavedAge ? { age_body_lock: unsavedAge } : {}),
        ...(unsavedInv ? { visual_invariants: unsavedInv } : {}),
        ...(unsavedTaboo ? { ooc_taboos: unsavedTaboo } : {}),
        lore_hint: [unsavedLore, extraIdea].filter(Boolean).join("; "),
      };
    }
    if (state.selectedCharLora) {
      return {
        rel_path: state.selectedCharLora.rel_path || "",
        name_zh: state.selectedCharLora.display_name || state.selectedCharLora.filename,
        name_en: "",
        trigger_words: (state.selectedCharLora.triggers || []).join(", "),
        ...(unsavedAge ? { age_body_lock: unsavedAge } : {}),
        ...(unsavedInv ? { visual_invariants: unsavedInv } : {}),
        ...(unsavedTaboo ? { ooc_taboos: unsavedTaboo } : {}),
        lore_hint: [unsavedLore, extraIdea].filter(Boolean).join("; "),
      };
    }
    return extraIdea ? { lore_hint: extraIdea } : {};
  }

  function setStep4Busy(busy) {
    for (const role of ["director-run-btn", "director-reroll-btn", "series-next-btn", "quick-refine-btn"]) {
      const b = $(`[data-role="${role}"]`);
      if (b) b.disabled = busy || (role === "series-next-btn" && !pwEditor.value.trim());
    }
    root.querySelectorAll('[data-act="reroll-part"]').forEach((b) => { b.disabled = busy; });
  }

  async function runDirectorGenerate({ isReroll = false, isSeriesNext = false } = {}) {
    if (!state.statusData?.provider_status?.ready) {
      showToast("main-msg", "💡 在线发散需要视觉 API（若已装 RefStyle 会自动共享密钥）；无 API 可展开底部「📦 离线保底工具箱」。", "info");
      await openSettings(true);
      return;
    }
    const bm = getSelectedBaseModelInfo();
    const customDir = ($('[data-in="custom_direction"]')?.value || "").trim();
    const extraIdea = ($('[data-in="extra_idea"]')?.value || "").trim();
    if (!isSeriesNext && state.direction === "custom" && !customDir) {
      setActiveStep(3);
      $('[data-in="custom_direction"]')?.focus();
      showToast("main-msg", "你选了「自定义发散方向」，请先写下想画的脑洞再生成！", "err");
      return;
    }
    const useCanvasRef = state.canvasPromptConfirmed === "match" && Boolean((state.canvasPromptText || "").trim());
    if (!isSeriesNext && state.direction === "same_vibe_diverge" && !useCanvasRef) {
      setActiveStep(3);
      showToast("main-msg", "你选了「同类型视觉发散」，请先在第 3 步确认画布提示词（或手填参考词）！", "err");
      return;
    }
    if (!isSeriesNext && state.direction === "delusion") {
      const feats = Array.isArray(state.statusData?.features) ? state.statusData.features : [];
      if (feats.length && !feats.includes("delusion_hyperbolic_mode")) {
        showToast("main-msg", "⚠️ 你刚刷新了网页但还没重启 ComfyUI 后台！当前运行中的后台尚未加载「妄想风格」模块，请彻底重启 ComfyUI 后再试（已拦截误回退到日常抓拍，0 Token 损耗）。", "err");
        return;
      }
    }
    const prevPromptForSeries = isSeriesNext ? pwEditor.value.trim() : "";
    if (isSeriesNext && !prevPromptForSeries) {
      showToast("main-msg", "请先生成第 1 镜，再点「🎞️ 续拍」延续同系列下一镜！", "err");
      return;
    }

    syncActiveWorkflowAspect();
    const activeLoras = collectActiveLorasForDirector();
    const charInfo = buildCharInfoPayload(extraIdea);
    const nextBeat = isSeriesNext ? state.seriesBeatIndex + 1 : 0;
    const reqVariants = !isSeriesNext && state.storyboard3x ? 3 : 1;

    setStep4Busy(true);
    startProgressStage(
      isSeriesNext
        ? ["🎞️ 正在锁死上一镜穿搭与视觉语法...", "🎬 正在推进镜头景别与时间线动作...", "✨ 正在净化并校对防漂移结构..."]
        : reqVariants === 3
          ? ["👁️ 正在核对角色外貌身高与画风底子...", "🧠 导演正在并行推演 A/B/C 三组强差异分镜...", "✨ 正在逐组净化媒介词与防偏色校对..."]
          : isReroll
            ? ["🎲 正在避开旧方案，重新构思全新脑洞...", "🧠 正在推演新构图、五件套微表情与视觉道具...", "✨ 正在净化并生成结构化色块..."]
            : ["👁️ 正在核对角色外貌身高与画风底子...", "🧠 导演正在推演镜头视角、微表情与场景故事...", "✨ 正在净化媒介词并校对防漂移结构..."]
    );

    try {
      const prevEnvSnip = String(state.currentBlocks?.environment_props || pwEditor.value || "").trim().slice(0, 440);
      // Pass recent scenes even on normal generate when user switches delusion flavors / directions, so old props never leak!
      const avoidPayload = isReroll
        ? state.avoidScenarios.slice(-10)
        : !isSeriesNext
          ? state.avoidScenarios.slice(-4)
          : [];
      if (isReroll && !avoidPayload.length && prevEnvSnip) {
        avoidPayload.push(prevEnvSnip.slice(0, 140));
      }
      if (isReroll) state.rerollCount += 1;
      const rerollNonce = `${Date.now().toString(36)}_${state.rerollCount}_${Math.floor(Math.random() * 9000 + 1000)}`;
      const res = await apiPost("/refdirector/director_prompt", {
        image_b64: state.moodRefImageB64 || "",
        gallery_card: state.selectedGalleryCard || null,
        char_ref_image_b64: state.charRefImageB64 || "",
        canvas_prompt_ref: useCanvasRef ? state.canvasPromptText.trim() : "",
        use_canvas_prompt_ref: useCanvasRef,
        break_outfit: state.breakOutfit,
        use_character_lore: state.useCharacterLore,
        creativity_level: state.creativityLevel,
        variant_count: reqVariants,
        series_prev_prompt: prevPromptForSeries,
        series_beat_index: nextBeat,
        is_reroll: Boolean(isReroll),
        reroll_nonce: rerollNonce,
        previous_prompt_snippet: isReroll ? prevEnvSnip : "",
        used_reroll_axes: state.usedRerollAxes.slice(-14),
        direction: state.direction,
        custom_direction: customDir,
        theme_tag: state.direction === "theme_shoot" ? state.themeTag : "",
        delusion_flavor: state.direction === "delusion" ? state.delusionFlavor : "extreme_framing",
        enhance_micro_expression: state.enhanceMicroExpr,
        avoid_scenarios: avoidPayload,
        mood_override: state.mood,
        character_info: charInfo,
        active_loras: activeLoras,
        style_mode: $('[data-pw="style_mode"]')?.value || bm.default_prompt_mode || "natural_en",
        base_model: bm.id,
        lora_first_purify: true,
        aspect_id: state.workflowArId,
        canvas_width: state.workflowW,
        canvas_height: state.workflowH,
        extra_instruction: extraIdea,
      });
      if (res?.needs_char_ref) {
        state.charProfileEditorOpen = true;
        renderStep2CharUI();
        setActiveStep(2);
        showToast("main-msg", res.error || "请贴一张角色图或简写外貌身高后再生成。", "err");
        return;
      }
      if (res?.ok && res.final_prompt) {
        state.lastDirectorMeta = res;
        state.seriesBeatIndex = isSeriesNext ? nextBeat : 0;
        const vars = Array.isArray(res.variants) && res.variants.length
          ? res.variants
          : [{
              slot_id: "A",
              slot_tag: res.series_beat_label || res.direction_label || "主方案",
              final_prompt: res.final_prompt,
              blocks: res.blocks || { global_guard: "", subject_expression: "", environment_props: "" },
              story_summary_zh: res.story_summary_zh || "",
              delusion_breakthrough_zh: res.delusion_breakthrough_zh || "",
              director_notes_zh: res.director_notes_zh || "",
              transcreated_motifs_zh: res.transcreated_motifs_zh || [],
              micro_expression_zh: res.micro_expression_zh || "",
              foreground_props_zh: res.foreground_props_zh || [],
              negative_prompt_patch: res.negative_prompt_patch || [],
            }];
        state.variants = vars;
        const usedW = Array.isArray(res.sampled_worlds_used) && res.sampled_worlds_used.length
          ? res.sampled_worlds_used
          : res.reroll_axis_used ? [res.reroll_axis_used] : [];
        for (const wid of usedW) {
          if (wid) state.usedRerollAxes.push(String(wid));
        }
        if (state.usedRerollAxes.length > 14) state.usedRerollAxes = state.usedRerollAxes.slice(-14);
        for (const v of vars) {
          const envBit = String(v.blocks?.environment_props || "").trim().slice(0, 95);
          const sumBit = String(v.story_summary_zh || "").trim();
          const fp = [sumBit, envBit ? `(${envBit})` : ""].filter(Boolean).join(" ").trim();
          if (fp) state.avoidScenarios.push(fp);
        }
        if (state.avoidScenarios.length > 16) state.avoidScenarios = state.avoidScenarios.slice(-16);
        if (res.character_profile) {
          state.charProfileInfo = {
            ok: true,
            has_cached_profile: true,
            profile_source: res.character_profile.source || "vision_auto",
            profile: res.character_profile,
            can_auto_vision: true,
          };
          renderStep2CharUI();
        }
        applySelectedVariantToUI(0);
        renderLoraAuditBar();
        const tokStr = recordTokens(res.token_usage);
        const dirMismatch = !isSeriesNext && res.direction && res.direction !== state.direction;
        showToast(
          "main-msg",
          dirMismatch
            ? `⚠️ 后端实际按「${res.direction_label || res.direction}」生成（未匹配你选的方向，通常是因为前端刷新了但 ComfyUI 后台未重启），请彻底重启 ComfyUI！`
            : vars.length > 1
              ? `✅ 已并行生成 ${vars.length} 组差异分镜（${res.elapsed_sec}s${tokStr}）！可切换 A/B/C 或点「⚡ 3组连跑进队」。`
              : isSeriesNext
                ? `🎞️ 已续拍同系列「${res.series_beat_label || "下一镜"}」（${res.elapsed_sec}s${tokStr}）！`
                : `✅ 发散提示词已生成（${res.elapsed_sec}s${tokStr}）！可直接点「⚡ 写入并出图」。`,
          dirMismatch ? "err" : "ok"
        );
      } else {
        showToast("main-msg", res?.error || "生成失败，请检查设置中的 API。", "err");
      }
    } catch (e) {
      showToast("main-msg", `生成异常：${e}`, "err");
    } finally {
      stopProgressStage();
      setStep4Busy(false);
    }
  }

  async function runTargetedPartReroll(targetPart) {
    const curP = pwEditor.value.trim();
    if (!curP) {
      showToast("main-msg", "请先生成一段提示词再进行局部重骰。", "err");
      return;
    }
    const labels = { outfit: "穿搭", expression_pose: "表情与动作", scene_lighting: "场景与光影", camera_angle: "镜头视角" };
    const bm = getSelectedBaseModelInfo();
    setStep4Busy(true);
    startProgressStage([`🎯 正在锁死其余 80% 内容，仅重骰「${labels[targetPart] || targetPart}」...`, "✨ 正在校对外貌锁与纯净语法..."]);
    try {
      const res = await apiPost("/refdirector/director_reroll_part", {
        target_part: targetPart,
        current_prompt: curP,
        current_blocks: state.currentBlocks,
        character_info: buildCharInfoPayload(""),
        active_loras: collectActiveLorasForDirector(),
        use_character_lore: state.useCharacterLore,
        creativity_level: state.creativityLevel,
        style_mode: $('[data-pw="style_mode"]')?.value || bm.default_prompt_mode || "natural_en",
        base_model: bm.id,
        avoid_scenarios: state.avoidScenarios.slice(-5),
      });
      if (res?.ok && res.final_prompt) {
        pwEditor.value = res.final_prompt;
        state.currentBlocks = res.blocks || state.currentBlocks;
        if (state.variants[state.activeVariantIdx]) {
          state.variants[state.activeVariantIdx] = {
            ...state.variants[state.activeVariantIdx],
            final_prompt: res.final_prompt,
            blocks: state.currentBlocks,
            story_summary_zh: res.story_summary_zh || state.variants[state.activeVariantIdx].story_summary_zh,
            director_notes_zh: res.director_notes_zh || state.variants[state.activeVariantIdx].director_notes_zh,
            micro_expression_zh: res.micro_expression_zh || state.variants[state.activeVariantIdx].micro_expression_zh,
            foreground_props_zh: res.foreground_props_zh?.length ? res.foreground_props_zh : state.variants[state.activeVariantIdx].foreground_props_zh,
          };
          renderDirectorBrief(state.lastDirectorMeta, state.variants[state.activeVariantIdx]);
        }
        renderPromptBlocksView();
        const tokStr = recordTokens(res.token_usage);
        showToast("main-msg", `✅ 局部重骰「${res.target_label}」完成（${res.elapsed_sec}s${tokStr}）！`, "ok");
      } else {
        showToast("main-msg", res?.error || "局部重骰失败。", "err");
      }
    } catch (e) {
      showToast("main-msg", `局部重骰异常：${e}`, "err");
    } finally {
      stopProgressStage();
      setStep4Busy(false);
    }
  }

  async function runQuickRefine() {
    const curP = pwEditor.value.trim();
    const inst = ($('[data-in="quick_refine_input"]')?.value || "").trim();
    if (!curP) { showToast("main-msg", "当前提示词为空，请先生成提示词。", "err"); return; }
    if (!inst) { $('[data-in="quick_refine_input"]')?.focus(); showToast("main-msg", "请输入一句想微调的内容！", "err"); return; }
    const bm = getSelectedBaseModelInfo();
    const wantImg = Boolean($('[data-in="refine_with_output"]')?.checked);
    setStep4Busy(true);
    let outImgB64 = "";
    if (wantImg) {
      startProgressStage(["📸 正在抓取 ComfyUI 最新成图...", "🔬 正在对照成图做一句话外科级精修..."]);
      try {
        const g = await grabLatestComfyOutput();
        if (g?.ok && g.imageB64) outImgB64 = g.imageB64;
      } catch {}
    } else {
      startProgressStage(["🔬 正在按你的指令做一句话局部精修..."]);
    }
    try {
      const res = await apiPost("/refdirector/director_refine", {
        current_prompt: curP,
        instruction: inst,
        current_blocks: state.currentBlocks,
        output_image_b64: outImgB64,
        character_info: buildCharInfoPayload(""),
        active_loras: collectActiveLorasForDirector(),
        style_mode: $('[data-pw="style_mode"]')?.value || bm.default_prompt_mode || "natural_en",
        base_model: bm.id,
      });
      if (res?.ok && res.final_prompt) {
        pwEditor.value = res.final_prompt;
        state.currentBlocks = res.blocks || state.currentBlocks;
        if (state.variants[state.activeVariantIdx]) {
          state.variants[state.activeVariantIdx].final_prompt = res.final_prompt;
          state.variants[state.activeVariantIdx].blocks = state.currentBlocks;
        }
        renderPromptBlocksView();
        const inp = $('[data-in="quick_refine_input"]');
        if (inp) inp.value = "";
        const tokStr = recordTokens(res.token_usage);
        showToast("main-msg", `✅ 精修完成${res.used_output_image ? "（已对照最新成图）" : ""}：${res.diff_summary_zh}（${res.elapsed_sec}s${tokStr}）`, "ok");
      } else {
        showToast("main-msg", res?.error || "精修失败。", "err");
      }
    } catch (e) {
      showToast("main-msg", `精修异常：${e}`, "err");
    } finally {
      stopProgressStage();
      setStep4Busy(false);
    }
  }

  function writeCurrentPlanToCanvas(label = "视觉导演写入") {
    pushHistorySnapshot(label);
    syncUndoHistoryUI();
    const msgs = [];
    let allOk = true;
    const toWrite = collectActiveLorasForDirector();
    const clearOldChar = state.charSourceType === "ai_name" || state.charSourceType === "local_lora" || state.charSourceType === "canvas_lora";
    if (toWrite.length || clearOldChar) {
      const lr = applyLorasToCanvas(toWrite, true, clearOldChar, true);
      msgs.push(lr.message);
      if (!lr.ok) allOk = false;
    }
    const pTxt = pwEditor.value.trim();
    if (pTxt) {
      const pr = writePromptToCanvas(pTxt);
      msgs.push(pr.message);
      if (!pr.ok) allOk = false;
    }
    if (state.lastDirectorNegPatch.length) {
      const nr = writeNegativePromptToCanvas(state.lastDirectorNegPatch.join(", "));
      if (nr.ok && !nr.skipped) msgs.push(nr.message);
    }
    return { ok: allOk, msgs };
  }

  // ===== History Stack =====
  function syncUndoHistoryUI() {
    const ub = $('[data-role="undo-btn"]');
    const hb = $('[data-role="history-btn"]');
    const snaps = listHistorySnapshots();
    if (ub) ub.disabled = !hasHistoryUndo();
    if (hb) hb.textContent = snaps.length ? `📜 历史(${snaps.length})` : "📜 历史";
    const drawer = $('[data-role="history-drawer"]');
    if (drawer && !drawer.classList.contains("rd-hidden")) renderHistoryDrawer();
  }

  function renderHistoryDrawer() {
    const drawer = $('[data-role="history-drawer"]');
    if (!drawer) return;
    const snaps = listHistorySnapshots();
    if (!snaps.length) {
      drawer.innerHTML = `<div style="color:#64748b; text-align:center; padding:8px; font-size:11px;">暂无历史记录——点「写入画布」会自动保存（最多 15 步）。</div>`;
      return;
    }
    drawer.innerHTML =
      `<div style="display:flex; justify-content:space-between; font-size:11px; color:#93c5fd; font-weight:600; padding-bottom:3px; border-bottom:1px solid var(--rd-hairline);">
         <span>📜 最近写入记录（${snaps.length}/15）</span>
         <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px;" data-act="toggle-history">收起</button>
       </div>` +
      snaps
        .map(
          (s) => `
          <div class="rd-history-item">
            <div style="min-width:0; flex:1;">
              <div style="color:#e2e8f0; font-weight:600;">${escapeHtml(s.label)} <span style="color:#64748b;">· ${escapeHtml(s.timeStr)}</span></div>
              <div style="color:#94a3b8; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml((s.promptText || "").slice(0, 48))}</div>
            </div>
            <button type="button" class="rd-btn rd-btn-sm" data-act="restore-history-snap" data-snapid="${escapeHtml(s.id)}">↩ 恢复</button>
          </div>`
        )
        .join("");
  }

  // ===== Offline Toolbox (Collapsed by Default) =====
  async function ensureOfflineDataLoaded() {
    if (!state.builtinCatalog) {
      try {
        const res = await apiGet("/refdirector/builtin_characters");
        if (res?.ok && Array.isArray(res.items)) {
          state.builtinCatalog = res;
          const t = $('[data-role="offline-char-title"]');
          if (t) t.textContent = `🎭 离线内置角色库（共 ${res.total} 位 · 🟢高度${res.high_count} / 🟡中度${res.medium_count}）`;
          renderBuiltinPickerGrid();
        }
      } catch {}
    } else {
      renderBuiltinPickerGrid();
    }
    if (!state.outfitCatalog) {
      try {
        const res = await apiGet("/refdirector/outfits");
        if (res?.ok) {
          state.outfitCatalog = res;
          renderOfflineVibeChips();
          const sel = $('[data-in="outfit_preset_select"]');
          if (sel) {
            const cats = res.categories || [];
            const items = res.items || [];
            sel.innerHTML =
              `<option value="">从 ${items.length} 套固定换装预设挑选...</option>` +
              cats
                .map(
                  (cat) =>
                    `<optgroup label="${escapeHtml(cat)}">${items
                      .filter((o) => o.category === cat)
                      .map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name_zh)}</option>`)
                      .join("")}</optgroup>`
                )
                .join("");
          }
        }
      } catch {}
    }
  }

  function renderBuiltinPickerGrid() {
    const cat = state.builtinCatalog;
    const fidBar = $('[data-role="builtin-fidelity-bar"]');
    const fBar = $('[data-role="builtin-franchise-bar"]');
    const grid = $('[data-role="builtin-char-grid"]');
    if (!cat || !grid) return;
    if (fidBar) {
      fidBar.innerHTML = [
        ["all", `全部(${cat.total || 0})`],
        ["high", `🟢 高度(${cat.high_count || 0})`],
        ["medium", `🟡 中度(${cat.medium_count || 0})`],
      ]
        .map(([k, lbl]) => `<button type="button" class="rd-chip ${state.builtinFidelityFilter === k ? "active" : ""}" data-act="builtin-fidelity" data-fid="${k}">${lbl}</button>`)
        .join("");
    }
    if (fBar) {
      fBar.innerHTML = ["全部", ...(cat.franchises || [])]
        .map((fr) => `<button type="button" class="rd-chip ${state.builtinFranchiseFilter === fr ? "active" : ""}" data-act="builtin-franchise" data-franchise="${escapeHtml(fr)}">${escapeHtml(fr)}</button>`)
        .join("");
    }
    const q = ($('[data-in="builtin_char_filter"]')?.value || "").trim().toLowerCase();
    const filtered = (cat.items || []).filter((c) => {
      if (state.builtinFidelityFilter !== "all" && c.fidelity !== state.builtinFidelityFilter) return false;
      if (state.builtinFranchiseFilter !== "全部" && (c.group || c.franchise_zh) !== state.builtinFranchiseFilter) return false;
      if (!q) return true;
      return `${c.name_zh} ${c.name_en} ${c.franchise_zh} ${(c.aliases || []).join(" ")}`.toLowerCase().includes(q);
    });
    grid.innerHTML = filtered
      .slice(0, 60)
      .map(
        (c) => `<button type="button" class="rd-char-chip" data-act="pick-offline-builtin-char" data-cid="${escapeHtml(c.id)}" title="${escapeHtml(c.hair_eye_lock || "")}">
          <b>${escapeHtml(c.name_zh)}</b><br/><span>${escapeHtml(c.franchise_zh || "")}</span>
        </button>`
      )
      .join("") || `<div style="color:#64748b; font-size:11px; padding:6px;">未找到匹配的内置角色</div>`;
  }

  function renderOfflineVibeChips() {
    const bar = $('[data-role="vibe-theme-bar"]');
    if (!bar) return;
    const themes = state.outfitCatalog?.vibe_themes || [];
    bar.innerHTML = themes
      .map((t) => `<button type="button" class="rd-vibe-chip ${state.selectedOfflineVibe === t.id ? "on" : ""}" data-act="pick-offline-vibe" data-vid="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</button>`)
      .join("");
  }

  function applyOfflineOutfitToEditor(promptEn, label) {
    const cleanNew = String(promptEn || "").trim();
    if (!cleanNew) return;
    let cur = pwEditor.value.trim();
    const prev = String(state.lastAppliedOfflineOutfitText || "").trim();
    if (prev && cur.includes(prev)) {
      cur = cur.replace(prev, cleanNew);
      pwEditor.value = cur.replace(/,\s*,+/g, ", ").replace(/^,\s*|\s*,\s*$/g, "");
    } else {
      pwEditor.value = cur ? `${cur}, ${cleanNew}` : cleanNew;
    }
    state.lastAppliedOfflineOutfitText = cleanNew;
    state.promptViewMode = "text";
    renderPromptBlocksView();
    setActiveStep(4);
    showToast("main-msg", `👗 已将离线穿搭「${label}」填入第 4 步提示词框！`, "ok");
  }

  async function openGallery(initialTab = "gallery") {
    await openDirectorGalleryModal({
      app,
      apiGet,
      apiPost,
      apiDelete,
      buildApiUrl,
      applyLorasToCanvas,
      writePromptToCanvas,
      applyResolutionToCanvas,
      findPrimaryPositivePromptWidget,
      findPrimaryResolutionTarget,
      setNodeWidgetVal,
      initialTab,
      onAppliedToSidebar: ({ card, prompt }) => {
        if (prompt) pwEditor.value = prompt;
        state.promptViewMode = "text";
        renderPromptBlocksView();
        syncUndoHistoryUI();
        setActiveStep(4);
        showToast("main-msg", `🏛️ 已通过离线画廊写入「${card?.title || ""}」到画布！`, "ok");
      },
      onUndoApplied: ({ prompt }) => {
        if (typeof prompt === "string") pwEditor.value = prompt;
        syncUndoHistoryUI();
      },
      onGalleryCountChanged: (gc) => {
        const gBtn = $('[data-role="gallery-btn"]');
        if (gBtn && gc?.total_count > 0) gBtn.textContent = `🏛️ 打开 ${gc.total_count} 套大屏画廊`;
      },
      onSendToDirector: async ({ card, character, includeOutfit }) => {
        state.selectedGalleryCard = card || null;
        const gb = $('[data-role="gallery-card-banner"]');
        const gbt = $('[data-role="gallery-card-banner-text"]');
        if (card && gb && gbt) {
          gbt.textContent = `🏛️ 已带入画廊画风基因：「${card.title}」`;
          gb.classList.remove("rd-hidden");
        }
        state.stepDone[1] = true;
        if (character) {
          state.charSourceType = "ai_name";
          state.selectedCharLora = null;
          state.selectedCharNameInfo = {
            name_zh: character.name_zh,
            name_en: character.name_en,
            franchise: character.franchise_zh,
            identity_anchor: character.identity_anchor,
            hair_eye_lock: character.hair_eye_lock,
            canonical_outfit: character.canonical_outfit,
          };
          state.breakOutfit = !includeOutfit;
          state.charProfileInfo = null;
          state.charRefImageB64 = "";
          state.stepDone[2] = true;
          loadCharProfileInfo();
        }
        renderStep2CharUI();
        syncBreakOutfitUI();
        setActiveStep(3);
      },
    });
  }

  // ===== Settings & Auto-Update =====
  async function refreshStatus() {
    try {
      const data = await apiGet("/refdirector/status");
      if (!data?.ok) return;
      state.statusData = data;
      const pPill = $('[data-role="provider-pill"]');
      const ps = data.provider_status || {};
      if (ps.ready) {
        pPill.className = "rd-pill rd-pill-ok";
        pPill.textContent = ps.shared_from_refstyle
          ? `🔗 ${ps.model || ps.active_provider}`
          : `● ${ps.model || ps.active_provider}`;
        pPill.title = ps.shared_from_refstyle ? "已自动共享 RefStyleLoRA 的 API Key" : `当前模型：${ps.model}`;
      } else {
        pPill.className = "rd-pill rd-pill-warn";
        pPill.textContent = "🔑 配置 API";
      }
      if (!state.baseModelInitialized) {
        state.baseModelInitialized = true;
        const bmSel = $('[data-in="base_model"]');
        const savedBm = (() => { try { return localStorage.getItem("rd_base_model") || ""; } catch { return ""; } })();
        const initBm = savedBm || data.defaults?.base_model || "krea2";
        if (bmSel && [...bmSel.options].some((o) => o.value === initBm)) bmSel.value = initBm;
        const bm = getSelectedBaseModelInfo();
        const sm = $('[data-pw="style_mode"]');
        if (sm && bm.default_prompt_mode) sm.value = bm.default_prompt_mode;
      }
    } catch {}
  }

  async function checkForUpdates(force = false) {
    try {
      const res = await apiGet(force ? "/refdirector/check_update?force=1" : "/refdirector/check_update");
      if (!res?.ok) return;
      const banner = $('[data-role="update-banner"]');
      const txt = $('[data-role="update-text"]');
      const lnk = $('[data-role="update-link"]');
      const applyBtn = $('[data-role="apply-update-btn"]');
      if (res.pending_restart_version && !res.has_update) {
        if (txt) txt.textContent = `✅ 已更新至 v${res.pending_restart_version}，请重启 ComfyUI 并强刷网页生效！`;
        if (applyBtn) applyBtn.classList.add("rd-hidden");
        if (banner) {
          banner.style.borderColor = "rgba(52,211,153,0.55)";
          banner.style.background = "rgba(16,185,129,0.16)";
          banner.style.color = "#a7f3d0";
          banner.classList.remove("rd-hidden");
        }
        return;
      }
      if (!res.has_update) {
        if (force) {
          showToast(
            "main-msg",
            res.checked
              ? `✅ 当前已是最新版本 v${res.current_version}（GitHub 最新：v${res.latest_version}）。`
              : "⚠️ 暂时无法连接 GitHub 检查更新，请稍后重试。",
            res.checked ? "ok" : "info"
          );
        }
        return;
      }
      if (txt) {
        txt.textContent = `🆕 发现新版本 v${res.latest_version}（当前 v${res.current_version}）`;
        if (res.release_summary) txt.title = res.release_summary;
      }
      if (lnk) {
        const safeUrl = safeHttpUrl(res.release_url);
        lnk.setAttribute("href", safeUrl === "#" ? "https://github.com/xih512750-cmd/ComfyUI-RefDirector/releases" : safeUrl);
      }
      if (applyBtn) {
        applyBtn.disabled = false;
        applyBtn.textContent = "⬇️ 一键更新";
        applyBtn.classList.remove("rd-hidden");
      }
      banner?.classList.remove("rd-hidden");
    } catch {}
  }

  async function applyOneClickUpdate() {
    const banner = $('[data-role="update-banner"]');
    const txt = $('[data-role="update-text"]');
    const applyBtn = $('[data-role="apply-update-btn"]');
    if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = "⏳ 更新中..."; }
    showToast("main-msg", "⬇️ 正在从 GitHub 官方 Release 拉取新版并安全覆盖（密钥与收藏完好保留）...", "info");
    try {
      const res = await apiPost("/refdirector/apply_update", {});
      if (res?.ok && res.updated) {
        if (txt) txt.textContent = `✅ 已更新至 v${res.to_version}！请重启 ComfyUI 并按 Ctrl+Shift+R 生效`;
        if (applyBtn) applyBtn.classList.add("rd-hidden");
        if (banner) {
          banner.style.borderColor = "rgba(52,211,153,0.55)";
          banner.style.background = "rgba(16,185,129,0.16)";
          banner.style.color = "#a7f3d0";
        }
        showToast("main-msg", res.message || `✅ 已自动更新至 v${res.to_version}，请重启 ComfyUI 生效！`, "ok");
      } else if (res?.ok && res.already_latest) {
        banner?.classList.add("rd-hidden");
        showToast("main-msg", res.message || "✅ 当前已是最新版本。", "ok");
      } else {
        if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = "⬇️ 重试更新"; }
        showToast("main-msg", res?.error || "自动更新失败，可点右侧「日志 ↗」手动下载覆盖。", "err");
      }
    } catch (e) {
      if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = "⬇️ 重试更新"; }
      showToast("main-msg", `自动更新异常：${e}`, "err");
    }
  }

  function populateProviderForm(pid) {
    const cfg = state.cachedConfig;
    if (!cfg?.providers) return;
    const p = cfg.providers[pid] || {};
    $('[data-cfg="protocol"]').value = p.protocol || "openai";
    $('[data-cfg="api_base"]').value = p.api_base || "";
    $('[data-cfg="model"]').value = p.model || "";
    $('[data-cfg="api_key"]').value = "";
    const kState = $('[data-role="vlm-key-state"]');
    const isLocal = /(127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\])/i.test(String(p.api_base || "")) || p.protocol === "ollama";
    kState.textContent = p.key_source === "shared_refstyle"
      ? `（🔗 已共享 RefStyle：${p.key_masked}）`
      : p.has_key
        ? `（已保存：${p.key_masked}）`
        : isLocal ? "（本机免 Key）" : "（未配置）";
  }

  async function openSettings(forceOpen = false) {
    const drawer = $('[data-role="settings-drawer"]');
    if (!forceOpen && !drawer.classList.contains("rd-hidden")) {
      drawer.classList.add("rd-hidden");
      syncSettingsToggleBtn();
      return;
    }
    try {
      const res = await apiGet("/refdirector/config");
      if (!res?.ok) return;
      state.cachedConfig = res.config;
      const cfg = res.config;
      const sel = $('[data-cfg="active_provider"]');
      sel.innerHTML = "";
      for (const [pid, p] of Object.entries(cfg.providers || {})) {
        const opt = document.createElement("option");
        opt.value = pid;
        opt.textContent = p.label || pid;
        sel.appendChild(opt);
      }
      sel.value = cfg.active_provider || "deepseek";
      populateProviderForm(sel.value);
      $('[data-cfg="thinking_mode"]').value = cfg.thinking_mode || "high";
      $('[data-cfg="http_proxy"]').value = cfg.http_proxy || "";
      $('[data-cfg="civitai_api_key"]').value = "";
      $('[data-role="civ-key-state"]').textContent = cfg.civitai_has_key ? `（${cfg.civitai_key_masked}）` : "（可选）";
      drawer.classList.remove("rd-hidden");
      syncSettingsToggleBtn();
    } catch {}
  }

  function syncBreakOutfitUI() {
    root.querySelectorAll('[data-act="set-break-outfit"]').forEach((b) => {
      b.classList.toggle("active", (b.getAttribute("data-break") === "1") === state.breakOutfit);
    });
    const hasLoraChar = (state.charSourceType === "canvas_lora" || state.charSourceType === "local_lora") && state.selectedCharLora;
    $('[data-role="auto-lower-char-wrap"]')?.classList.toggle("rd-hidden", !(hasLoraChar && state.breakOutfit));
    updateStepSummaries();
  }

  function syncCreativityUI() {
    root.querySelectorAll('[data-act="set-creativity"]').forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-crea") === state.creativityLevel);
    });
  }

  function syncDirectionUI() {
    const canSameVibe = state.canvasPromptConfirmed === "match" && Boolean((state.canvasPromptText || "").trim());
    const svBtn = $('[data-role="same-vibe-dir-btn"]');
    const svSub = $('[data-role="same-vibe-dir-sub"]');
    if (svBtn) svBtn.style.opacity = canSameVibe ? "1" : "0.52";
    if (svSub) {
      svSub.textContent = canSameVibe
        ? "沿用上方确认的视觉构成美学，按当前角色世界观转译符号并重构新构图（非 1:1 复刻）"
        : "需先在上方确认画布提示词（或点「手填词」粘贴参考词）后启用";
    }
    root.querySelectorAll('[data-act="set-direction"]').forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-dir") === state.direction);
    });
    $('[data-in="custom_direction"]')?.classList.toggle("rd-hidden", state.direction !== "custom");
    renderThemeChips();
    renderDelusionFlavorChips();
    syncStoryboardToggleUI();
    updateStepSummaries();
  }

  // ===== Event Listeners =====
  $('[data-cfg="active_provider"]')?.addEventListener("change", (ev) => populateProviderForm(ev.target.value));
  $('[data-in="base_model"]')?.addEventListener("change", () => {
    const bm = getSelectedBaseModelInfo();
    try { localStorage.setItem("rd_base_model", bm.id); } catch {}
    const sm = $('[data-pw="style_mode"]');
    if (sm && bm.default_prompt_mode) sm.value = bm.default_prompt_mode;
  });
  $('[data-in="local_char_filter"]')?.addEventListener("input", () => loadLocalCharLoras());
  $('[data-in="local_char_show_all"]')?.addEventListener("change", (ev) => {
    state.localCharShowAll = ev.target.checked;
    loadLocalCharLoras();
  });
  $('[data-in="char_search_query"]')?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); $('[data-act="run-char-search"]')?.click(); }
  });
  $('[data-in="quick_refine_input"]')?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); runQuickRefine(); }
  });
  $('[data-in="auto_lower_char_weight"]')?.addEventListener("change", (ev) => {
    state.autoLowerCharWeight = ev.target.checked;
    renderLoraAuditBar();
  });
  $('[data-in="dir_mood"]')?.addEventListener("change", (ev) => {
    state.mood = ev.target.value || "auto";
    renderLoraAuditBar();
  });
  $('[data-role="mood-ref-input"]')?.addEventListener("change", (ev) => {
    const f = ev.target.files?.[0];
    if (f) loadMoodRefFile(f);
    ev.target.value = "";
  });
  const moodDrop = $('[data-role="mood-ref-drop"]');
  if (moodDrop) {
    moodDrop.addEventListener("dragover", (ev) => { ev.preventDefault(); moodDrop.classList.add("dragover"); });
    moodDrop.addEventListener("dragleave", () => moodDrop.classList.remove("dragover"));
    moodDrop.addEventListener("drop", (ev) => {
      ev.preventDefault();
      moodDrop.classList.remove("dragover");
      const f = ev.dataTransfer?.files?.[0];
      if (f) loadMoodRefFile(f);
    });
  }
  pwEditor?.addEventListener("input", () => {
    const snBtn = $('[data-role="series-next-btn"]');
    if (snBtn) snBtn.disabled = !pwEditor.value.trim();
  });
  root.addEventListener("paste", (ev) => {
    const items = ev.clipboardData?.items;
    if (!items) return;
    let imgFile = null;
    for (const it of items) {
      if (it.type && it.type.startsWith("image/")) {
        imgFile = it.getAsFile();
        break;
      }
    }
    if (!imgFile) return;
    if (state.activeStep === 2 && state.charProfileEditorOpen) {
      ev.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          state.charRefImageB64 = reader.result;
          renderStep2CharUI();
          showToast("main-msg", "🖼️ 已粘贴角色参考图！下次生成将直接按此图锁死外貌与身高。", "ok");
        }
      };
      reader.readAsDataURL(imgFile);
    } else if (state.activeStep === 3) {
      ev.preventDefault();
      loadMoodRefFile(imgFile);
    }
  });
  $('[data-role="offline-toolbox"]')?.addEventListener("toggle", (ev) => {
    if (ev.target.open) ensureOfflineDataLoaded();
  });
  $('[data-in="builtin_char_filter"]')?.addEventListener("input", () => renderBuiltinPickerGrid());
  $('[data-role="extlib-file-input"]')?.addEventListener("change", async (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    const res = await apiPost("/refdirector/external_library/import", { filename: f.name, content: await f.text(), lib_type: "auto" });
    showToast("main-msg", res?.ok ? res.message : res?.error || "导入失败", res?.ok ? "ok" : "err");
    state.builtinCatalog = null;
    state.outfitCatalog = null;
    await ensureOfflineDataLoaded();
    ev.target.value = "";
  });

  // ===== Unified Action Click Dispatcher =====
  root.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.getAttribute("data-act");

    if (act === "settings") {
      await openSettings(false);
    } else if (act === "open-settings-pill") {
      await openSettings(true);
    } else if (act === "close-settings") {
      $('[data-role="settings-drawer"]').classList.add("rd-hidden");
      syncSettingsToggleBtn();
    } else if (act === "toggle-profile-book") {
      state.profileBookOpen = !state.profileBookOpen;
      const drawer = $('[data-role="profile-book-drawer"]');
      if (drawer) {
        drawer.classList.toggle("rd-hidden", !state.profileBookOpen);
        if (state.profileBookOpen) await loadAndRenderProfileBook();
      }
    } else if (act === "apply-profile-book-item") {
      const idx = Number(btn.getAttribute("data-pbidx"));
      const it = state.profileBookItems[idx];
      if (!it) return;
      if (it.rel_path) {
        state.charSourceType = "local_lora";
        state.selectedCharLora = {
          rel_path: it.rel_path,
          filename: it.rel_path.replace(/\\/g, "/").split("/").pop() || it.name,
          display_name: it.name,
          strength_model: 0.78,
          strength_clip: 0.78,
          triggers: [],
          has_thumb: it.has_thumb,
          fromCanvas: false,
        };
        state.selectedCharNameInfo = null;
      } else {
        state.charSourceType = "ai_name";
        state.selectedCharLora = null;
        state.selectedCharNameInfo = {
          name_zh: it.name,
          name_en: it.name,
          franchise: it.franchise || "",
          identity_anchor: it.visual_invariants || "",
          hair_eye_lock: it.summary_zh || "",
          canonical_outfit: "",
        };
      }
      state.charProfileInfo = { ok: true, has_cached_profile: true, profile_source: it.source || "user_edited", profile: it, can_auto_vision: true };
      state.charRefImageB64 = "";
      state.stepDone[2] = true;
      state.profileBookOpen = false;
      $('[data-role="profile-book-drawer"]')?.classList.add("rd-hidden");
      renderStep2CharUI();
      setActiveStep(3);
      showToast("main-msg", `🪪 已从档案本加载角色「${it.name}」并锁定外貌与身高！`, "ok");
    } else if (act === "delete-profile-book-item") {
      const key = btn.getAttribute("data-pbkey") || "";
      if (!key) return;
      const res = await apiDelete(`/refdirector/char_profiles/${encodeURIComponent(key)}`);
      if (res?.ok) {
        await loadAndRenderProfileBook();
        showToast("main-msg", "已删除该角色缓存档案。", "info");
      } else {
        showToast("main-msg", res?.error || "删除失败", "err");
      }
    } else if (act === "dismiss-update") {
      $('[data-role="update-banner"]')?.classList.add("rd-hidden");
    } else if (act === "check-update") {
      showToast("main-msg", "🔄 正在检查 GitHub 最新版本...", "info");
      await checkForUpdates(true);
    } else if (act === "apply-update") {
      await applyOneClickUpdate();
    } else if (act === "clear-vlm-key") {
      const pid = $('[data-cfg="active_provider"]').value;
      const res = await apiPost("/refdirector/config", { providers: { [pid]: { api_key: "__CLEAR__" } } });
      if (res?.ok) { state.cachedConfig = res.config; populateProviderForm(pid); await refreshStatus(); }
    } else if (act === "save-settings") {
      btn.disabled = true;
      try {
        const pid = $('[data-cfg="active_provider"]').value;
        const res = await apiPost("/refdirector/config", {
          active_provider: pid,
          thinking_mode: $('[data-cfg="thinking_mode"]').value,
          http_proxy: $('[data-cfg="http_proxy"]').value.trim(),
          civitai_api_key: $('[data-cfg="civitai_api_key"]').value.trim(),
          providers: {
            [pid]: {
              protocol: $('[data-cfg="protocol"]').value,
              api_base: $('[data-cfg="api_base"]').value.trim(),
              model: $('[data-cfg="model"]').value.trim(),
              api_key: $('[data-cfg="api_key"]').value.trim(),
            },
          },
        });
        if (res?.ok) {
          state.cachedConfig = res.config;
          populateProviderForm(pid);
          showToast("settings-msg", "✅ 已安全保存！", "ok");
          await refreshStatus();
        } else showToast("settings-msg", res?.error || "保存失败", "err");
      } finally { btn.disabled = false; }
    } else if (act === "test-api") {
      btn.disabled = true;
      showToast("settings-msg", "🔌 正在测试 API 连通性...", "info");
      try {
        const pid = $('[data-cfg="active_provider"]').value;
        const res = await apiPost("/refdirector/test_api", {
          provider: pid,
          override_config: {
            protocol: $('[data-cfg="protocol"]').value,
            api_base: $('[data-cfg="api_base"]').value.trim(),
            model: $('[data-cfg="model"]').value.trim(),
            api_key: $('[data-cfg="api_key"]').value.trim(),
            http_proxy: $('[data-cfg="http_proxy"]').value.trim(),
          },
        });
        showToast("settings-msg", res?.message || "完成", res?.ok ? "ok" : "err");
      } finally { btn.disabled = false; }
    } else if (act === "goto-step") {
      setActiveStep(Number(btn.getAttribute("data-step") || 1));
    } else if (act === "scan-canvas-loras") {
      await scanCanvasLoras(true);
    } else if (act === "toggle-lora-role") {
      const idx = Number(btn.getAttribute("data-lidx"));
      const l = state.canvasLoras[idx];
      if (!l) return;
      l.role = l.role === "character" ? "style" : "character";
      l.useAsStyle = l.role === "style";
      if (l.role === "character") {
        state.charSourceType = "canvas_lora";
        state.selectedCharLora = { ...l, fromCanvas: true };
        state.charProfileInfo = null;
        state.charRefImageB64 = "";
        state.stepDone[2] = true;
        loadCharProfileInfo();
      } else if (state.selectedCharLora?.rel_path === l.rel_path) {
        state.charSourceType = "none";
        state.selectedCharLora = null;
        state.charProfileInfo = null;
        state.charRefImageB64 = "";
        state.stepDone[2] = false;
      }
      renderCanvasStyleList();
      renderStep2CharUI();
    } else if (act === "clear-gallery-card") {
      state.selectedGalleryCard = null;
      $('[data-role="gallery-card-banner"]')?.classList.add("rd-hidden");
      updateStepSummaries();
    } else if (act === "confirm-step-1") {
      state.stepDone[1] = true;
      setActiveStep(2);
    } else if (act === "set-char-tab") {
      const tab = btn.getAttribute("data-ctab") === "search" ? "search" : "local";
      state.charTab = tab;
      root.querySelectorAll('[data-act="set-char-tab"]').forEach((b) => b.classList.toggle("active", b.getAttribute("data-ctab") === tab));
      $('[data-role="char-tab-local"]')?.classList.toggle("rd-hidden", tab !== "local");
      $('[data-role="char-tab-search"]')?.classList.toggle("rd-hidden", tab !== "search");
      if (tab === "local" && !state.localCharLoras.length) loadLocalCharLoras();
    } else if (act === "refresh-local-char-loras") {
      await loadLocalCharLoras();
    } else if (act === "pick-local-char-lora") {
      const idx = Number(btn.getAttribute("data-lcidx"));
      const item = state.localCharLoras[idx];
      if (!item) return;
      state.charSourceType = "local_lora";
      state.selectedCharLora = { ...item, strength_model: Number(item.default_weight || 0.8), strength_clip: Number(item.default_weight || 0.8), fromCanvas: false };
      state.selectedCharNameInfo = null;
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.charProfileEditorOpen = false;
      state.stepDone[2] = true;
      renderStep2CharUI();
      renderLocalCharLoraList();
      loadCharProfileInfo();
    } else if (act === "change-step2-char") {
      state.charSourceType = "none";
      state.selectedCharLora = null;
      state.selectedCharNameInfo = null;
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.charProfileEditorOpen = false;
      state.stepDone[2] = false;
      renderStep2CharUI();
      if (!state.localCharLoras.length) loadLocalCharLoras();
    } else if (act === "toggle-char-profile-edit") {
      state.charProfileEditorOpen = !state.charProfileEditorOpen;
      renderStep2CharUI();
    } else if (act === "pick-char-ref-img") {
      $('[data-role="char-ref-input"]')?.click();
    } else if (act === "clear-char-ref-img") {
      state.charRefImageB64 = "";
      renderStep2CharUI();
    } else if (act === "save-char-profile") {
      const tgt = getCurrentCharTarget();
      if (!tgt.rel_path && !tgt.name) return;
      const payload = {
        rel_path: tgt.rel_path,
        name: tgt.name,
        profile: {
          age_body_lock: ($('[data-cprof="age_body_lock"]')?.value || "").trim(),
          visual_invariants: ($('[data-cprof="visual_invariants"]')?.value || "").trim(),
          lore_personality: ($('[data-cprof="lore_personality"]')?.value || "").trim(),
          ooc_taboos: ($('[data-cprof="ooc_taboos"]')?.value || "").trim(),
        },
      };
      btn.disabled = true;
      try {
        const res = await apiPost("/refdirector/char_profile", payload);
        if (res?.ok && res.profile) {
          state.charProfileInfo = { ok: true, has_cached_profile: true, profile_source: "user_edited", profile: res.profile, can_auto_vision: true };
          state.charProfileEditorOpen = false;
          renderStep2CharUI();
          showToast("main-msg", "💾 角色外貌与身高档案已永久保存，以后生成直接生效！", "ok");
        } else {
          showToast("main-msg", res?.error || "保存失败", "err");
        }
      } finally { btn.disabled = false; }
    } else if (act === "run-char-search") {
      const q = ($('[data-in="char_search_query"]')?.value || "").trim();
      const box = $('[data-role="char-search-result"]');
      if (!q || !box) return;
      const bm = getSelectedBaseModelInfo();
      btn.disabled = true;
      box.innerHTML = `<div style="color:#93c5fd; font-size:11px;">🔍 正在查本机角色 LoRA 并检索 C 站下载链...</div>`;
      try {
        const res = await apiPost("/refdirector/character_lookup", { query: q, base_model: bm.id, online_lora_only: true });
        state.charLookupResult = res;
        if (res?.ok && res.status === "found_local" && res.local_lora) {
          state.charSourceType = "local_lora";
          state.selectedCharLora = { ...res.local_lora, display_name: res.name_zh || res.local_lora.filename, fromCanvas: false };
          state.selectedCharNameInfo = null;
          state.charProfileInfo = null;
          state.charRefImageB64 = "";
          state.stepDone[2] = true;
          renderStep2CharUI();
          loadCharProfileInfo();
          box.innerHTML = `<div style="color:#6ee7b7; font-size:11px;">✅ 本机已装角色 LoRA，已自动选中！</div>`;
        } else if (res?.ok) {
          const links = res.search_links || {};
          const dlCards = (res.civitai_downloads || [])
            .map(
              (d, di) => `<div class="rd-local-row">
                <div style="min-width:0; flex:1;">
                  <div style="color:#fde68a; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(d.name)}</div>
                  <div style="font-size:10px; color:#94a3b8;">${escapeHtml(d.civitai_base_model || "")} · ${d.size_mb || 0}MB · <a class="rd-link" href="${escapeHtml(safeHttpUrl(d.civitai_url))}" target="_blank" rel="noopener noreferrer">C站原页 ↗</a></div>
                </div>
                <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="install-char-civ" data-cdidx="${di}" style="white-space:nowrap;">⬇️ 安装</button>
              </div>`
            )
            .join("");
          box.innerHTML = `
            <div style="font-size:11px; color:#cbd5e1;">本机未装「<b>${escapeHtml(res.name_zh || q)}</b>」角色 LoRA：</div>
            ${dlCards || `<div style="font-size:10.5px; color:#94a3b8;">暂未拉到同底模下载项，可去下方网页搜：</div>`}
            <div class="rd-btn-row" style="gap:5px;">
              ${links.civitai ? `<a class="rd-btn rd-btn-sm rd-link" href="${escapeHtml(safeHttpUrl(links.civitai))}" target="_blank" rel="noopener noreferrer">🌐 搜 Civitai ↗</a>` : ""}
              ${links.liblib ? `<a class="rd-btn rd-btn-sm rd-link" href="${escapeHtml(safeHttpUrl(links.liblib))}" target="_blank" rel="noopener noreferrer">🌐 搜 LiblibAI ↗</a>` : ""}
              <button type="button" class="rd-btn rd-btn-sm" style="border-color:rgba(56,189,248,0.5); color:#7dd3fc;" data-act="use-ai-char-name">✨ 不装 LoRA，直接让 AI 画</button>
            </div>`;
        } else {
          box.innerHTML = `<div style="color:#fca5a5; font-size:11px;">${escapeHtml(res?.error || "搜索失败")}</div>`;
        }
      } finally { btn.disabled = false; }
    } else if (act === "install-char-civ") {
      const idx = Number(btn.getAttribute("data-cdidx"));
      const d = (state.charLookupResult?.civitai_downloads || [])[idx];
      if (!d) return;
      btn.disabled = true;
      btn.textContent = "⬇️ 下载中...";
      try {
        const res = await apiPost("/refdirector/download_lora", { ...d, category: "character" });
        if (res?.ok && res.rel_path) {
          state.charSourceType = "local_lora";
          state.selectedCharLora = {
            rel_path: res.rel_path,
            filename: res.filename,
            display_name: d.name || res.filename,
            strength_model: 0.80,
            strength_clip: 0.80,
            triggers: d.trained_words || [],
            fromCanvas: false,
          };
          state.charProfileInfo = null;
          state.charRefImageB64 = "";
          state.stepDone[2] = true;
          renderStep2CharUI();
          loadCharProfileInfo();
          btn.textContent = "✅ 已安装";
        } else {
          btn.textContent = "重试";
          btn.disabled = false;
          showToast("main-msg", res?.error || "下载失败", "err");
        }
      } catch { btn.textContent = "重试"; btn.disabled = false; }
    } else if (act === "use-ai-char-name") {
      const r = state.charLookupResult || {};
      const q = ($('[data-in="char_search_query"]')?.value || "").trim();
      const bh = r.builtin_hint || {};
      state.charSourceType = "ai_name";
      state.selectedCharLora = null;
      state.selectedCharNameInfo = {
        name_zh: bh.name_zh || r.name_zh || q,
        name_en: bh.name_en || r.name_en || q,
        franchise: r.franchise || "",
        identity_anchor: bh.identity_anchor || "",
        hair_eye_lock: bh.hair_eye_lock || "",
        canonical_outfit: bh.canonical_outfit || "",
      };
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.stepDone[2] = true;
      renderStep2CharUI();
      loadCharProfileInfo();
    } else if (act === "confirm-step-2") {
      state.stepDone[2] = true;
      setActiveStep(3);
    } else if (act === "skip-step-2") {
      state.charSourceType = "none";
      state.selectedCharLora = null;
      state.selectedCharNameInfo = null;
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.charProfileEditorOpen = false;
      state.stepDone[2] = true;
      renderStep2CharUI();
      setActiveStep(3);
    } else if (act === "set-break-outfit") {
      state.breakOutfit = btn.getAttribute("data-break") === "1";
      syncBreakOutfitUI();
      renderLoraAuditBar();
    } else if (act === "set-creativity") {
      state.creativityLevel = btn.getAttribute("data-crea") || "cinematic";
      syncCreativityUI();
    } else if (act === "pick-mood-ref-img") {
      if (ev.target.closest('[data-act="clear-mood-ref-img"]')) return;
      $('[data-role="mood-ref-input"]')?.click();
    } else if (act === "clear-mood-ref-img") {
      ev.stopPropagation();
      state.moodRefImageB64 = "";
      renderMoodRefStrip();
    } else if (act === "toggle-lore-switch") {
      state.useCharacterLore = !state.useCharacterLore;
      syncSwitchCardsUI();
    } else if (act === "toggle-expr-switch") {
      state.enhanceMicroExpr = !state.enhanceMicroExpr;
      syncSwitchCardsUI();
      if (state.enhanceMicroExpr) {
        if (!state.exprLoraStatus) await loadExpressionLoraStatus();
        else renderExpressionLoraBox();
      }
      renderLoraAuditBar();
    } else if (act === "refresh-canvas-prompt") {
      syncCanvasPromptRef(true);
      showToast("main-msg", state.canvasPromptText ? "🔄 已重新读取画布正面提示词，请核对是否配套。" : "当前画布正面提示词为空。", "info");
    } else if (act === "toggle-canvas-prompt-expand") {
      state.canvasPromptExpanded = !state.canvasPromptExpanded;
      renderCanvasPromptCheckCard();
    } else if (act === "confirm-canvas-prompt") {
      const verdict = btn.getAttribute("data-cpv") === "match" ? "match" : "ignore";
      if (verdict === "match" && !(state.canvasPromptText || "").trim()) {
        showToast("main-msg", "当前提示词为空，请先点「手填词」粘贴参考提示词！", "err");
        return;
      }
      state.canvasPromptConfirmed = verdict;
      if (verdict === "match") {
        if (state.direction !== "custom" && state.direction !== "delusion") state.direction = "same_vibe_diverge";
        showToast("main-msg", state.direction === "delusion" ? "✅ 已确认画布提示词配套，并保留你选中的「⚡ 妄想风格」！" : "✅ 已确认画布提示词配套，已为你切至「同类型视觉发散」！", "ok");
      } else {
        if (state.direction === "same_vibe_diverge") state.direction = "daily_candid";
        showToast("main-msg", "已忽略画布旧提示词。", "info");
      }
      renderCanvasPromptCheckCard();
      syncDirectionUI();
      renderLoraAuditBar();
    } else if (act === "set-direction") {
      const nextDir = btn.getAttribute("data-dir") || "daily_candid";
      if (nextDir === "same_vibe_diverge" && !(state.canvasPromptConfirmed === "match" && (state.canvasPromptText || "").trim())) {
        if ((state.canvasPromptText || "").trim()) {
          showToast("main-msg", "请先在上方点「✅ 是配套的」确认画布提示词属于当前画风！", "info");
        } else {
          state.canvasPromptExpanded = true;
          renderCanvasPromptCheckCard();
          showToast("main-msg", "已展开参考词框——请粘贴参考提示词再点「✅ 是配套的」！", "info");
        }
        return;
      }
      state.direction = nextDir;
      syncDirectionUI();
      renderLoraAuditBar();
      if (state.direction === "custom") setTimeout(() => $('[data-in="custom_direction"]')?.focus(), 60);
    } else if (act === "pick-theme-tag") {
      state.themeTag = btn.getAttribute("data-ttag") || "古风国韵";
      renderThemeChips();
      updateStepSummaries();
    } else if (act === "pick-delusion-flavor") {
      state.delusionFlavor = btn.getAttribute("data-dflav") || "extreme_framing";
      renderDelusionFlavorChips();
      syncStoryboardToggleUI();
      updateStepSummaries();
    } else if (act === "install-expr-lora") {
      const civ = state.exprLoraStatus?.civitai_info;
      if (!civ) return;
      btn.disabled = true;
      btn.textContent = "⬇️ 下载中...";
      try {
        const res = await apiPost("/refdirector/download_lora", {
          download_url: civ.download_url,
          version_id: civ.version_id,
          model_id: civ.model_id,
          name: civ.name,
          filename: civ.filename,
          civitai_base_model: civ.base_model,
          trained_words: civ.trained_words,
          civitai_url: civ.civitai_url,
          category: "style",
        });
        if (res?.ok) {
          await loadExpressionLoraStatus();
          showToast("main-msg", res.message || "✅ 微表情 LoRA 已安装！", "ok");
        } else {
          btn.disabled = false;
          btn.textContent = "⬇️ 重试安装";
          showToast("main-msg", res?.error || "安装失败，可点左侧去 C 站手动下载。", "err");
        }
      } catch { btn.disabled = false; btn.textContent = "⬇️ 重试安装"; }
    } else if (act === "confirm-step-3") {
      if (state.direction === "custom" && !($('[data-in="custom_direction"]')?.value || "").trim()) {
        $('[data-in="custom_direction"]')?.focus();
        showToast("main-msg", "请先填写「自定义发散方向」内容！", "err");
        return;
      }
      if (state.direction === "same_vibe_diverge" && !(state.canvasPromptConfirmed === "match" && (state.canvasPromptText || "").trim())) {
        showToast("main-msg", "请先确认上方画布提示词后再进入下一步！", "err");
        return;
      }
      state.stepDone[3] = true;
      setActiveStep(4);
    } else if (act === "refresh-workflow-ar") {
      syncActiveWorkflowAspect();
    } else if (act === "toggle-storyboard-3x") {
      state.storyboard3x = !state.storyboard3x;
      syncStoryboardToggleUI();
    } else if (act === "run-director-generate") {
      await runDirectorGenerate({ isReroll: false, isSeriesNext: false });
    } else if (act === "run-director-reroll") {
      await runDirectorGenerate({ isReroll: true, isSeriesNext: false });
    } else if (act === "run-series-next") {
      await runDirectorGenerate({ isReroll: false, isSeriesNext: true });
    } else if (act === "select-variant") {
      const idx = Number(btn.getAttribute("data-vidx") || 0);
      applySelectedVariantToUI(idx);
    } else if (act === "queue-all-variants") {
      if (!state.variants.length) return;
      btn.disabled = true;
      let queued = 0;
      try {
        for (let i = 0; i < state.variants.length; i++) {
          applySelectedVariantToUI(i);
          writeCurrentPlanToCanvas(`3组分镜连跑 · ${state.variants[i].slot_id || i + 1}`);
          const qr = await queueCurrentCanvasPrompt(1);
          if (qr.ok) queued++;
          await new Promise((r) => setTimeout(r, 220));
        }
        showToast("main-msg", `⚡ 已将全部 ${queued}/${state.variants.length} 组差异分镜依次送入 ComfyUI 出图队列！`, queued > 0 ? "ok" : "err");
      } finally { btn.disabled = false; }
    } else if (act === "reroll-part") {
      const part = btn.getAttribute("data-part") || "outfit";
      await runTargetedPartReroll(part);
    } else if (act === "toggle-prompt-view") {
      state.promptViewMode = state.promptViewMode === "blocks" ? "text" : "blocks";
      renderPromptBlocksView();
      if (state.promptViewMode === "text") pwEditor?.focus();
    } else if (act === "run-quick-refine") {
      await runQuickRefine();
    } else if (act === "apply-audit-fixes") {
      const audit = state.lastLoraAudit || computeLocalAudit();
      const ws = audit.warnings || [];
      for (const w of ws) {
        if (w.action === "scale_down" && w.scale_ratio) {
          const r = Number(w.scale_ratio);
          state.canvasLoras
            .filter((x) => x.role !== "character" && x.role !== "expression" && x.useAsStyle)
            .forEach((x) => {
              const nw = Math.max(0.1, Number((Number(x.strength_model || 0.4) * r).toFixed(2)));
              x.strength_model = nw;
              x.strength_clip = nw;
            });
          renderCanvasStyleList();
        }
      }
      for (const w of ws) {
        if (w.action === "lower_char" && state.selectedCharLora) {
          state.selectedCharLora.strength_model = 0.72;
          state.selectedCharLora.strength_clip = 0.72;
          renderStep2CharUI();
        } else if (w.action === "adjust_style" && w.lora_key) {
          const hit = state.canvasLoras.find((x) => x.rel_path === w.lora_key);
          if (hit) {
            const cap = Number(w.suggested_weight || 0.22);
            hit.strength_model = Math.min(Number(hit.strength_model || cap), cap);
            hit.strength_clip = hit.strength_model;
          }
          renderCanvasStyleList();
        } else if (w.action === "lower_expr") {
          state.exprLoraWeight = 0.75;
          renderExpressionLoraBox();
        }
      }
      renderLoraAuditBar();
      showToast("main-msg", "✅ 已一键收敛为护脸安全权重！", "ok");
    } else if (act === "pw-read-canvas") {
      const r = readPromptFromCanvas();
      if (r.ok) {
        pwEditor.value = r.text;
        state.promptViewMode = "text";
        renderPromptBlocksView();
        showToast("main-msg", "📥 已读取画布正面提示词。", "ok");
      } else showToast("main-msg", r.message, "err");
    } else if (act === "pw-copy") {
      if (pwEditor.value.trim()) {
        try { await navigator.clipboard.writeText(pwEditor.value.trim()); showToast("main-msg", "📋 已复制提示词！", "ok"); } catch {}
      }
    } else if (act === "apply-all") {
      const wr = writeCurrentPlanToCanvas("视觉导演一键写入");
      showToast("main-msg", wr.msgs.length ? wr.msgs.join("\n") : "请先生成提示词后再写入画布。", wr.ok ? "ok" : "err");
    } else if (act === "apply-and-queue") {
      const wr = writeCurrentPlanToCanvas("视觉导演写入并出图");
      if (!wr.msgs.length) {
        showToast("main-msg", "请先生成提示词后再出图。", "err");
        return;
      }
      const qr = await queueCurrentCanvasPrompt(1);
      showToast("main-msg", [...wr.msgs, qr.message].join("\n"), wr.ok && qr.ok ? "ok" : "err");
    } else if (act === "undo-canvas-write") {
      const ur = restoreHistorySnapshot(null, { onPromptRestored: (t) => { pwEditor.value = t; state.promptViewMode = "text"; renderPromptBlocksView(); } });
      syncUndoHistoryUI();
      showToast("main-msg", ur.message, ur.ok ? "ok" : "err");
    } else if (act === "toggle-history") {
      const drawer = $('[data-role="history-drawer"]');
      if (drawer) {
        drawer.classList.toggle("rd-hidden");
        if (!drawer.classList.contains("rd-hidden")) renderHistoryDrawer();
      }
    } else if (act === "restore-history-snap") {
      const ur = restoreHistorySnapshot(btn.getAttribute("data-snapid") || "", { onPromptRestored: (t) => { pwEditor.value = t; state.promptViewMode = "text"; renderPromptBlocksView(); } });
      syncUndoHistoryUI();
      showToast("main-msg", ur.message, ur.ok ? "ok" : "err");
    } else if (act === "open-gallery" || act === "open-gallery-chars") {
      await openGallery(act === "open-gallery-chars" ? "characters" : "gallery");
    } else if (act === "extlib-import-btn") {
      $('[data-role="extlib-file-input"]')?.click();
    } else if (act === "builtin-fidelity") {
      state.builtinFidelityFilter = btn.getAttribute("data-fid") || "all";
      renderBuiltinPickerGrid();
    } else if (act === "builtin-franchise") {
      state.builtinFranchiseFilter = btn.getAttribute("data-franchise") || "全部";
      renderBuiltinPickerGrid();
    } else if (act === "pick-offline-builtin-char") {
      const cid = btn.getAttribute("data-cid") || "";
      const hit = (state.builtinCatalog?.items || []).find((c) => c.id === cid);
      if (hit) {
        state.charSourceType = "ai_name";
        state.selectedCharLora = null;
        state.selectedCharNameInfo = {
          name_zh: hit.name_zh,
          name_en: hit.name_en,
          franchise: hit.franchise_zh,
          identity_anchor: hit.identity_anchor,
          hair_eye_lock: hit.hair_eye_lock,
          canonical_outfit: hit.canonical_outfit,
        };
        state.charProfileInfo = null;
        state.charRefImageB64 = "";
        state.stepDone[2] = true;
        renderStep2CharUI();
        loadCharProfileInfo();
        const cur = pwEditor.value.trim();
        const anchor = hit.prompt_with_outfit || hit.identity_anchor || "";
        if (anchor && !cur.toLowerCase().includes(anchor.slice(0, 28).toLowerCase())) {
          pwEditor.value = cur ? `${anchor}, ${cur}` : anchor;
        }
        showToast("main-msg", `🎭 已选用离线内置角色「${hit.name_zh}」！`, "ok");
      }
    } else if (act === "pick-offline-vibe") {
      state.selectedOfflineVibe = btn.getAttribute("data-vid") || "daily";
      renderOfflineVibeChips();
    } else if (act === "offline-outfit-draw") {
      const bm = getSelectedBaseModelInfo();
      const res = await apiPost("/refdirector/outfits/generate", {
        theme_id: state.selectedOfflineVibe,
        base_model: bm.id,
        style_mode: $('[data-pw="style_mode"]')?.value || "natural_en",
        avoid_recent: state.recentOfflineOutfits.slice(-10),
        use_api: false,
      });
      if (res?.ok && res.prompt_en) {
        state.lastOfflineOutfit = res;
        state.recentOfflineOutfits.push(res.title_zh || res.prompt_en.slice(0, 50));
        const box = $('[data-role="offline-outfit-result"]');
        if (box) {
          box.innerHTML = `
            <b style="color:#fbcfe8;">🧩 ${escapeHtml(res.title_zh)}</b>
            <div style="color:#e9d5ff; user-select:all;">${escapeHtml(res.prompt_en)}</div>
            <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="apply-offline-gen">✍️ 套用到提示词框</button>`;
          box.classList.remove("rd-hidden");
        }
      }
    } else if (act === "apply-offline-gen") {
      if (state.lastOfflineOutfit?.prompt_en) {
        applyOfflineOutfitToEditor(state.lastOfflineOutfit.prompt_en, state.lastOfflineOutfit.title_zh || "离线抽卡穿搭");
      }
    } else if (act === "apply-offline-preset") {
      const oid = $('[data-in="outfit_preset_select"]')?.value || "";
      const o = (state.outfitCatalog?.items || []).find((x) => x.id === oid);
      if (o) applyOfflineOutfitToEditor(o.prompt_en, o.name_zh);
    }
  });

  // Initial sync
  syncBreakOutfitUI();
  syncCreativityUI();
  syncSwitchCardsUI();
  syncStoryboardToggleUI();
  syncCanvasPromptRef(true);
  syncDirectionUI();
  syncUndoHistoryUI();
  refreshStatus();
  scanCanvasLoras(true);
  syncActiveWorkflowAspect();
  setTimeout(() => {
    scanCanvasLoras(true);
    syncCanvasPromptRef(false);
    syncActiveWorkflowAspect();
    checkForUpdates(false);
  }, 1200);

  _persistedDirectorInstance = {
    root,
    onReattach() {
      silentCheckCanvasLoraDrift();
      syncCanvasPromptRef(false);
      syncActiveWorkflowAspect();
      renderLoraAuditBar();
    },
  };
}

app.registerExtension({
  name: "ComfyUI.RefDirector.Sidebar",
  async setup() {
    if (app.extensionManager?.registerSidebarTab) {
      app.extensionManager.registerSidebarTab({
        id: "refdirector-sidebar",
        icon: "pi pi-sparkles",
        title: "视觉导演",
        tooltip: "RefDirector 视觉导演工作台（电影级四步发散 · 3组分镜 · 局部重骰 · 续拍 · 离线保底箱）",
        type: "custom",
        render: renderRefDirectorPanel,
      });
    }
  },
});
