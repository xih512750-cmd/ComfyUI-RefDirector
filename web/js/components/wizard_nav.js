/**
 * ComfyUI-RefDirector — 4-Step Wizard Navigation, Summaries & Workflow Aspect Sync (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { escapeHtml } from "../core/api.js";
import { DELUSION_FLAVORS } from "../core/store.js";
import {
  findClosestRatioPreset,
  readResolutionFromCanvas,
} from "../core/canvas/index.js";

export function syncActiveWorkflowAspect(ctx) {
  const { $, state } = ctx;
  const r = readResolutionFromCanvas();
  const badge = $('[data-role="workflow-ar-badge"]');
  if (r.ok && r.width >= 256 && r.height >= 256) {
    state.workflowW = Math.round(r.width);
    state.workflowH = Math.round(r.height);
    state.workflowNodeName = r.nodeName || "";
    const cl = findClosestRatioPreset(state.workflowW, state.workflowH);
    state.workflowArId =
      cl.preset?.id || (state.workflowW > state.workflowH ? "16:9" : state.workflowW < state.workflowH ? "2:3" : "1:1");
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

export function updateStepSummaries(ctx) {
  const { root, $, state, getEditor } = ctx;
  const pwEditor = getEditor();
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
    b4.className = pwEditor?.value?.trim() ? "rd-pill rd-pill-ok" : "rd-pill rd-pill-slot";
    b4.textContent = state.activeStep === 4 ? "当前步骤" : pwEditor?.value?.trim() ? "已生成" : "待生成";
  }

  root.querySelectorAll('[data-act="goto-step"]').forEach((p) => {
    if (!p.classList.contains("rd-step-pill")) return;
    const sn = Number(p.getAttribute("data-step"));
    p.classList.toggle("active", sn === state.activeStep);
    p.classList.toggle("done", sn !== state.activeStep && Boolean(state.stepDone[sn]));
  });
}

export function setActiveStep(ctx, stepNum) {
  const { $, state, actions } = ctx;
  state.activeStep = Math.max(1, Math.min(4, Number(stepNum) || 1));
  for (let i = 1; i <= 4; i++) {
    const card = $(`[data-role="step-card-${i}"]`);
    const body = $(`[data-role="step${i}-body"]`);
    if (card) card.classList.toggle("active", i === state.activeStep);
    if (body) body.classList.toggle("rd-hidden", i !== state.activeStep);
  }
  if (state.activeStep === 1) actions.silentCheckCanvasLoraDrift?.();
  if (state.activeStep === 2 && !state.localCharLoras.length) actions.loadLocalCharLoras?.();
  if (state.activeStep === 3) {
    if (!state.exprLoraStatus) actions.loadExpressionLoraStatus?.();
    actions.syncCanvasPromptRef?.(false);
  }
  if (state.activeStep === 4) {
    syncActiveWorkflowAspect(ctx);
    actions.renderLoraAuditBar?.();
  }
  updateStepSummaries(ctx);
}
