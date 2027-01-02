/**
 * ComfyUI-RefDirector — Step 1: Canvas LoRA Auto-Sync & Style Base Selector (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiPost, escapeHtml } from "../core/api.js";
import { renderLoraThumbHtml } from "../core/store.js";
import { readActiveLorasFromCanvas } from "../core/canvas/index.js";

export function computeCanvasSig(raw) {
  return (raw || []).map((x) => `${x.rel_path || x.filename}:${Number(x.strength_model ?? 0.5).toFixed(2)}`).join("|");
}

export function silentCheckCanvasLoraDrift(ctx) {
  const { state } = ctx;
  const raw = readActiveLorasFromCanvas() || [];
  const sig = computeCanvasSig(raw);
  if (sig !== state.lastCanvasSig) {
    scanCanvasLoras(ctx, true);
  }
}

export async function scanCanvasLoras(ctx, autoAdvanceChar = true) {
  const { state, actions } = ctx;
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
        actions.loadCharProfileInfo?.();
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

  renderCanvasStyleList(ctx);
  actions.renderStep2CharUI?.();
  actions.updateStepSummaries?.();
}

export function renderCanvasStyleList(ctx) {
  const { $, state, actions } = ctx;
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
        actions.updateStepSummaries?.();
        actions.renderLoraAuditBar?.();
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
        actions.renderLoraAuditBar?.();
      }
    });
  });
}

export function toggleLoraRole(ctx, idx) {
  const { state, actions } = ctx;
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
    actions.loadCharProfileInfo?.();
  } else if (state.selectedCharLora?.rel_path === l.rel_path) {
    state.charSourceType = "none";
    state.selectedCharLora = null;
    state.charProfileInfo = null;
    state.charRefImageB64 = "";
    state.stepDone[2] = false;
  }
  renderCanvasStyleList(ctx);
  actions.renderStep2CharUI?.();
}
