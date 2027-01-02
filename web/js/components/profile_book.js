/**
 * ComfyUI-RefDirector — Character Profile Book Drawer (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiDelete, apiGet, escapeHtml } from "../core/api.js";
import { renderLoraThumbHtml } from "../core/store.js";

export function renderProfileBookDrawer(ctx) {
  const { $, state } = ctx;
  const drawer = $('[data-role="profile-book-drawer"]');
  if (!drawer) return;
  const items = state.profileBookItems || [];
  const head = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; padding-bottom:4px; border-bottom:1px solid var(--rd-hairline);">
      <span style="font-size:11.5px; font-weight:700; color:#bae6fd;">🪪 我的角色外貌档案本（${items.length} 位）</span>
      <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-profile-book" style="padding:1px 6px; font-size:10px;">收起</button>
    </div>`;
  if (!items.length) {
    drawer.innerHTML =
      head +
      `<div style="font-size:10.5px; color:#94a3b8; padding:6px 2px; line-height:1.45;">还没有存档记录——首次用任意本地角色 LoRA 生成时会自动看图提取发色/发型/身高并存入这里，方便一键复用与管理。</div>`;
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

export async function loadAndRenderProfileBook(ctx) {
  const { $, state } = ctx;
  const drawer = $('[data-role="profile-book-drawer"]');
  if (!drawer) return;
  drawer.innerHTML = `<div style="font-size:11px; color:#94a3b8;">正在读取已存档角色外貌与身高档案...</div>`;
  try {
    const res = await apiGet("/refdirector/char_profiles");
    state.profileBookItems = res?.ok && Array.isArray(res.items) ? res.items : [];
    renderProfileBookDrawer(ctx);
  } catch {
    drawer.innerHTML = `<div style="font-size:11px; color:#fca5a5;">读取角色档案本失败。</div>`;
  }
}

export function applyProfileBookItem(ctx, idx) {
  const { $, state, actions, showToast } = ctx;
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
  state.charProfileInfo = {
    ok: true,
    has_cached_profile: true,
    profile_source: it.source || "user_edited",
    profile: it,
    can_auto_vision: true,
  };
  state.charRefImageB64 = "";
  state.stepDone[2] = true;
  state.profileBookOpen = false;
  $('[data-role="profile-book-drawer"]')?.classList.add("rd-hidden");
  actions.renderStep2CharUI?.();
  actions.setActiveStep?.(3);
  showToast("main-msg", `🪪 已从档案本加载角色「${it.name}」并锁定外貌与身高！`, "ok");
}

export async function deleteProfileBookItem(ctx, key) {
  const { showToast } = ctx;
  if (!key) return;
  const res = await apiDelete(`/refdirector/char_profiles/${encodeURIComponent(key)}`);
  if (res?.ok) {
    await loadAndRenderProfileBook(ctx);
    showToast("main-msg", "已删除该角色缓存档案。", "info");
  } else {
    showToast("main-msg", res?.error || "删除失败", "err");
  }
}
