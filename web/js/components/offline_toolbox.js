/**
 * ComfyUI-RefDirector — Bottom Collapsible Offline Floor Toolbox (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { app } from "../../../../scripts/app.js";
import { apiDelete, apiGet, apiPost, buildApiUrl, escapeHtml } from "../core/api.js";
import {
  applyLorasToCanvas,
  applyResolutionToCanvas,
  findPrimaryPositivePromptWidget,
  findPrimaryResolutionTarget,
  setNodeWidgetVal,
  writePromptToCanvas,
} from "../core/canvas/index.js";
import { openDirectorGalleryModal } from "../modal/modal_shell.js";

export function renderBuiltinPickerGrid(ctx) {
  const { $, state } = ctx;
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
      .map(
        ([k, lbl]) =>
          `<button type="button" class="rd-chip ${state.builtinFidelityFilter === k ? "active" : ""}" data-act="builtin-fidelity" data-fid="${k}">${lbl}</button>`
      )
      .join("");
  }
  if (fBar) {
    fBar.innerHTML = ["全部", ...(cat.franchises || [])]
      .map(
        (fr) =>
          `<button type="button" class="rd-chip ${state.builtinFranchiseFilter === fr ? "active" : ""}" data-act="builtin-franchise" data-franchise="${escapeHtml(fr)}">${escapeHtml(fr)}</button>`
      )
      .join("");
  }
  const q = ($('[data-in="builtin_char_filter"]')?.value || "").trim().toLowerCase();
  const filtered = (cat.items || []).filter((c) => {
    if (state.builtinFidelityFilter !== "all" && c.fidelity !== state.builtinFidelityFilter) return false;
    if (state.builtinFranchiseFilter !== "全部" && (c.group || c.franchise_zh) !== state.builtinFranchiseFilter) return false;
    if (!q) return true;
    return `${c.name_zh} ${c.name_en} ${c.franchise_zh} ${(c.aliases || []).join(" ")}`.toLowerCase().includes(q);
  });
  grid.innerHTML =
    filtered
      .slice(0, 60)
      .map(
        (c) => `<button type="button" class="rd-char-chip" data-act="pick-offline-builtin-char" data-cid="${escapeHtml(c.id)}" title="${escapeHtml(c.hair_eye_lock || "")}">
          <b>${escapeHtml(c.name_zh)}</b><br/><span>${escapeHtml(c.franchise_zh || "")}</span>
        </button>`
      )
      .join("") || `<div style="color:#64748b; font-size:11px; padding:6px;">未找到匹配的内置角色</div>`;
}

export function renderOfflineVibeChips(ctx) {
  const { $, state } = ctx;
  const bar = $('[data-role="vibe-theme-bar"]');
  if (!bar) return;
  const themes = state.outfitCatalog?.vibe_themes || [];
  bar.innerHTML = themes
    .map(
      (t) =>
        `<button type="button" class="rd-vibe-chip ${state.selectedOfflineVibe === t.id ? "on" : ""}" data-act="pick-offline-vibe" data-vid="${escapeHtml(t.id)}">${t.icon} ${escapeHtml(t.label)}</button>`
    )
    .join("");
}

export async function ensureOfflineDataLoaded(ctx) {
  const { $, state } = ctx;
  if (!state.builtinCatalog) {
    try {
      const res = await apiGet("/refdirector/builtin_characters");
      if (res?.ok && Array.isArray(res.items)) {
        state.builtinCatalog = res;
        const t = $('[data-role="offline-char-title"]');
        if (t) t.textContent = `🎭 离线内置角色库（共 ${res.total} 位 · 🟢高度${res.high_count} / 🟡中度${res.medium_count}）`;
        renderBuiltinPickerGrid(ctx);
      }
    } catch {}
  } else {
    renderBuiltinPickerGrid(ctx);
  }
  if (!state.outfitCatalog) {
    try {
      const res = await apiGet("/refdirector/outfits");
      if (res?.ok) {
        state.outfitCatalog = res;
        renderOfflineVibeChips(ctx);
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

export function applyOfflineOutfitToEditor(ctx, promptEn, label) {
  const { state, getEditor, actions, showToast } = ctx;
  const pwEditor = getEditor();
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
  actions.renderPromptBlocksView?.();
  actions.setActiveStep?.(4);
  showToast("main-msg", `👗 已将离线穿搭「${label}」填入第 4 步提示词框！`, "ok");
}

export function pickOfflineBuiltinChar(ctx, cid) {
  const { state, getEditor, actions, showToast } = ctx;
  const pwEditor = getEditor();
  const hit = (state.builtinCatalog?.items || []).find((c) => c.id === cid);
  if (!hit) return;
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
  actions.renderStep2CharUI?.();
  actions.loadCharProfileInfo?.();
  const cur = pwEditor.value.trim();
  const anchor = hit.prompt_with_outfit || hit.identity_anchor || "";
  if (anchor && !cur.toLowerCase().includes(anchor.slice(0, 28).toLowerCase())) {
    pwEditor.value = cur ? `${anchor}, ${cur}` : anchor;
  }
  showToast("main-msg", `🎭 已选用离线内置角色「${hit.name_zh}」！`, "ok");
}

export async function drawOfflineOutfit(ctx) {
  const { $, state, getSelectedBaseModelInfo } = ctx;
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
}

export async function openGallery(ctx, initialTab = "gallery") {
  const { $, state, getEditor, actions, showToast } = ctx;
  const pwEditor = getEditor();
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
      actions.renderPromptBlocksView?.();
      actions.syncUndoHistoryUI?.();
      actions.setActiveStep?.(4);
      showToast("main-msg", `🏛️ 已通过离线画廊写入「${card?.title || ""}」到画布！`, "ok");
    },
    onUndoApplied: ({ prompt }) => {
      if (typeof prompt === "string") pwEditor.value = prompt;
      actions.syncUndoHistoryUI?.();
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
        actions.loadCharProfileInfo?.();
      }
      actions.renderStep2CharUI?.();
      actions.syncBreakOutfitUI?.();
      actions.setActiveStep?.(3);
    },
  });
}
