/**
 * ComfyUI-RefDirector — Step 3: Canvas Prompt Verification, Divergence Controls, Mood Ref & Micro-Expression (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiGet, apiPost, escapeHtml, safeHttpUrl } from "../core/api.js";
import { DELUSION_FLAVORS, ICO, THEME_CHIPS } from "../core/store.js";
import { readPromptFromCanvas } from "../core/canvas/index.js";

export function analyzeCanvasPromptMatch(ctx) {
  const { state } = ctx;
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
  if (state.selectedCharLora) (state.selectedCharLora.triggers || []).forEach(pushHit);
  if (state.selectedCharNameInfo) {
    pushHit(state.selectedCharNameInfo.name_en);
    pushHit(state.selectedCharNameInfo.name_zh);
  }
  return { empty: false, hits: hits.slice(0, 4), status: hits.length > 0 ? "likely_match" : "uncertain" };
}

export function renderCanvasPromptCheckCard(ctx) {
  const { $, state } = ctx;
  const card = $('[data-role="canvas-prompt-check-card"]');
  if (!card) return;
  const chk = analyzeCanvasPromptMatch(ctx);
  const txt = (state.canvasPromptText || "").trim();
  const isMatch = state.canvasPromptConfirmed === "match" && Boolean(txt);
  const isIgnore = state.canvasPromptConfirmed === "ignore";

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
    syncDirectionUI(ctx);
  });
}

export function syncCanvasPromptRef(ctx, forceRefreshFromCanvas = false) {
  const { state } = ctx;
  const r = readPromptFromCanvas();
  const incoming = r?.ok ? String(r.text || "").trim() : "";
  const nodeName = r?.ok ? String(r.nodeName || "正面提示词") : "";
  if (
    forceRefreshFromCanvas ||
    !state.canvasPromptText ||
    (incoming && incoming !== state.canvasPromptText && state.canvasPromptConfirmed === "unconfirmed")
  ) {
    const changed = incoming !== state.canvasPromptText;
    state.canvasPromptText = incoming;
    state.canvasPromptNodeName = nodeName;
    if (changed && forceRefreshFromCanvas) state.canvasPromptConfirmed = "unconfirmed";
  }
  renderCanvasPromptCheckCard(ctx);
  syncDirectionUI(ctx);
}

export function renderMoodRefStrip(ctx) {
  const { $, state, actions } = ctx;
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
  actions.updateStepSummaries?.();
}

export function loadMoodRefFile(ctx, file) {
  const { state, showToast } = ctx;
  if (!file || !file.type?.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      state.moodRefImageB64 = reader.result;
      renderMoodRefStrip(ctx);
      showToast("main-msg", "🖼️ 已载入氛围/构图参考图！生成时将剥离原人物，仅吸取光影构图氛围。", "ok");
    }
  };
  reader.readAsDataURL(file);
}

export function renderThemeChips(ctx) {
  const { $, state } = ctx;
  const wrap = $('[data-role="theme-chips-wrap"]');
  if (!wrap) return;
  wrap.innerHTML = THEME_CHIPS.map(
    (t) => `<button type="button" class="rd-chip ${state.themeTag === t ? "active" : ""}" data-act="pick-theme-tag" data-ttag="${escapeHtml(t)}">${escapeHtml(t)}</button>`
  ).join("");
  wrap.classList.toggle("rd-hidden", state.direction !== "theme_shoot");
}

export function renderDelusionFlavorChips(ctx) {
  const { $, state } = ctx;
  const wrap = $('[data-role="delusion-flavor-wrap"]');
  if (!wrap) return;
  wrap.innerHTML = DELUSION_FLAVORS.map(
    (d) => `<button type="button" class="rd-delusion-tag ${state.delusionFlavor === d.id ? "active" : ""}" data-act="pick-delusion-flavor" data-dflav="${escapeHtml(d.id)}" title="${escapeHtml(d.tip)}">${escapeHtml(d.label)}</button>`
  ).join("");
  wrap.classList.toggle("rd-hidden", state.direction !== "delusion");
}

export function syncSwitchCardsUI(ctx) {
  const { $, state, actions } = ctx;
  $('[data-role="lore-switch-card"]')?.classList.toggle("on", state.useCharacterLore);
  $('[data-role="expr-switch-card"]')?.classList.toggle("on", state.enhanceMicroExpr);
  const exprBox = $('[data-role="expr-lora-status-box"]');
  if (exprBox) {
    exprBox.classList.toggle("rd-hidden", !state.enhanceMicroExpr);
  }
  actions.updateStepSummaries?.();
}

export function syncBreakOutfitUI(ctx) {
  const { root, $, state, actions } = ctx;
  root.querySelectorAll('[data-act="set-break-outfit"]').forEach((b) => {
    b.classList.toggle("active", (b.getAttribute("data-break") === "1") === state.breakOutfit);
  });
  const hasLoraChar = (state.charSourceType === "canvas_lora" || state.charSourceType === "local_lora") && state.selectedCharLora;
  $('[data-role="auto-lower-char-wrap"]')?.classList.toggle("rd-hidden", !(hasLoraChar && state.breakOutfit));
  actions.updateStepSummaries?.();
}

export function syncCreativityUI(ctx) {
  const { root, state } = ctx;
  root.querySelectorAll('[data-act="set-creativity"]').forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-crea") === state.creativityLevel);
  });
}

export function syncDirectionUI(ctx) {
  const { root, $, state, actions } = ctx;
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
  renderThemeChips(ctx);
  renderDelusionFlavorChips(ctx);
  actions.syncStoryboardToggleUI?.();
  actions.updateStepSummaries?.();
}

export function renderExpressionLoraBox(ctx) {
  const { $, state, actions } = ctx;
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
      actions.renderLoraAuditBar?.();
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

export async function loadExpressionLoraStatus(ctx) {
  const { $, state } = ctx;
  const box = $('[data-role="expr-lora-status-box"]');
  try {
    const res = await apiGet("/refdirector/expression_lora_status");
    if (!res?.ok) return;
    state.exprLoraStatus = res;
    renderExpressionLoraBox(ctx);
  } catch {
    if (box) box.textContent = "未能检测本机表情 LoRA 状态。";
  }
}

export async function installExpressionLora(ctx, btn) {
  const { state, showToast } = ctx;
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
      await loadExpressionLoraStatus(ctx);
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
}
