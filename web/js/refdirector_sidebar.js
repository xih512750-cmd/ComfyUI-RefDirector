/**
 * ComfyUI-RefDirector — Guided 4-Step Visual Director Divergence Workbench (v1.4.0)
 *
 * Online-First 4-Step Guided Flow (Primary Stage):
 *   Step 1: Read active canvas LoRA loader & confirm Style Base LoRAs (+ 0-token conflict check)
 *   Step 2: Auto-detect Character LoRA from canvas -> auto 4-tier visual grounding (no manual card!) ->
 *           else pick Local Character LoRA or search by name (+ optional paste-image / edit profile)
 *   Step 3: Explicitly choose Keep vs Break Canon Outfit -> Top Custom Direction + 4 clear directions ->
 *           Character Lore/Age/Personality Alignment Toggle (Anti-OOC) + Optional Micro-Expression Boost LoRA
 *   Step 4: Auto-follow active ComfyUI workflow aspect ratio -> Face-Shield Conflict Audit -> Generate & Re-roll -> 1-click write to canvas
 *
 * Bottom Single Collapsible Box:
 *   Offline Floor Toolbox (0-API · 72 Gallery + 136 Built-in Characters + Offline Outfits — clearly marked limited ceiling)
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

  const FRONTEND_VERSION = "1.4.0";
  const state = {
    statusData: null,
    cachedConfig: null,
    // Wizard step state (1..4)
    activeStep: 1,
    stepDone: { 1: false, 2: false, 3: false },
    // Step 1: Canvas style base LoRAs (auto-read & confirmed by user)
    canvasLoras: [], // [{ rel_path, filename, display_name, strength_model, strength_clip, triggers, role, useAsStyle }]
    selectedGalleryCard: null, // optional when sent from offline gallery
    // Step 2: Character source (canvas_lora | local_lora | ai_name | none)
    charTab: "local", // local | search
    charSourceType: "none",
    selectedCharLora: null, // { rel_path, filename, display_name, strength_model, triggers, fromCanvas }
    selectedCharNameInfo: null, // { name_zh, name_en, franchise, identity_anchor, hair_eye_lock, canonical_outfit }
    charProfileInfo: null, // v1.2.0 auto visual grounding + cached profile info
    charRefImageB64: "", // optional user pasted/uploaded character image override
    charProfileEditorOpen: false,
    localCharLoras: [],
    localCharShowAll: false,
    charLookupResult: null,
    // Step 3: Canvas prompt check + divergence controls (v1.3.0 same_vibe_diverge!)
    canvasPromptText: "",
    canvasPromptNodeName: "",
    canvasPromptConfirmed: "unconfirmed", // "unconfirmed" | "match" | "ignore"
    canvasPromptExpanded: false,
    breakOutfit: true,
    autoLowerCharWeight: true,
    useCharacterLore: true,
    direction: "daily_candid", // custom | same_vibe_diverge | daily_candid | date_warm | theme_shoot | polish_only
    themeTag: "古风国韵",
    mood: "auto",
    enhanceMicroExpr: false,
    exprLoraStatus: null,
    exprLoraWeight: 0.72,
    // Step 4: Auto-detected workflow aspect ratio & generation history
    workflowW: 832,
    workflowH: 1248,
    workflowArId: "2:3",
    workflowNodeName: "",
    avoidScenarios: [],
    lastLoraAudit: null,
    lastDirectorNegPatch: [],
    sessionTokens: 0,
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
    <!-- Compact Top Header -->
    <div class="rd-header">
      <div class="rd-title">🎬 视觉导演工作台 <span data-role="version-tag" data-act="check-update" title="点击手动检查 GitHub 最新版本" style="font-size:11px; font-weight:500; color:#64748b; cursor:pointer;">v1.4.0</span></div>
      <div class="rd-btn-row" style="gap:4px;">
        <span class="rd-pill rd-pill-slot" data-role="provider-pill" data-act="open-settings-pill" style="cursor:pointer;">检测 API...</span>
        <button class="rd-btn rd-btn-sm" data-act="settings" data-role="settings-toggle-btn">⚙️ 设置 ▾</button>
      </div>
    </div>

    <!-- Auto Update Notice & 1-Click Self-Update Banner -->
    <div data-role="update-banner" class="rd-toast rd-toast-info rd-hidden" style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; border-color:rgba(99,102,241,0.55); background:rgba(79,70,229,0.16); color:#e0e7ff;">
      <span data-role="update-text" style="flex:1; min-width:140px;">🆕 发现新版本</span>
      <div class="rd-btn-row" style="gap:4px; flex-wrap:nowrap;">
        <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="apply-update" data-role="apply-update-btn" style="padding:2px 8px; white-space:nowrap;">⬇️ 一键更新</button>
        <a data-role="update-link" class="rd-btn rd-btn-sm rd-link" style="color:#a5b4fc; white-space:nowrap;" href="#" target="_blank" rel="noopener noreferrer">日志 ↗</a>
        <button type="button" class="rd-btn rd-btn-sm" data-act="dismiss-update" title="本次隐藏" style="padding:2px 6px;">✕</button>
      </div>
    </div>

    <!-- Settings Drawer (Auto-shares RefStyleLoRA API Key) -->
    <div class="rd-card rd-hidden" data-role="settings-drawer">
      <div class="rd-card-head">
        <span class="rd-card-title">⚙️ 在线视觉 API 设置</span>
        <button class="rd-btn rd-btn-sm" data-act="close-settings">收起</button>
      </div>
      <div class="rd-sec-note">
        🔒 密钥保存在插件仓外 <code>ComfyUI/user/default/ComfyUI-RefDirector/secrets.json</code>；如已装 <code>ComfyUI-RefStyleLoRA</code> 会自动共享同一份密钥，无需重复填写。
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>模型服务商</label>
          <select class="rd-select" data-cfg="active_provider"></select>
        </div>
        <div class="rd-field">
          <label>思考强度</label>
          <select class="rd-select" data-cfg="thinking_mode">
            <option value="high">高度思考 · 最准</option>
            <option value="low">轻度思考 · 均衡</option>
            <option value="disabled">关闭思考 · 极速</option>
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
          <button class="rd-btn rd-btn-danger rd-btn-sm" data-act="clear-vlm-key">清除</button>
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
        <button class="rd-btn rd-btn-accent" style="flex:1;" data-act="save-settings">💾 安全保存</button>
        <button class="rd-btn" data-act="test-api">🔌 测试连通</button>
      </div>
      <div data-role="settings-msg" class="rd-toast rd-toast-info rd-hidden"></div>
    </div>

    <!-- ============================================================ -->
    <!-- PRIMARY STAGE: BIG GUIDED ONLINE DIVERGENCE WORKBENCH        -->
    <!-- ============================================================ -->
    <div class="rd-workbench" data-role="main-workbench">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <div>
          <div style="font-size:13px; font-weight:700; color:#f5f3ff;">✨ 在线 AI 发散导演台（推荐）</div>
          <div style="font-size:10.5px; color:#94a3b8; margin-top:1px;">按下面 4 步走：读取画布画风 → 选角色 → 选发散方向 → 一键出大片</div>
        </div>
        <select class="rd-select" data-in="base_model" style="width:auto; padding:2px 6px; font-size:11px;" title="当前出图使用的底模">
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

      <!-- Guided 4-Step Progress Bar -->
      <div class="rd-stepper" data-role="stepper">
        <button type="button" class="rd-step-pill active" data-act="goto-step" data-step="1">① 画风底子</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="2">② 选角色</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="3">③ 怎么发散</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="4">④ 生成写入</button>
      </div>

      <!-- ================= STEP 1: CONFIRM STYLE BASE FROM CANVAS LOADER ================= -->
      <div class="rd-step-block active" data-role="step-card-1">
        <div class="rd-step-summary" data-act="goto-step" data-step="1">
          <span class="rd-step-summary-txt" data-role="step1-summary"><b>第 1 步 · 确认画风底子</b>（从当前画布 LoRA 加载器读取）</span>
          <span class="rd-pill rd-pill-slot" data-role="step1-badge">进行中</span>
        </div>
        <div data-role="step1-body" style="display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <span style="font-size:11px; color:#94a3b8;">已自动读取你画布上开启的 LoRA，请勾选确认哪些作为「画风底子」：</span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="scan-canvas-loras" style="white-space:nowrap;">🔄 重新读取</button>
          </div>
          <div data-role="canvas-style-list" style="display:flex; flex-direction:column; gap:5px;"></div>
          <div data-role="gallery-card-banner" class="rd-hidden" style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:#0d1a2a; border:1px solid rgba(56,189,248,0.45); border-radius:6px; padding:5px 7px; font-size:11px; color:#bae6fd;">
            <span data-role="gallery-card-banner-text"></span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="clear-gallery-card" style="padding:1px 6px;">✕</button>
          </div>
          <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="padding:7px 10px;" data-act="confirm-step-1">✅ 确认画风底子，进入第 2 步 →</button>
        </div>
      </div>

      <!-- ================= STEP 2: DETECT CANVAS CHAR -> ELSE LOCAL LORA / SEARCH NAME ================= -->
      <div class="rd-step-block" data-role="step-card-2">
        <div class="rd-step-summary" data-act="goto-step" data-step="2">
          <span class="rd-step-summary-txt" data-role="step2-summary"><b>第 2 步 · 选定要画的角色</b>（优先认画布角色 LoRA）</span>
          <span class="rd-pill rd-pill-slot" data-role="step2-badge">待完成</span>
        </div>
        <div data-role="step2-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:7px;">
          <div data-role="step2-selected-box" class="rd-hidden"></div>

          <div data-role="step2-picker-wrap" style="display:flex; flex-direction:column; gap:6px;">
            <div style="font-size:11px; color:#94a3b8;" data-role="step2-picker-hint">画布里暂未检测到角色 LoRA，请任选一种方式指定角色：</div>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-char-tab" data-ctab="local">📂 从本机 LoRA 库挑</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-char-tab" data-ctab="search">🔍 输入角色名去搜</button>
            </div>

            <!-- Tab A: Local Character LoRA Library (models/loras/, NOT built-in 136) -->
            <div data-role="char-tab-local" style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px;">
                <input class="rd-input" data-in="local_char_filter" placeholder="搜本机角色 LoRA 文件名（如：Robin / Furina / 胡桃）" />
                <button type="button" class="rd-btn rd-btn-sm" data-act="refresh-local-char-loras" title="重新扫描本地 models/loras/">🔄</button>
              </div>
              <label class="rd-check-row" style="font-size:10.5px; color:#94a3b8;">
                <input type="checkbox" data-in="local_char_show_all" />
                <span>显示全部本地 LoRA（如果角色没放在「角色」子文件夹里请勾选）</span>
              </label>
              <div class="rd-local-list" data-role="local-char-list">
                <div style="color:#64748b; font-size:11px; padding:6px;">正在读取本机角色 LoRA...</div>
              </div>
            </div>

            <!-- Tab B: Search Character by Name (Local -> Civitai Download / AI Text Fallback) -->
            <div data-role="char-tab-search" class="rd-hidden" style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px;">
                <input class="rd-input" data-in="char_search_query" placeholder="输入任意角色名（如：胡桃 / 流萤 / 守岸人 / 初音未来）" />
                <button type="button" class="rd-btn rd-btn-sm" data-act="run-char-search" style="white-space:nowrap;">🔍 搜角色</button>
              </div>
              <div data-role="char-search-result" style="display:flex; flex-direction:column; gap:5px;"></div>
            </div>
          </div>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="flex:1; padding:7px 10px;" data-act="confirm-step-2">✅ 确认角色，进入第 3 步 →</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="skip-step-2" title="不固定特定角色，让 AI 自由发挥原创人物">不指定角色</button>
          </div>
        </div>
      </div>

      <!-- ================= STEP 3: CANVAS PROMPT CHECK + OUTFIT BREAK + SAME-VIBE / CUSTOM / 4 DIRECTIONS ================= -->
      <div class="rd-step-block" data-role="step-card-3">
        <div class="rd-step-summary" data-act="goto-step" data-step="3">
          <span class="rd-step-summary-txt" data-role="step3-summary"><b>第 3 步 · 核对画布提示词 & 选发散路线</b></span>
          <span class="rd-pill rd-pill-slot" data-role="step3-badge">待完成</span>
        </div>
        <div data-role="step3-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:8px;">
          <!-- 3.0 Active Canvas Positive Prompt Verification Card (v1.3.0) -->
          <div data-role="canvas-prompt-check-card" style="background:#0c1322; border:1px solid #24334f; border-radius:8px; padding:7px 8px; display:flex; flex-direction:column; gap:5px;"></div>

          <!-- 3.1 Explicit User Choice: Break Original Outfit vs Keep Original Outfit -->
          <div style="display:flex; flex-direction:column; gap:4px;">
            <div style="font-size:11px; color:#cbd5e1; font-weight:600;">② 衣服怎么处理？（由你亲自决定）</div>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-break-outfit" data-break="1" title="脱掉原皮服装，让 AI 按发散场景自由设计契合角色的新穿搭">✨ 打破原皮 · 换新穿搭</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-break-outfit" data-break="0" title="保留角色原本的招牌服装，重点发散新场景、互动与微表情">👗 保留原皮服装</button>
            </div>
            <label class="rd-check-row rd-hidden" data-role="auto-lower-char-wrap" style="font-size:10.5px; color:#fde68a;">
              <input type="checkbox" data-in="auto_lower_char_weight" checked />
              <span>打破原皮时自动把角色 LoRA 权重调到 0.72（防权重过高拉回原皮衣服）</span>
            </label>
          </div>

          <!-- 3.2 Divergence Direction: TOP Custom + Same-Vibe Visual Transcreation + 4 Clear Preset Buttons -->
          <div style="display:flex; flex-direction:column; gap:5px;">
            <div style="font-size:11px; color:#cbd5e1; font-weight:600;">③ 选择发散方向（单选）</div>
            <button type="button" class="rd-dir-btn rd-dir-btn-custom" data-act="set-direction" data-dir="custom">
              <b>✍️ 自定义发散方向（自由填写 · 拉高上限）</b>
              <span>不受任何固定模板限制，写下你想拍的任何脑洞、服装风格或故事瞬间</span>
            </button>
            <textarea class="rd-textarea rd-hidden" data-in="custom_direction" style="min-height:62px; font-size:11.5px;" placeholder="例：雨夜便利店屋檐下躲雨，手里捧着刚买的热关东煮，回头朝镜头俏皮一笑；或者：穿宽松白衬衫在落地窗前撸猫晒太阳..."></textarea>

            <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="same_vibe_diverge" data-role="same-vibe-dir-btn" style="border-color:rgba(56,189,248,0.48); background:rgba(14,32,54,0.75);">
              <b>🌀 同类型视觉发散（保构成美学 · 换构图与角色元素，非 1:1 复刻）</b>
              <span data-role="same-vibe-dir-sub">沿用上方确认后的画布提示词视觉语法，按当前角色世界观转译建筑/符号并重构动作与走线</span>
            </button>

            <div class="rd-dir-grid">
              <button type="button" class="rd-dir-btn active" data-act="set-direction" data-dir="daily_candid">
                <b>☕ 日常生活抓拍</b>
                <span>街角/咖啡馆/房间里的自然生活瞬间</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="date_warm">
                <b>💕 温柔约会时刻</b>
                <span>心动暖光氛围、甜美互动眼神</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="theme_shoot">
                <b>🎭 换个主题拍大片</b>
                <span>古风/校园/甜酷/礼服/赛博等大题材</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="polish_only">
                <b>🎯 保留原味提神态</b>
                <span>不大改风格，专注升级微表情与景深</span>
              </button>
            </div>

            <div data-role="theme-chips-wrap" class="rd-chip-bar rd-hidden" style="margin:2px 0 0;"></div>
          </div>

          <!-- 3.3 Mood & Lighting -->
          <div style="display:flex; align-items:center; gap:6px;">
            <label style="font-size:11px; color:#cbd5e1; white-space:nowrap;">④ 画面气氛</label>
            <select class="rd-select" data-in="dir_mood" style="flex:1; padding:4px 6px; font-size:11px;">
              <option value="auto">🧠 跟着角色性格自动配光（不崩人设 · 推荐）</option>
              <option value="bright_energetic">☀️ 明亮元气 · 阳光高饱和</option>
              <option value="gentle_healing">🌸 温柔治愈 · 午后暖光</option>
              <option value="lazy_cozy">☕ 慵懒松弛 · 日常胶片</option>
              <option value="cinematic_cool">🎬 电影质感 · 戏剧光影</option>
              <option value="follow_ref">🎨 顺着画风本身的气氛走</option>
            </select>
          </div>

          <!-- 3.35 Character Lore / Age / Personality Alignment Toggle (Anti-OOC, v1.2.0) -->
          <div style="background:#0c1322; border:1px solid #24334f; border-radius:7px; padding:6px 8px; display:flex; flex-direction:column; gap:3px;">
            <label class="rd-check-row" style="font-size:11.5px; color:#e0e7ff; font-weight:600;">
              <input type="checkbox" data-in="use_character_lore" checked />
              <span>🧠 关联角色故事背景、性格与年龄设定 <span style="font-size:10px; font-weight:500; color:#6ee7b7;">（防 OOC · 推荐开启）</span></span>
            </label>
            <div style="font-size:10px; color:#94a3b8; line-height:1.4;">开启后会先核对角色真实身高年龄与性格，不给幼态角色塞成熟服饰/违和道具；取消可自由跨界发散（仍死锁发型、发色与身高）。</div>
          </div>

          <!-- 3.4 Optional Micro-Expression Boost LoRA (Auto-detect local better-expression or show Civitai link!) -->
          <div style="background:#0c1322; border:1px solid #24334f; border-radius:7px; padding:7px 8px; display:flex; flex-direction:column; gap:5px;">
            <label class="rd-check-row" style="font-size:11.5px; color:#e0e7ff; font-weight:600;">
              <input type="checkbox" data-in="enhance_micro_expr" />
              <span>😊 开启微表情加强 <span style="font-size:10px; font-weight:500; color:#94a3b8;">（可选 · 表情更生动，修复侧脸僵硬）</span></span>
            </label>
            <div data-role="expr-lora-status-box" style="font-size:10.5px; color:#94a3b8; line-height:1.45;">正在检测本机是否已安装微表情 LoRA...</div>
          </div>

          <input class="rd-input" data-in="extra_idea" style="font-size:11px;" placeholder="补充细节（选填）：如「手里端着热拿铁」「稍微有点不好意思」" />

          <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="padding:8px 10px;" data-act="confirm-step-3">✨ 下一步：去生成发散提示词 →</button>
        </div>
      </div>

      <!-- ================= STEP 4: AUTO WORKFLOW ASPECT + GENERATE + WRITE CANVAS ================= -->
      <div class="rd-step-block" data-role="step-card-4">
        <div class="rd-step-summary" data-act="goto-step" data-step="4">
          <span class="rd-step-summary-txt" data-role="step4-summary"><b>第 4 步 · 生成发散提示词 & 写入画布</b></span>
          <span class="rd-pill rd-pill-slot" data-role="step4-badge">待生成</span>
        </div>
        <div data-role="step4-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:7px;">
          <!-- Auto-detected Active Workflow Aspect Ratio (NO manual aspect grid!) -->
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:#0b1220; border:1px solid #1e2d48; border-radius:6px; padding:5px 7px; font-size:11px;">
            <span data-role="workflow-ar-badge" style="color:#a5b4fc;">📐 正在自动识别当前工作流画面比例...</span>
            <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px; font-size:10.5px;" data-act="refresh-workflow-ar" title="重新读取当前打开工作流的宽高">🔄</button>
          </div>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-primary" style="flex:1.4; padding:8px 10px;" data-act="run-director-generate" data-role="director-run-btn">✨ 生成发散提示词</button>
            <button type="button" class="rd-btn" style="flex:0.8; padding:8px 8px; border-color:rgba(192,132,252,0.55); color:#e9d5ff;" data-act="run-director-reroll" data-role="director-reroll-btn" title="避开刚生成过的场景，重新发散一个全新脑洞！">🎲 换个脑洞</button>
          </div>

          <!-- Plain-Language 3-Line Story Summary -->
          <div data-role="dir-story-brief" class="rd-dir-brief rd-hidden"></div>

          <!-- Zero-Token LoRA Conflict Safety Bar (Only shown when real conflict detected) -->
          <div data-role="lora-audit-bar" class="rd-audit-bar rd-hidden"></div>

          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <span style="font-size:11px; color:#94a3b8;">生成的纯净提示词（可直接微调）：</span>
            <div class="rd-btn-row" style="gap:4px;">
              <select class="rd-select" data-pw="style_mode" style="width:auto; padding:1px 5px; font-size:10.5px;">
                <option value="natural_en">自然英文</option>
                <option value="natural_zh">中文描述</option>
                <option value="moss_tags">MOSS 标签</option>
                <option value="nai_artist">NAI 标签</option>
                <option value="danbooru_tags">Danbooru标签</option>
              </select>
              <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px; font-size:10.5px;" data-act="pw-read-canvas">📥 读画布</button>
            </div>
          </div>

          <textarea class="rd-textarea" data-pw="editor" placeholder="点上方「✨ 生成发散提示词」后，这里会自动填好去掉多余标签、带生动微表情与前景道具的纯净提示词..."></textarea>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-accent" style="flex:1;" data-act="apply-all">🚀 一键写入画布（LoRA + 提示词）</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="undo-canvas-write" data-role="undo-btn" disabled>↩ 撤销</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-history" data-role="history-btn">📜 历史</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="pw-copy">复制</button>
          </div>
          <div data-role="history-drawer" class="rd-history-drawer rd-hidden"></div>
        </div>
      </div>

      <div data-role="main-msg" class="rd-toast rd-toast-info rd-hidden"></div>
      <div data-role="token-bar" class="rd-token-bar rd-hidden"></div>
    </div>

    <!-- ============================================================ -->
    <!-- BOTTOM COLLAPSED BOX: OFFLINE FLOOR TOOLBOX (LIMITED CEILING) -->
    <!-- ============================================================ -->
    <details class="rd-details rd-offline-box" data-role="offline-toolbox">
      <summary style="color:#94a3b8; font-size:11.5px;">📦 离线保底工具箱（免 API · 72 画廊 / 136 内置角色 / 固定换装 · 备注：发散有限，上限较低）</summary>
      <div style="display:flex; flex-direction:column; gap:9px; margin-top:8px;">
        <div style="font-size:10.5px; color:#94a3b8; background:#0b101b; border:1px solid #1e293b; border-radius:6px; padding:5px 7px; line-height:1.4;">
          ℹ️ <b>离线版本说明</b>：未接 API 时可用这里保底出图（72 套现成画廊 + 136 个内置角色 + 固定/离线穿搭），但受限于固定词库，<b>发散有限、创意上限较低</b>；追求高上限原创大片请使用上方「✨ 在线 AI 发散导演台」。
        </div>

        <!-- Offline 1: 72-Card Style Gallery -->
        <div style="display:flex; flex-direction:column; gap:5px; padding-bottom:7px; border-bottom:1px solid #1e293b;">
          <div style="font-size:11.5px; font-weight:700; color:#7dd3fc;">🏛️ 离线 72 套风格画廊（0 API 直接套用）</div>
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-sm" style="flex:1; border-color:rgba(56,189,248,0.45); color:#bae6fd;" data-act="open-gallery" data-role="gallery-btn">🏛️ 打开 72 套大屏画廊</button>
            <button type="button" class="rd-btn rd-btn-sm" style="border-color:rgba(52,211,153,0.45); color:#a7f3d0;" data-act="open-gallery-chars">🎭 大屏挑内置角色</button>
          </div>
        </div>

        <!-- Offline 2: 136 Built-in Characters (Fixed! + External JSON/CSV Import) -->
        <div style="display:flex; flex-direction:column; gap:5px; padding-bottom:7px; border-bottom:1px solid #1e293b;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
            <span style="font-size:11.5px; font-weight:700; color:#f9a8d4;" data-role="offline-char-title">🎭 离线 136 位内置角色（免 LoRA）</span>
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" data-act="extlib-import-btn" style="font-size:10.5px;">📥 导入词库</button>
              <input type="file" accept=".json,.csv" data-role="extlib-file-input" class="rd-hidden" />
            </div>
          </div>
          <div class="rd-chip-bar" data-role="builtin-fidelity-bar"></div>
          <input class="rd-input" data-in="builtin_char_filter" style="font-size:11px;" placeholder="筛选 136 位内置角色（如：芙宁娜 / 胡桃 / 知更鸟 / 初音）" />
          <div class="rd-chip-bar" data-role="builtin-franchise-bar"></div>
          <div class="rd-char-grid" data-role="builtin-char-grid"></div>
        </div>

        <!-- Offline 3: Offline Outfit Gacha & 45 Static Presets -->
        <div style="display:flex; flex-direction:column; gap:5px;">
          <div style="font-size:11.5px; font-weight:700; color:#f472b6;">👗 离线换装预设 & 离线组合抽卡（免 API）</div>
          <div class="rd-chip-bar" data-role="vibe-theme-bar" style="margin:0;"></div>
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-sm" style="flex:1; border-color:rgba(244,114,182,0.5); color:#fbcfe8;" data-act="offline-outfit-draw">🎲 离线随机抽一套穿搭</button>
          </div>
          <div data-role="offline-outfit-result" class="rd-hidden" style="background:#171122; border:1px solid rgba(244,114,182,0.4); border-radius:6px; padding:6px; font-size:10.5px; display:flex; flex-direction:column; gap:4px;"></div>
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
    btn.textContent = drawer.classList.contains("rd-hidden") ? "⚙️ 设置 ▾" : "⚙️ 收起 ▴";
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
        badge.textContent = `📐 自动跟随当前工作流：${state.workflowW}×${state.workflowH}（${ori} ${state.workflowArId}）`;
        badge.title = `读取自画布节点「${state.workflowNodeName}」`;
      }
    } else if (badge) {
      badge.style.color = "#94a3b8";
      badge.textContent = `📐 暂未检测到画布分辨率节点（默认按 ${state.workflowW}×${state.workflowH} 构图）`;
    }
  }

  // ===== Guided 4-Step Wizard Navigation & 1-Line Summaries =====
  function updateStepSummaries() {
    const confirmedStyles = state.canvasLoras.filter((l) => l.role !== "character" && l.role !== "expression" && l.useAsStyle);
    const s1 = $('[data-role="step1-summary"]');
    const b1 = $('[data-role="step1-badge"]');
    if (s1) {
      if (state.selectedGalleryCard) {
        s1.innerHTML = `<b>① 画风底子</b>：画廊「${escapeHtml(state.selectedGalleryCard.title)}」`;
      } else if (confirmedStyles.length) {
        const names = confirmedStyles.slice(0, 2).map((x) => x.display_name || x.filename).join(" + ");
        s1.innerHTML = `<b>① 画风底子</b>：已选 ${confirmedStyles.length} 款（${escapeHtml(names)}${confirmedStyles.length > 2 ? " 等" : ""}）`;
      } else {
        s1.innerHTML = `<b>① 画风底子</b>：${state.stepDone[1] ? "纯文字发散（未挂画风 LoRA）" : "等待确认画布风格 LoRA"}`;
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
        s2.innerHTML = `<b>② 角色</b>：画布 LoRA「${escapeHtml(state.selectedCharLora.display_name || state.selectedCharLora.filename)}」`;
      } else if (state.charSourceType === "local_lora" && state.selectedCharLora) {
        s2.innerHTML = `<b>② 角色</b>：本机 LoRA「${escapeHtml(state.selectedCharLora.display_name || state.selectedCharLora.filename)}」`;
      } else if (state.charSourceType === "ai_name" && state.selectedCharNameInfo) {
        s2.innerHTML = `<b>② 角色</b>：AI 外貌「${escapeHtml(state.selectedCharNameInfo.name_zh || state.selectedCharNameInfo.name_en)}」`;
      } else {
        s2.innerHTML = `<b>② 角色</b>：${state.stepDone[2] ? "不指定（自由原创人物）" : "等待选择角色"}`;
      }
    }
    if (b2) {
      b2.className = state.stepDone[2] ? "rd-pill rd-pill-ok" : "rd-pill rd-pill-slot";
      b2.textContent = state.activeStep === 2 ? "进行中" : state.stepDone[2] ? "✓ 修改" : "待选";
    }

    const dirLabels = {
      custom: "自定义方向",
      same_vibe_diverge: "同类型视觉发散",
      daily_candid: "日常抓拍",
      date_warm: "温柔约会",
      theme_shoot: `主题·${state.themeTag}`,
      polish_only: "保留原味提神态",
    };
    const s3 = $('[data-role="step3-summary"]');
    const b3 = $('[data-role="step3-badge"]');
    if (s3) {
      const wTxt = state.breakOutfit ? "打破原皮" : "保留原皮";
      const lTxt = state.useCharacterLore ? "" : " · 自由发散";
      const eTxt = state.enhanceMicroExpr ? " · 微表情加强" : "";
      s3.innerHTML = `<b>③ 发散路线</b>：${wTxt} · ${escapeHtml(dirLabels[state.direction] || "日常抓拍")}${lTxt}${eTxt}`;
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

  // ===== v1.3.0 Canvas Positive Prompt Read & 0-Token Pairing Verification =====
  function syncCanvasPromptRef(forceRefreshFromCanvas = false) {
    const r = readPromptFromCanvas();
    const incoming = r?.ok ? String(r.text || "").trim() : "";
    const nodeName = r?.ok ? String(r.nodeName || "正面提示词") : "";
    if (forceRefreshFromCanvas || !state.canvasPromptText || (incoming && incoming !== state.canvasPromptText && state.canvasPromptConfirmed === "unconfirmed")) {
      const changed = incoming !== state.canvasPromptText;
      state.canvasPromptText = incoming;
      state.canvasPromptNodeName = nodeName;
      if (changed && forceRefreshFromCanvas) {
        state.canvasPromptConfirmed = "unconfirmed";
      }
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
      if (low.includes(k)) {
        seen.add(k);
        hits.push(clean);
      }
    };
    state.canvasLoras
      .filter((l) => l.role !== "character" && l.role !== "expression" && l.useAsStyle)
      .forEach((l) => (l.triggers || []).forEach(pushHit));
    if (state.selectedCharLora) {
      (state.selectedCharLora.triggers || []).forEach(pushHit);
    }
    if (state.selectedCharNameInfo) {
      pushHit(state.selectedCharNameInfo.name_en);
      pushHit(state.selectedCharNameInfo.name_zh);
    }
    return {
      empty: false,
      hits: hits.slice(0, 4),
      status: hits.length > 0 ? "likely_match" : "uncertain",
    };
  }

  function renderCanvasPromptCheckCard() {
    const card = $('[data-role="canvas-prompt-check-card"]');
    if (!card) return;
    const chk = analyzeCanvasPromptMatch();
    const txt = (state.canvasPromptText || "").trim();
    const isMatch = state.canvasPromptConfirmed === "match" && Boolean(txt);
    const isIgnore = state.canvasPromptConfirmed === "ignore";

    let hintHtml = "";
    if (chk.empty) {
      hintHtml = `<span style="color:#94a3b8;">⚪ 当前画布正面提示词为空（如需同类型发散，可点右侧「展开/手填」直接贴一段参考词）</span>`;
    } else if (chk.status === "likely_match") {
      hintHtml = `<span style="color:#6ee7b7;">🟢 命中当前 LoRA/角色词（<code>${escapeHtml(chk.hits.join(", "))}</code>），高度疑似是一套！请确认：</span>`;
    } else {
      hintHtml = `<span style="color:#fde68a;">🟡 未检测到当前 LoRA/角色触发词（可能是上一轮旧词），请核对是否与当前加载器配套：</span>`;
    }

    const previewBody = state.canvasPromptExpanded
      ? `<textarea class="rd-textarea" data-in="canvas_prompt_ref_edit" style="min-height:76px; font-size:10.5px; line-height:1.45;" placeholder="这里显示当前画布正面提示词，也可直接粘贴任意参考提示词用于「🌀 同类型视觉发散」...">${escapeHtml(txt)}</textarea>`
      : txt
        ? `<div style="background:#080d18; border:1px solid #1e293b; border-radius:5px; padding:5px 7px; font-size:10.5px; color:#cbd5e1; line-height:1.4; max-height:46px; overflow:hidden; word-break:break-word;">${escapeHtml(txt.slice(0, 220))}${txt.length > 220 ? "..." : ""}</div>`
        : "";

    card.style.borderColor = isMatch ? "rgba(56,189,248,0.65)" : isIgnore ? "#2b3549" : "#24334f";
    card.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <span style="font-size:11px; font-weight:700; color:#e0f2fe;">① 核对当前画布提示词${state.canvasPromptNodeName ? ` <span style="font-weight:400; color:#64748b;">(${escapeHtml(state.canvasPromptNodeName)})</span>` : ""}</span>
        <div class="rd-btn-row" style="gap:4px;">
          <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px; font-size:10px;" data-act="toggle-canvas-prompt-expand">${state.canvasPromptExpanded ? "收起 ▴" : "展开/手填"}</button>
          <button type="button" class="rd-btn rd-btn-sm" style="padding:1px 6px; font-size:10px;" data-act="refresh-canvas-prompt" title="重新从 ComfyUI 画布读取正面提示词">🔄 重读</button>
        </div>
      </div>
      <div style="font-size:10.5px; line-height:1.4;">${hintHtml}</div>
      ${previewBody}
      <div class="rd-tier-group" style="display:flex;">
        <button type="button" class="rd-tier-btn ${isMatch ? "active" : ""}" style="flex:1; text-align:center; font-size:10.5px;" data-act="confirm-canvas-prompt" data-cpv="match" ${!txt ? "disabled" : ""}>✅ 是配套的（可同类型发散）</button>
        <button type="button" class="rd-tier-btn ${isIgnore ? "active" : ""}" style="flex:1; text-align:center; font-size:10.5px;" data-act="confirm-canvas-prompt" data-cpv="ignore">❌ 不是 / 旧词（彻底忽略）</button>
      </div>
    `;

    card.querySelector('[data-in="canvas_prompt_ref_edit"]')?.addEventListener("input", (ev) => {
      state.canvasPromptText = String(ev.target.value || "").trim();
      if (!state.canvasPromptText && state.canvasPromptConfirmed === "match") {
        state.canvasPromptConfirmed = "unconfirmed";
      }
      const matchBtn = card.querySelector('[data-cpv="match"]');
      if (matchBtn) matchBtn.disabled = !state.canvasPromptText;
      syncDirectionUI();
    });
  }

  // ===== Step 1: Read & Confirm Canvas LoRAs as Style Base =====
  async function scanCanvasLoras(autoAdvanceChar = true) {
    const raw = readActiveLorasFromCanvas() || [];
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
        role,
        useAsStyle: prev ? prev.useAsStyle : role !== "character" && role !== "expression",
      };
    });

    // Auto-detect character LoRA from canvas loader for Step 2!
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

    // Auto-enable micro-expression toggle if user already has better-expression active on canvas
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
      list.innerHTML = `<div style="background:#0b1120; border:1px dashed #2d3d5c; border-radius:6px; padding:8px; font-size:11px; color:#94a3b8; line-height:1.45;">
        未在当前画布检测到已启用（未禁用/未旁路）的 LoRA 加载器。<br/>
        💡 已全面支持 <b>LoraManager / Power Lora Loader / 原生 LoraLoader / Krea2 图鉴权重器 / CR LoRA Stack</b>；挂好 LoRA 后点上方「🔄 重新读取」，或直接继续纯文字发散。
      </div>`;
      return;
    }
    const roleTag = (r) =>
      r === "character"
        ? `<span class="rd-pill rd-pill-warn" style="font-size:9.5px; padding:1px 5px;">👤 识别为角色</span>`
        : r === "expression"
          ? `<span class="rd-pill rd-pill-slot" style="font-size:9.5px; padding:1px 5px;">😊 表情工具</span>`
          : `<span class="rd-pill rd-pill-ok" style="font-size:9.5px; padding:1px 5px;">🎨 画风基底</span>`;

    list.innerHTML = state.canvasLoras
      .map((l, idx) => {
        const isChar = l.role === "character";
        const isExpr = l.role === "expression";
        return `
          <div class="rd-local-row" style="${isChar ? "border-color:rgba(244,114,182,0.45);" : ""}">
            <label class="rd-check-row" style="flex:1; min-width:0; font-size:11px;">
              <input type="checkbox" data-cstyle="${idx}" ${l.useAsStyle ? "checked" : ""} ${isChar || isExpr ? "disabled" : ""} />
              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(l.rel_path)}">${escapeHtml(l.display_name)}</span>
            </label>
            <span style="font-family:Consolas,monospace; font-size:10.5px; color:#93c5fd;">${Number(l.strength_model).toFixed(2)}</span>
            ${roleTag(l.role)}
            ${!isExpr ? `<button type="button" class="rd-btn rd-btn-sm" style="padding:1px 5px; font-size:10px;" data-act="toggle-lora-role" data-lidx="${idx}" title="切换此 LoRA 是画风还是角色">${isChar ? "改画风" : "改角色"}</button>` : ""}
          </div>`;
      })
      .join("");

    list.querySelectorAll("[data-cstyle]").forEach((chk) => {
      chk.addEventListener("change", (ev) => {
        const idx = Number(chk.getAttribute("data-cstyle"));
        if (state.canvasLoras[idx]) {
          state.canvasLoras[idx].useAsStyle = ev.target.checked;
          updateStepSummaries();
        }
      });
    });
  }

  // ===== Step 2: Character Selection (Canvas First -> Local LoRA Library / Search Name) =====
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
      box.innerHTML = `<div style="color:#94a3b8; font-size:11px; padding:6px;">本机未匹配到角色 LoRA（可勾选上方「显示全部本地 LoRA」或切右侧「🔍 输入角色名去搜」）。</div>`;
      return;
    }
    const selPath = state.selectedCharLora?.rel_path || "";
    box.innerHTML = state.localCharLoras
      .slice(0, 50)
      .map(
        (it, idx) => `
        <div class="rd-local-row ${selPath === it.rel_path ? "selected" : ""}">
          <div style="min-width:0; flex:1;">
            <div style="color:#f1f5f9; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(it.rel_path)}">${escapeHtml(it.display_name)}</div>
            <div style="color:#64748b; font-size:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(it.folder)}${it.triggers?.length ? ` · 触发词: ${escapeHtml(it.triggers.slice(0, 2).join(", "))}` : ""}</div>
          </div>
          <button type="button" class="rd-btn rd-btn-sm ${selPath === it.rel_path ? "rd-btn-accent" : ""}" data-act="pick-local-char-lora" data-lcidx="${idx}" style="white-space:nowrap;">${selPath === it.rel_path ? "✓ 已选" : "选用"}</button>
        </div>`
      )
      .join("");
  }

  // ===== v1.2.0 Auto Character Visual Grounding & Optional Profile Editor =====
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
      const srcTag = info.profile_source === "builtin" ? "内置精编" : info.profile_source === "user_edited" ? "已手校存档" : "已自动存档";
      statusLine = `<span style="color:#6ee7b7;">🪪 外貌/身高已锁定（${srcTag}）：</span><span style="color:#cbd5e1;">${escapeHtml(brief)}</span>`;
    } else if (info?.can_auto_vision) {
      statusLine = `<span style="color:#7dd3fc;">👁️ 首次生成将自动看此 LoRA 预览图锁死发色/发型/身高并存档（无需手动建卡）</span>`;
    } else if (info && info.ok && hasLoraChar && !info.can_auto_vision) {
      statusLine = `<span style="color:#fde68a;">⚠️ 未找到此 LoRA 的本地/C站预览图：防盲猜请点右侧「✏️ 贴图/纠偏」贴一张角色图或简写外貌</span>`;
    } else if (!hasLoraChar && state.selectedCharNameInfo) {
      statusLine = `<span style="color:#7dd3fc;">🧠 将按角色名与人设自动校验发色、发型与真实身高（可点右侧纠偏/贴图）</span>`;
    }

    const editorHtml = state.charProfileEditorOpen
      ? `<div style="margin-top:5px; padding-top:6px; border-top:1px dashed #2e3f5e; display:flex; flex-direction:column; gap:5px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap;">
            <div style="display:flex; align-items:center; gap:6px;">
              ${state.charRefImageB64 ? `<img src="${escapeHtml(state.charRefImageB64)}" style="width:36px; height:36px; object-fit:cover; border-radius:5px; border:1px solid #38bdf8;" />` : ""}
              <button type="button" class="rd-btn rd-btn-sm" data-act="pick-char-ref-img" style="font-size:10.5px;">📷 贴/传角色图（支持 Ctrl+V）</button>
              <input type="file" accept="image/*" data-role="char-ref-input" class="rd-hidden" />
              ${state.charRefImageB64 ? `<button type="button" class="rd-btn rd-btn-sm" data-act="clear-char-ref-img" style="padding:1px 6px; font-size:10px;">✕ 清除图</button>` : ""}
            </div>
          </div>
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="age_body_lock" value="${escapeHtml(prof?.age_body_lock || "")}" placeholder="年龄与身高体型（如：petite 140cm young teen girl / 140cm幼态娇小少女）" />
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="visual_invariants" value="${escapeHtml(prof?.visual_invariants || "")}" placeholder="死锁外貌特征（如：silver-grey hair, low twin tails, bangs covering one eye, golden eyes, small horns）" />
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="lore_personality" value="${escapeHtml(prof?.lore_personality || "")}" placeholder="性格与故事设定（选填，用于防 OOC，如：绝区零小挽昼，元气略带傲娇）" />
          <input class="rd-input" style="font-size:10.5px; padding:4px 6px;" data-cprof="ooc_taboos" value="${escapeHtml(prof?.ooc_taboos || "")}" placeholder="违和雷区（选填，如：幼态禁穿成人吊带裙、禁看报纸）" />
          <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="save-char-profile" style="font-size:10.5px;">💾 保存为永久外貌档案（以后自动生效）</button>
        </div>`
      : "";

    return `
      <div style="background:#0c1322; border:1px solid #24334f; border-radius:6px; padding:5px 7px; font-size:10.5px; line-height:1.45;">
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
    if (autoLowWrap) {
      autoLowWrap.classList.toggle("rd-hidden", !(hasLoraChar && state.breakOutfit));
    }

    if (hasLoraChar) {
      const lc = state.selectedCharLora;
      const fromTag = state.charSourceType === "canvas_lora" ? "🟢 已从画布权重加载器自动识别" : "📂 已选本机角色 LoRA（写入画布时自动挂载）";
      const extraCanvasChars = state.canvasLoras.filter((x) => x.role === "character");
      const multiWarn = extraCanvasChars.length > 1
        ? `<div style="color:#fca5a5; font-size:10.5px;">🔴 注意：画布上同时开了 ${extraCanvasChars.length} 个角色 LoRA，易串脸！写入时建议只留 1 个。</div>`
        : "";
      selBox.innerHTML = `
        <div style="background:#171022; border:1px solid rgba(244,114,182,0.55); border-radius:8px; padding:7px 8px; display:flex; flex-direction:column; gap:5px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <span style="font-size:10.5px; color:#6ee7b7; font-weight:600;">${fromTag}</span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="change-step2-char" style="padding:1px 6px; font-size:10.5px;">换一个角色</button>
          </div>
          <div style="font-weight:700; color:#fbcfe8; font-size:12px;">👤 ${escapeHtml(lc.display_name || lc.filename)}</div>
          <div style="font-size:10px; color:#94a3b8;"><code>${escapeHtml(lc.filename)}</code>${lc.triggers?.length ? ` · 触发词：${escapeHtml(lc.triggers.slice(0, 3).join(", "))}` : ""}</div>
          <div class="rd-slider-row">
            <span style="font-size:11px; color:#94a3b8;">角色权重</span>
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
        <div style="background:#0e1a28; border:1px solid rgba(56,189,248,0.55); border-radius:8px; padding:7px 8px; display:flex; flex-direction:column; gap:5px;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <span style="font-size:10.5px; color:#7dd3fc; font-weight:600;">✨ 不装 LoRA · 由在线模型直接锁定角色外貌</span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="change-step2-char" style="padding:1px 6px; font-size:10.5px;">换一个角色</button>
          </div>
          <div style="font-weight:700; color:#e0f2fe; font-size:12px;">👤 ${escapeHtml(ci.name_zh || ci.name_en)}${ci.name_en && ci.name_en !== ci.name_zh ? ` / ${escapeHtml(ci.name_en)}` : ""}</div>
          ${ci.hair_eye_lock ? `<div style="font-size:10.5px; color:#94a3b8;">${escapeHtml(ci.hair_eye_lock)}</div>` : ""}
          ${buildCharGroundingHtml(false)}
        </div>`;
      wireCharGroundingInputs(selBox);
      selBox.classList.remove("rd-hidden");
      pickWrap?.classList.add("rd-hidden");
    } else {
      selBox.classList.add("rd-hidden");
      selBox.innerHTML = "";
      pickWrap?.classList.remove("rd-hidden");
      if (hint) hint.textContent = "画布里暂未检测到角色 LoRA，请任选一种方式指定角色：";
    }
    updateStepSummaries();
  }

  // ===== Step 3: Direction & Optional Micro-Expression LoRA =====
  function renderThemeChips() {
    const wrap = $('[data-role="theme-chips-wrap"]');
    if (!wrap) return;
    wrap.innerHTML = THEME_CHIPS.map(
      (t) => `<button type="button" class="rd-chip ${state.themeTag === t ? "active" : ""}" data-act="pick-theme-tag" data-ttag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
    ).join("");
    wrap.classList.toggle("rd-hidden", state.direction !== "theme_shoot");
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
        <div style="color:#6ee7b7;">✅ 本机已安装：<code>${escapeHtml(st.filename)}</code>${state.enhanceMicroExpr ? "（写入画布时自动开启）" : ""}</div>
        <div class="rd-slider-row ${state.enhanceMicroExpr ? "" : "rd-hidden"}" style="margin-top:4px;">
          <span style="font-size:10.5px; color:#94a3b8;">表情权重</span>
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
        <div style="color:#fde68a;">⚠️ 本机暂未安装微表情加强 LoRA（<b>${escapeHtml(civ.name || "Better Expression")}</b>）</div>
        <div class="rd-btn-row" style="gap:5px; margin-top:4px;">
          <a class="rd-btn rd-btn-sm rd-link" href="${escapeHtml(civUrl)}" target="_blank" rel="noopener noreferrer" style="border-color:rgba(251,191,36,0.5); color:#fde68a;">🌐 去 C 站查看/下载 ↗</a>
          <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="install-expr-lora" data-role="install-expr-btn" style="padding:2px 8px;">⬇️ 一键安装入库</button>
        </div>
        <div style="color:#94a3b8; font-size:10px; margin-top:2px;">即使暂不安装，勾选后 AI 也会重点加强提示词里的微表情描写。</div>`;
    }
  }

  // ===== Zero-Token LoRA Conflict & Face-Shield Auditor (v1.3.0) =====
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
        title: `画布上同时开了 ${canvasChars.length} 个角色 LoRA（易串脸）`,
        detail: "一键写入画布时会自动清理多余旧角色，只保留当前选定的主角色。",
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
          detail: `《${dk.display_name}》易把浅色/银白发染偏青暗，建议降至 ${cap.toFixed(2)}（生成提示词时已自动过滤其暗调触发词）。`,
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
    // Patch 4: Style-Overpowering-Character Face Shield!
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
          detail: `当前 ${styleItems.length} 款画风总和达角色的 ${(styleSum / Math.max(0.1, charW)).toFixed(1)} 倍，极易把角色洗成路人脸或偏色！建议一键按 ${Math.round(ratio * 100)}% 等比收敛至 ${faceCap.toFixed(2)} 护脸。`,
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
        <b>🩺 LoRA 冲突提醒（${audit.warnings.length} 项 · 0 Token）</b>
        <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" style="padding:2px 8px; font-size:10.5px;" data-act="apply-audit-fixes">⚡ 一键调到安全权重</button>
      </div>
      ${audit.warnings.map((w) => `<div class="rd-audit-item">${w.severity === "err" ? "🔴" : "⚠️"} <b>${escapeHtml(w.title)}</b>：${escapeHtml(w.detail)}</div>`).join("")}
    `;
    bar.classList.remove("rd-hidden");
  }

  // ===== Step 4: Generate & Re-roll =====
  async function runDirectorGenerate(isReroll = false) {
    if (!state.statusData?.provider_status?.ready) {
      showToast("main-msg", "💡 在线发散需要视觉 API（若已装 RefStyle 会自动共享密钥）；无 API 可展开底部「📦 离线保底工具箱」。已为你展开设置。", "info");
      await openSettings(true);
      return;
    }
    const bm = getSelectedBaseModelInfo();
    const customDir = ($('[data-in="custom_direction"]')?.value || "").trim();
    const extraIdea = ($('[data-in="extra_idea"]')?.value || "").trim();
    if (state.direction === "custom" && !customDir) {
      setActiveStep(3);
      $('[data-in="custom_direction"]')?.focus();
      showToast("main-msg", "你选了「✍️ 自定义发散方向」，请先写下想画的主题或脑洞再生成！", "err");
      return;
    }
    const useCanvasRef = state.canvasPromptConfirmed === "match" && Boolean((state.canvasPromptText || "").trim());
    if (state.direction === "same_vibe_diverge" && !useCanvasRef) {
      setActiveStep(3);
      showToast("main-msg", "你选了「🌀 同类型视觉发散」，请先在第 3 步核对并点「✅ 是配套的」确认当前画布提示词（或展开粘贴一段参考词）！", "err");
      return;
    }

    syncActiveWorkflowAspect();
    const activeLoras = collectActiveLorasForDirector();
    const unsavedAge = ($('[data-cprof="age_body_lock"]')?.value || "").trim();
    const unsavedInv = ($('[data-cprof="visual_invariants"]')?.value || "").trim();
    const unsavedLore = ($('[data-cprof="lore_personality"]')?.value || "").trim();
    const unsavedTaboo = ($('[data-cprof="ooc_taboos"]')?.value || "").trim();
    const charInfo = state.charSourceType === "ai_name" && state.selectedCharNameInfo
      ? {
          ...state.selectedCharNameInfo,
          ...(unsavedAge ? { age_body_lock: unsavedAge } : {}),
          ...(unsavedInv ? { visual_invariants: unsavedInv } : {}),
          ...(unsavedTaboo ? { ooc_taboos: unsavedTaboo } : {}),
          lore_hint: [unsavedLore, extraIdea].filter(Boolean).join("; "),
        }
      : state.selectedCharLora
        ? {
            rel_path: state.selectedCharLora.rel_path || "",
            name_zh: state.selectedCharLora.display_name || state.selectedCharLora.filename,
            name_en: "",
            trigger_words: (state.selectedCharLora.triggers || []).join(", "),
            ...(unsavedAge ? { age_body_lock: unsavedAge } : {}),
            ...(unsavedInv ? { visual_invariants: unsavedInv } : {}),
            ...(unsavedTaboo ? { ooc_taboos: unsavedTaboo } : {}),
            lore_hint: [unsavedLore, extraIdea].filter(Boolean).join("; "),
          }
        : extraIdea
          ? { lore_hint: extraIdea }
          : {};

    const runBtn = $('[data-role="director-run-btn"]');
    const rrBtn = $('[data-role="director-reroll-btn"]');
    if (runBtn) runBtn.disabled = true;
    if (rrBtn) rrBtn.disabled = true;
    showToast(
      "main-msg",
      isReroll
        ? "🎲 正在避开旧方案，构思一个全新脑洞..."
        : "✨ 视觉导演正在核对外貌/身高档案并结合画风构思发散画面...",
      "info"
    );

    try {
      const res = await apiPost("/refdirector/director_prompt", {
        gallery_card: state.selectedGalleryCard || null,
        char_ref_image_b64: state.charRefImageB64 || "",
        canvas_prompt_ref: useCanvasRef ? state.canvasPromptText.trim() : "",
        use_canvas_prompt_ref: useCanvasRef,
        break_outfit: state.breakOutfit,
        use_character_lore: state.useCharacterLore,
        direction: state.direction,
        custom_direction: customDir,
        theme_tag: state.direction === "theme_shoot" ? state.themeTag : "",
        enhance_micro_expression: state.enhanceMicroExpr,
        avoid_scenarios: isReroll ? state.avoidScenarios.slice(-8) : [],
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
        pwEditor.value = res.final_prompt;
        state.lastDirectorNegPatch = Array.isArray(res.negative_prompt_patch) ? res.negative_prompt_patch : [];
        if (res.story_summary_zh) state.avoidScenarios.push(res.story_summary_zh);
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
        const tokStr = recordTokens(res.token_usage);
        const brief = $('[data-role="dir-story-brief"]');
        if (brief) {
          const propsStr = (res.foreground_props_zh || []).join(" · ");
          const transStr = (res.transcreated_motifs_zh || []).join(" ｜ ");
          const scrubbedStr = (res.scrubbed_dark_triggers || []).join(", ");
          const sameVibeBadge = res.used_canvas_prompt_ref
            ? `<span class="rd-pill rd-pill-link" style="font-size:9.5px; padding:1px 5px;">🌀 同源视觉语法</span>`
            : "";
          const visionBadge = res.char_vision_source && res.char_vision_source !== "none"
            ? `<span class="rd-pill rd-pill-link" style="font-size:9.5px; padding:1px 5px;">👁️ 已看图锁外貌</span>`
            : "";
          const loreBadge = res.use_character_lore
            ? `<span class="rd-pill rd-pill-ok" style="font-size:9.5px; padding:1px 5px;">🧠 已防OOC</span>`
            : "";
          brief.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:4px;">
              <b style="color:#f0abfc;">🎬 本次发散方案（${escapeHtml(res.direction_label || "")} · ${res.break_outfit ? "新穿搭" : "保留原皮"}）</b>
              <div style="display:flex; gap:4px; flex-wrap:wrap;">
                ${sameVibeBadge}${visionBadge}${loreBadge}
                <span class="rd-pill rd-pill-ok" style="font-size:9.5px; padding:1px 5px;">${res.is_zero_neg_model ? "纯净正词" : "正负双路"}</span>
              </div>
            </div>
            ${res.character_profile?.summary_zh ? `<div style="color:#bae6fd;">🪪 <b>已锁外貌与身高：</b>${escapeHtml(res.character_profile.summary_zh)}</div>` : ""}
            ${transStr ? `<div style="color:#c4b5fd;">🎨 <b>同类母题转译：</b>${escapeHtml(transStr)}</div>` : ""}
            ${scrubbedStr ? `<div style="color:#a7f3d0;">🛡️ <b>已防偏色清洗暗调触发词：</b><code>${escapeHtml(scrubbedStr)}</code></div>` : ""}
            ${res.story_summary_zh ? `<div>📖 <b>画面构图故事：</b>${escapeHtml(res.story_summary_zh)}</div>` : ""}
            ${res.micro_expression_zh ? `<div>✨ <b>神态与小动作：</b>${escapeHtml(res.micro_expression_zh)}</div>` : ""}
            ${propsStr ? `<div>🎞️ <b>视觉点缀 / 前景元素：</b>${escapeHtml(propsStr)}</div>` : ""}
            ${(res.lora_slider_tips || []).length ? `<div style="color:#fde68a;">💡 <b>权重建议：</b>${escapeHtml(res.lora_slider_tips.join("；"))}</div>` : ""}
          `;
          brief.classList.remove("rd-hidden");
        }
        renderLoraAuditBar();
        updateStepSummaries();
        showToast("main-msg", `✅ 发散提示词已生成（${res.elapsed_sec}s${tokStr}）！直接点「🚀 一键写入画布」即可出图。`, "ok");
      } else {
        showToast("main-msg", res?.error || "生成失败，请检查设置中的 API。", "err");
      }
    } catch (e) {
      showToast("main-msg", `生成异常：${e}`, "err");
    } finally {
      if (runBtn) runBtn.disabled = false;
      if (rrBtn) rrBtn.disabled = false;
    }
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
      drawer.innerHTML = `<div style="color:#64748b; text-align:center; padding:8px; font-size:11px;">暂无历史记录——点「一键写入画布」会自动保存（最多 15 步）。</div>`;
      return;
    }
    drawer.innerHTML =
      `<div style="display:flex; justify-content:space-between; font-size:11px; color:#93c5fd; font-weight:600; padding-bottom:3px; border-bottom:1px solid #1e293b;">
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

  // ===== Offline Toolbox (Collapsed by Default): 72 Gallery + 136 Built-in Chars + Offline Outfits =====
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

  // ===== Settings & Status =====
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
          ? `🔗 已共享 RefStyle · ${ps.model || ps.active_provider}`
          : `● ${ps.model || ps.active_provider}`;
      } else {
        pPill.className = "rd-pill rd-pill-warn";
        pPill.textContent = "🔑 未接 API · 点此配置";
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
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.textContent = "⏳ 更新中...";
    }
    showToast("main-msg", "⬇️ 正在从 GitHub 官方 Release 拉取新版并安全覆盖（仓外密钥与收藏完好保留）...", "info");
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
        if (applyBtn) {
          applyBtn.disabled = false;
          applyBtn.textContent = "⬇️ 重试更新";
        }
        showToast("main-msg", res?.error || "自动更新失败，可点右侧「日志 ↗」手动下载覆盖。", "err");
      }
    } catch (e) {
      if (applyBtn) {
        applyBtn.disabled = false;
        applyBtn.textContent = "⬇️ 重试更新";
      }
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
        : isLocal
          ? "（本机免 Key）"
          : "（未配置）";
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

  function syncDirectionUI() {
    const canSameVibe = state.canvasPromptConfirmed === "match" && Boolean((state.canvasPromptText || "").trim());
    const svBtn = $('[data-role="same-vibe-dir-btn"]');
    const svSub = $('[data-role="same-vibe-dir-sub"]');
    if (svBtn) {
      svBtn.style.opacity = canSameVibe ? "1" : "0.52";
    }
    if (svSub) {
      svSub.textContent = canSameVibe
        ? "沿用上方已确认的画布提示词视觉构成美学，按当前角色世界观转译符号并重构新构图（非 1:1 复刻）"
        : "需先在上方第 ① 项点「✅ 是配套的」确认画布提示词后启用";
    }
    root.querySelectorAll('[data-act="set-direction"]').forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-dir") === state.direction);
    });
    $('[data-in="custom_direction"]')?.classList.toggle("rd-hidden", state.direction !== "custom");
    renderThemeChips();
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
  $('[data-in="auto_lower_char_weight"]')?.addEventListener("change", (ev) => {
    state.autoLowerCharWeight = ev.target.checked;
    renderLoraAuditBar();
  });
  $('[data-in="dir_mood"]')?.addEventListener("change", (ev) => {
    state.mood = ev.target.value || "auto";
    renderLoraAuditBar();
  });
  $('[data-in="use_character_lore"]')?.addEventListener("change", (ev) => {
    state.useCharacterLore = ev.target.checked;
    updateStepSummaries();
  });
  root.addEventListener("paste", (ev) => {
    if (state.activeStep !== 2 || !state.charProfileEditorOpen) return;
    const items = ev.clipboardData?.items;
    if (!items) return;
    for (const it of items) {
      if (it.type && it.type.startsWith("image/")) {
        const f = it.getAsFile();
        if (f) {
          ev.preventDefault();
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string") {
              state.charRefImageB64 = reader.result;
              renderStep2CharUI();
              showToast("main-msg", "🖼️ 已粘贴角色参考图！下次生成将直接按此图锁死外貌与身高。", "ok");
            }
          };
          reader.readAsDataURL(f);
        }
        break;
      }
    }
  });
  $('[data-in="enhance_micro_expr"]')?.addEventListener("change", (ev) => {
    state.enhanceMicroExpr = ev.target.checked;
    if (!state.exprLoraStatus) loadExpressionLoraStatus();
    else renderExpressionLoraBox();
    updateStepSummaries();
    renderLoraAuditBar();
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
          state.charProfileInfo = {
            ok: true,
            has_cached_profile: true,
            profile_source: "user_edited",
            profile: res.profile,
            can_auto_vision: true,
          };
          state.charProfileEditorOpen = false;
          renderStep2CharUI();
          showToast("main-msg", "💾 角色外貌与身高档案已永久保存，以后生成直接生效！", "ok");
        } else {
          showToast("main-msg", res?.error || "保存失败", "err");
        }
      } finally {
        btn.disabled = false;
      }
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
            ${dlCards || `<div style="font-size:10.5px; color:#94a3b8;">暂未直接拉到同底模下载项，可去下方网页搜索下载：</div>`}
            <div class="rd-btn-row" style="gap:5px;">
              ${links.civitai ? `<a class="rd-btn rd-btn-sm rd-link" href="${escapeHtml(safeHttpUrl(links.civitai))}" target="_blank" rel="noopener noreferrer">🌐 搜 Civitai ↗</a>` : ""}
              ${links.liblib ? `<a class="rd-btn rd-btn-sm rd-link" href="${escapeHtml(safeHttpUrl(links.liblib))}" target="_blank" rel="noopener noreferrer">🌐 搜 LiblibAI ↗</a>` : ""}
              <button type="button" class="rd-btn rd-btn-sm" style="border-color:rgba(56,189,248,0.55); color:#7dd3fc;" data-act="use-ai-char-name">✨ 不装 LoRA，直接让 AI 画此角色</button>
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
      } catch {
        btn.textContent = "重试";
        btn.disabled = false;
      }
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
    } else if (act === "refresh-canvas-prompt") {
      syncCanvasPromptRef(true);
      showToast("main-msg", state.canvasPromptText ? "🔄 已重新读取画布正面提示词，请核对是否与当前 LoRA 配套。" : "当前画布正面提示词为空。", "info");
    } else if (act === "toggle-canvas-prompt-expand") {
      state.canvasPromptExpanded = !state.canvasPromptExpanded;
      renderCanvasPromptCheckCard();
    } else if (act === "confirm-canvas-prompt") {
      const verdict = btn.getAttribute("data-cpv") === "match" ? "match" : "ignore";
      if (verdict === "match" && !(state.canvasPromptText || "").trim()) {
        showToast("main-msg", "当前提示词为空，请先点「展开/手填」粘贴参考提示词或「🔄 重读」画布。", "err");
        return;
      }
      state.canvasPromptConfirmed = verdict;
      if (verdict === "match") {
        if (state.direction !== "custom") state.direction = "same_vibe_diverge";
        showToast("main-msg", "✅ 已确认画布提示词为配套词，已为你切至「🌀 同类型视觉发散」（保留构成美学，重构构图与角色符号）！", "ok");
      } else {
        if (state.direction === "same_vibe_diverge") state.direction = "daily_candid";
        showToast("main-msg", "已忽略画布旧提示词，生成时绝不会混入旧词内容。", "info");
      }
      renderCanvasPromptCheckCard();
      syncDirectionUI();
      renderLoraAuditBar();
    } else if (act === "set-direction") {
      const nextDir = btn.getAttribute("data-dir") || "daily_candid";
      if (nextDir === "same_vibe_diverge" && !(state.canvasPromptConfirmed === "match" && (state.canvasPromptText || "").trim())) {
        if ((state.canvasPromptText || "").trim()) {
          showToast("main-msg", "请先在上方第 ① 项点「✅ 是配套的」确认画布提示词属于当前这套画风后再使用同类型发散！", "info");
        } else {
          state.canvasPromptExpanded = true;
          renderCanvasPromptCheckCard();
          showToast("main-msg", "当前画布无提示词，已展开文本框——可粘贴一段参考提示词再点「✅ 是配套的」！", "info");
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
      } catch {
        btn.disabled = false;
        btn.textContent = "⬇️ 重试安装";
      }
    } else if (act === "confirm-step-3") {
      if (state.direction === "custom" && !($('[data-in="custom_direction"]')?.value || "").trim()) {
        $('[data-in="custom_direction"]')?.focus();
        showToast("main-msg", "你选了「✍️ 自定义发散方向」，请先在上方文本框写下想画的主题或脑洞再进入下一步！", "err");
        return;
      }
      if (state.direction === "same_vibe_diverge" && !(state.canvasPromptConfirmed === "match" && (state.canvasPromptText || "").trim())) {
        showToast("main-msg", "请先在上方第 ① 项点「✅ 是配套的」确认当前画布提示词后再进入下一步！", "err");
        return;
      }
      state.stepDone[3] = true;
      setActiveStep(4);
    } else if (act === "refresh-workflow-ar") {
      syncActiveWorkflowAspect();
    } else if (act === "run-director-generate") {
      await runDirectorGenerate(false);
    } else if (act === "run-director-reroll") {
      await runDirectorGenerate(true);
    } else if (act === "apply-audit-fixes") {
      const audit = state.lastLoraAudit || computeLocalAudit();
      const ws = audit.warnings || [];
      // Apply proportional style scale-down first, then clamp dark_contrast LoRAs so dark LoRA stays <= cap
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
      showToast("main-msg", "✅ 已一键收敛为护脸安全权重，写入画布时自动生效！", "ok");
    } else if (act === "pw-read-canvas") {
      const r = readPromptFromCanvas();
      if (r.ok) { pwEditor.value = r.text; showToast("main-msg", "📥 已读取画布正面提示词。", "ok"); }
      else showToast("main-msg", r.message, "err");
    } else if (act === "pw-copy") {
      if (pwEditor.value.trim()) {
        try { await navigator.clipboard.writeText(pwEditor.value.trim()); showToast("main-msg", "📋 已复制提示词！", "ok"); } catch {}
      }
    } else if (act === "apply-all") {
      pushHistorySnapshot("视觉导演一键写入");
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
      showToast("main-msg", msgs.length ? msgs.join("\n") : "请先点「✨ 生成发散提示词」后再写入画布。", allOk ? "ok" : "err");
    } else if (act === "undo-canvas-write") {
      const ur = restoreHistorySnapshot(null, { onPromptRestored: (t) => { pwEditor.value = t; } });
      syncUndoHistoryUI();
      showToast("main-msg", ur.message, ur.ok ? "ok" : "err");
    } else if (act === "toggle-history") {
      const drawer = $('[data-role="history-drawer"]');
      if (drawer) {
        drawer.classList.toggle("rd-hidden");
        if (!drawer.classList.contains("rd-hidden")) renderHistoryDrawer();
      }
    } else if (act === "restore-history-snap") {
      const ur = restoreHistorySnapshot(btn.getAttribute("data-snapid") || "", { onPromptRestored: (t) => { pwEditor.value = t; } });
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
        showToast("main-msg", `🎭 已选用离线内置角色「${hit.name_zh}」（已同步到角色槽与提示词框）！`, "ok");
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
      scanCanvasLoras(true);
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
        tooltip: "RefDirector 视觉导演工作台（四步在线发散 · 画布自动联动 · 离线保底箱）",
        type: "custom",
        render: renderRefDirectorPanel,
      });
    }
  },
});
