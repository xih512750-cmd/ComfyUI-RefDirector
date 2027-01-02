/**
 * ComfyUI-RefDirector — Zero-Token Client-Side LoRA Conflict & Face-Shield Auditor (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { escapeHtml } from "../core/api.js";

const _DARK_RE = /(?:chiaroscuro|drkm4ge|dark[_ -]?mood|dark[_ -]?style|noir|gothic|gloomy|abyss|shadow[_ -]?light|high[_ -]?contrast|暗调|明暗对照|暗黑|深渊)/i;
const _BRIGHT_RE = /(?:元气|活泼|开朗|阳光|明朗|搞怪|俏皮|治愈|甜美|灿烂|活力|欢快|可爱|午后|咖啡|日系|晴天|白天|日常|约会|cheerful|energetic|sunny|playful|bright|warm|afternoon|cafe|daylight)/i;
const _DARK_SCENE_RE = /(?:深夜|暗黑|哥特|废墟|雨夜|暗调|赛博夜景|恐怖|暗影|卡拉瓦乔|明暗对照|noir|gothic|midnight|horror|abyss|chiaroscuro|tenebrism|nighttime|dark\s+background|moonlit|neon\s+night)/i;
const _WHITE_CANVAS_RE = /(?:off-white|clean\s+white|pure\s+white|white\s+background|white\s+canvas|minimalist\s+(?:light|white|cream)|ivory\s+canvas|high-key|sunlit|daylight|极简白底|冷白留白|白色画布)/i;

export function collectActiveLorasForDirector(ctx) {
  const { state } = ctx;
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
    const effW =
      state.breakOutfit && state.autoLowerCharWeight && state.selectedCharLora.strength_model > 0.78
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

export function computeLocalAudit(ctx) {
  const { $, state } = ctx;
  const enabled = collectActiveLorasForDirector(ctx);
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
  const wantsBright =
    state.direction === "same_vibe_diverge" && state.mood === "auto"
      ? _WHITE_CANVAS_RE.test(refPromptConfirmed) && !_DARK_SCENE_RE.test(refPromptConfirmed)
      : ["bright_energetic", "gentle_healing", "lazy_cozy"].includes(state.mood) ||
        (state.mood === "auto" &&
          !_DARK_SCENE_RE.test(sceneHintTxt) &&
          (["daily_candid", "date_warm"].includes(state.direction) || _BRIGHT_RE.test(sceneHintTxt)));
  if (wantsBright) {
    const cap = ["bright_energetic", "gentle_healing"].includes(state.mood) ? 0.18 : 0.22;
    enabled
      .filter((x) => x.role === "dark_contrast" && x.strength_model > 0.25)
      .forEach((dk) => {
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
  return {
    has_conflicts: warnings.length > 0,
    severity: warnings.some((w) => w.severity === "err") ? "err" : warnings.length ? "warn" : "ok",
    warnings,
  };
}

export function renderLoraAuditBar(ctx) {
  const { $, state } = ctx;
  const bar = $('[data-role="lora-audit-bar"]');
  if (!bar) return;
  const audit = computeLocalAudit(ctx);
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

export function applyAuditFixes(ctx) {
  const { state, actions, showToast } = ctx;
  const audit = state.lastLoraAudit || computeLocalAudit(ctx);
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
      actions.renderCanvasStyleList?.();
    }
  }
  for (const w of ws) {
    if (w.action === "lower_char" && state.selectedCharLora) {
      state.selectedCharLora.strength_model = 0.72;
      state.selectedCharLora.strength_clip = 0.72;
      actions.renderStep2CharUI?.();
    } else if (w.action === "adjust_style" && w.lora_key) {
      const hit = state.canvasLoras.find((x) => x.rel_path === w.lora_key);
      if (hit) {
        const cap = Number(w.suggested_weight || 0.22);
        hit.strength_model = Math.min(Number(hit.strength_model || cap), cap);
        hit.strength_clip = hit.strength_model;
      }
      actions.renderCanvasStyleList?.();
    } else if (w.action === "lower_expr") {
      state.exprLoraWeight = 0.75;
      actions.renderExpressionLoraBox?.();
    }
  }
  renderLoraAuditBar(ctx);
  showToast("main-msg", "✅ 已一键收敛为护脸安全权重！", "ok");
}
