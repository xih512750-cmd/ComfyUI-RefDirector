/**
 * ComfyUI-RefDirector — Centralized Sidebar Store, Constants & Shared Helpers (core layer)
 * Pure native ES Module (zero side effects on import).
 */

import { escapeHtml, buildApiUrl } from "./api.js";

export const _RD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=";
export const _RD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3";
export const FRONTEND_VERSION = "1.6.0";

export const THEME_CHIPS = [
  "古风国韵",
  "校园青春",
  "甜酷街拍",
  "轻奢礼服",
  "海边度假",
  "赛博都市",
  "奇幻童话",
  "运动活力",
];

export const DELUSION_FLAVORS = [
  { id: "extreme_framing", label: "🔥 极限构图破局", tip: "不改世界观，把镜头透视、光影反差与动态张力逼到年度画集封面级别" },
  { id: "megastructure_spectacle", label: "🌌 巨物奇观狂想", tip: "把微小日常动作吹成百倍夸张的倒悬都市/万米星云/巨物奇观" },
  { id: "absurd_contrast", label: "🎭 荒诞反差剧场", tip: "事件极度离谱夸张 × 角色微表情极度淡定或得意的强喜剧反差" },
  { id: "minimal_high_impact", label: "✂️ 极简高压暴击", tip: "删掉 40% 冗余铺垫与流水账，只留高爆点核心奇观把爆发权交还给底模" },
];

export const BASE_PRESETS = {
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

export const ICO = {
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

export function renderLoraThumbHtml(relPath, displayName, hasThumb, isChar = false, profileKey = "") {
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

export function createInitialState() {
  return {
    statusData: null,
    cachedConfig: null,
    // Wizard step state (1..4)
    activeStep: 1,
    stepDone: { 1: false, 2: false, 3: false },
    // Step 1: Canvas style base LoRAs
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
    creativityLevel: "cinematic",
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
    promptViewMode: "blocks",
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
}

export function createDirectorContext(root) {
  const state = createInitialState();
  const $ = (sel) => root.querySelector(sel);
  const getEditor = () => $('[data-pw="editor"]');

  function showToast(role, text, kind = "info") {
    const el = $(`[data-role="${role}"]`);
    if (!el) return;
    el.className = `rd-toast rd-toast-${kind}`;
    el.textContent = text;
    el.classList.remove("rd-hidden");
  }

  function stopProgressStage() {
    if (state.progressTimer) {
      clearInterval(state.progressTimer);
      state.progressTimer = null;
    }
    $('[data-role="progress-stage"]')?.classList.add("rd-hidden");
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

  return {
    root,
    state,
    $,
    getEditor,
    showToast,
    startProgressStage,
    stopProgressStage,
    recordTokens,
    getSelectedBaseModelInfo,
    getCurrentCharTarget,
    buildCharInfoPayload,
    // Cross-component hooks wired by refdirector_sidebar.js
    actions: {},
  };
}
