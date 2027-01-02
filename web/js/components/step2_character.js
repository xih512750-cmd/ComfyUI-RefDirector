/**
 * ComfyUI-RefDirector — Step 2: Character Selection, Local LoRA Library & Auto Visual Grounding (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiGet, apiPost, escapeHtml, safeHttpUrl } from "../core/api.js";
import { renderLoraThumbHtml } from "../core/store.js";

export async function loadLocalCharLoras(ctx) {
  const { $, state } = ctx;
  const box = $('[data-role="local-char-list"]');
  const q = ($('[data-in="local_char_filter"]')?.value || "").trim();
  try {
    const res = await apiGet(`/refdirector/local_char_loras?q=${encodeURIComponent(q)}&all=${state.localCharShowAll ? "1" : "0"}`);
    if (res?.ok) {
      state.localCharLoras = res.items || [];
      renderLocalCharLoraList(ctx);
    }
  } catch {
    if (box) box.innerHTML = `<div style="color:#fca5a5; font-size:11px; padding:4px;">读取本机 LoRA 失败，请确认 ComfyUI 已重启。</div>`;
  }
}

export function renderLocalCharLoraList(ctx) {
  const { $, state } = ctx;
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

export async function loadCharProfileInfo(ctx) {
  const { state, getCurrentCharTarget } = ctx;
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
      renderStep2CharUI(ctx);
    }
  } catch {}
}

function buildCharGroundingHtml(state, hasLoraChar) {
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

function wireCharGroundingInputs(ctx, selBox) {
  const { state } = ctx;
  const fileIn = selBox.querySelector('[data-role="char-ref-input"]');
  if (fileIn) {
    fileIn.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          state.charRefImageB64 = reader.result;
          renderStep2CharUI(ctx);
        }
      };
      reader.readAsDataURL(f);
    });
  }
}

export function renderStep2CharUI(ctx) {
  const { $, state, actions } = ctx;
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
    const thumb = renderLoraThumbHtml(
      lc.rel_path,
      lc.display_name || lc.filename,
      Boolean(lc.has_thumb || state.charProfileInfo?.has_local_preview || state.charProfileInfo?.has_cached_thumbs),
      true
    );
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
        ${buildCharGroundingHtml(state, true)}
      </div>`;
    selBox.querySelector('[data-in="step2_char_weight"]')?.addEventListener("input", (ev) => {
      const v = Number(ev.target.value);
      state.selectedCharLora.strength_model = v;
      state.selectedCharLora.strength_clip = v;
      const vl = selBox.querySelector('[data-role="step2-char-wval"]');
      if (vl) vl.textContent = v.toFixed(2);
      actions.renderLoraAuditBar?.();
    });
    wireCharGroundingInputs(ctx, selBox);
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
        ${buildCharGroundingHtml(state, false)}
      </div>`;
    wireCharGroundingInputs(ctx, selBox);
    selBox.classList.remove("rd-hidden");
    pickWrap?.classList.add("rd-hidden");
  } else {
    selBox.classList.add("rd-hidden");
    selBox.innerHTML = "";
    pickWrap?.classList.remove("rd-hidden");
    if (hint) hint.textContent = "画布暂未挂角色 LoRA，请从本机库挑选或搜角色名：";
  }
  actions.updateStepSummaries?.();
}

export async function saveCharProfile(ctx, btn) {
  const { $, state, getCurrentCharTarget, showToast } = ctx;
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
      renderStep2CharUI(ctx);
      showToast("main-msg", "💾 角色外貌与身高档案已永久保存，以后生成直接生效！", "ok");
    } else {
      showToast("main-msg", res?.error || "保存失败", "err");
    }
  } finally {
    btn.disabled = false;
  }
}

export async function runCharSearch(ctx, btn) {
  const { $, state, getSelectedBaseModelInfo } = ctx;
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
      renderStep2CharUI(ctx);
      loadCharProfileInfo(ctx);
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
  } finally {
    btn.disabled = false;
  }
}

export async function installCharCivitai(ctx, btn, idx) {
  const { state, showToast } = ctx;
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
      renderStep2CharUI(ctx);
      loadCharProfileInfo(ctx);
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
}

export function useAiCharName(ctx) {
  const { $, state } = ctx;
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
  renderStep2CharUI(ctx);
  loadCharProfileInfo(ctx);
}
