/**
 * ComfyUI-RefDirector — Step 4: Storyboard 3x, Block Re-roll, Series Shoot, Prompt Viewer, History & Quick Refine (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiPost, escapeHtml } from "../core/api.js";
import { DELUSION_FLAVORS } from "../core/store.js";
import {
  applyLorasToCanvas,
  grabLatestComfyOutput,
  hasHistoryUndo,
  listHistorySnapshots,
  pushHistorySnapshot,
  queueCurrentCanvasPrompt,
  writeNegativePromptToCanvas,
  writePromptToCanvas,
} from "../core/canvas/index.js";
import { collectActiveLorasForDirector } from "./lora_audit.js";

export function hasStructuredBlocks(blk) {
  return Boolean(blk && (blk.global_guard || blk.subject_expression || blk.environment_props));
}

export function renderPromptBlocksView(ctx) {
  const { $, state, getEditor } = ctx;
  const pwEditor = getEditor();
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
    pwEditor?.classList.remove("rd-hidden");
    return;
  }
  const b = state.currentBlocks;
  view.innerHTML = `
    ${b.global_guard ? `<div class="rd-blk-seg rd-blk-guard"><div class="rd-blk-seg-head"><span>🟣 角色触发 · 身高外貌死锁 · 景别</span></div><div>${escapeHtml(b.global_guard)}</div></div>` : ""}
    ${b.subject_expression ? `<div class="rd-blk-seg rd-blk-subj"><div class="rd-blk-seg-head"><span>🌸 穿搭 · 姿势 · 微表情五件套</span></div><div>${escapeHtml(b.subject_expression)}</div></div>` : ""}
    ${b.environment_props ? `<div class="rd-blk-seg rd-blk-env"><div class="rd-blk-seg-head"><span>🌤️ 视觉点缀 · 场景光影 · 画风尾词</span></div><div>${escapeHtml(b.environment_props)}</div></div>` : ""}
  `;
  view.classList.remove("rd-hidden");
  pwEditor?.classList.add("rd-hidden");
}

export function renderDirectorBrief(ctx, meta, variantObj) {
  const { $ } = ctx;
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

export function renderStoryboardBar(ctx) {
  const { $, state } = ctx;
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

export function applySelectedVariantToUI(ctx, idx) {
  const { $, state, getEditor, actions } = ctx;
  const pwEditor = getEditor();
  const v = state.variants[idx];
  if (!v) return;
  state.activeVariantIdx = idx;
  if (pwEditor) pwEditor.value = v.final_prompt || "";
  state.currentBlocks = v.blocks || { global_guard: "", subject_expression: "", environment_props: "" };
  state.lastDirectorNegPatch = Array.isArray(v.negative_prompt_patch) ? v.negative_prompt_patch : [];
  renderStoryboardBar(ctx);
  renderDirectorBrief(ctx, state.lastDirectorMeta, v);
  renderPromptBlocksView(ctx);
  $('[data-role="reroll-part-bar"]')?.classList.remove("rd-hidden");
  const snBtn = $('[data-role="series-next-btn"]');
  if (snBtn) snBtn.disabled = !pwEditor?.value?.trim();
  actions.updateStepSummaries?.();
}

export function syncStoryboardToggleUI(ctx) {
  const { $, state } = ctx;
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

export function setStep4Busy(ctx, busy) {
  const { root, $, getEditor } = ctx;
  const pwEditor = getEditor();
  for (const role of ["director-run-btn", "director-reroll-btn", "series-next-btn", "quick-refine-btn"]) {
    const b = $(`[data-role="${role}"]`);
    if (b) b.disabled = busy || (role === "series-next-btn" && !pwEditor?.value?.trim());
  }
  root.querySelectorAll('[data-act="reroll-part"]').forEach((b) => {
    b.disabled = busy;
  });
}

export async function runDirectorGenerate(ctx, { isReroll = false, isSeriesNext = false } = {}) {
  const {
    $,
    state,
    getEditor,
    showToast,
    startProgressStage,
    stopProgressStage,
    recordTokens,
    getSelectedBaseModelInfo,
    buildCharInfoPayload,
    actions,
  } = ctx;
  const pwEditor = getEditor();

  if (!state.statusData?.provider_status?.ready) {
    showToast("main-msg", "💡 在线发散需要视觉 API（若已装 RefStyle 会自动共享密钥）；无 API 可展开底部「📦 离线保底工具箱」。", "info");
    await actions.openSettings?.(true);
    return;
  }
  const bm = getSelectedBaseModelInfo();
  const customDir = ($('[data-in="custom_direction"]')?.value || "").trim();
  const extraIdea = ($('[data-in="extra_idea"]')?.value || "").trim();
  if (!isSeriesNext && state.direction === "custom" && !customDir) {
    actions.setActiveStep?.(3);
    $('[data-in="custom_direction"]')?.focus();
    showToast("main-msg", "你选了「自定义发散方向」，请先写下想画的脑洞再生成！", "err");
    return;
  }
  const useCanvasRef = state.canvasPromptConfirmed === "match" && Boolean((state.canvasPromptText || "").trim());
  if (!isSeriesNext && state.direction === "same_vibe_diverge" && !useCanvasRef) {
    actions.setActiveStep?.(3);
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

  actions.syncActiveWorkflowAspect?.();
  const activeLoras = collectActiveLorasForDirector(ctx);
  const charInfo = buildCharInfoPayload(extraIdea);
  const nextBeat = isSeriesNext ? state.seriesBeatIndex + 1 : 0;
  const reqVariants = !isSeriesNext && state.storyboard3x ? 3 : 1;

  setStep4Busy(ctx, true);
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
      actions.renderStep2CharUI?.();
      actions.setActiveStep?.(2);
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
        actions.renderStep2CharUI?.();
      }
      applySelectedVariantToUI(ctx, 0);
      actions.renderLoraAuditBar?.();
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
    setStep4Busy(ctx, false);
  }
}

export async function runTargetedPartReroll(ctx, targetPart) {
  const {
    $,
    state,
    getEditor,
    showToast,
    startProgressStage,
    stopProgressStage,
    recordTokens,
    getSelectedBaseModelInfo,
    buildCharInfoPayload,
  } = ctx;
  const pwEditor = getEditor();
  const curP = pwEditor.value.trim();
  if (!curP) {
    showToast("main-msg", "请先生成一段提示词再进行局部重骰。", "err");
    return;
  }
  const labels = { outfit: "穿搭", expression_pose: "表情与动作", scene_lighting: "场景与光影", camera_angle: "镜头视角" };
  const bm = getSelectedBaseModelInfo();
  setStep4Busy(ctx, true);
  startProgressStage([`🎯 正在锁死其余 80% 内容，仅重骰「${labels[targetPart] || targetPart}」...`, "✨ 正在校对外貌锁与纯净语法..."]);
  try {
    const res = await apiPost("/refdirector/director_reroll_part", {
      target_part: targetPart,
      current_prompt: curP,
      current_blocks: state.currentBlocks,
      character_info: buildCharInfoPayload(""),
      active_loras: collectActiveLorasForDirector(ctx),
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
        renderDirectorBrief(ctx, state.lastDirectorMeta, state.variants[state.activeVariantIdx]);
      }
      renderPromptBlocksView(ctx);
      const tokStr = recordTokens(res.token_usage);
      showToast("main-msg", `✅ 局部重骰「${res.target_label}」完成（${res.elapsed_sec}s${tokStr}）！`, "ok");
    } else {
      showToast("main-msg", res?.error || "局部重骰失败。", "err");
    }
  } catch (e) {
    showToast("main-msg", `局部重骰异常：${e}`, "err");
  } finally {
    stopProgressStage();
    setStep4Busy(ctx, false);
  }
}

export async function runQuickRefine(ctx) {
  const {
    $,
    state,
    getEditor,
    showToast,
    startProgressStage,
    stopProgressStage,
    recordTokens,
    getSelectedBaseModelInfo,
    buildCharInfoPayload,
  } = ctx;
  const pwEditor = getEditor();
  const curP = pwEditor.value.trim();
  const inst = ($('[data-in="quick_refine_input"]')?.value || "").trim();
  if (!curP) { showToast("main-msg", "当前提示词为空，请先生成提示词。", "err"); return; }
  if (!inst) { $('[data-in="quick_refine_input"]')?.focus(); showToast("main-msg", "请输入一句想微调的内容！", "err"); return; }
  const bm = getSelectedBaseModelInfo();
  const wantImg = Boolean($('[data-in="refine_with_output"]')?.checked);
  setStep4Busy(ctx, true);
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
      active_loras: collectActiveLorasForDirector(ctx),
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
      renderPromptBlocksView(ctx);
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
    setStep4Busy(ctx, false);
  }
}

export function renderHistoryDrawer(ctx) {
  const { $ } = ctx;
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

export function syncUndoHistoryUI(ctx) {
  const { $ } = ctx;
  const ub = $('[data-role="undo-btn"]');
  const hb = $('[data-role="history-btn"]');
  const snaps = listHistorySnapshots();
  if (ub) ub.disabled = !hasHistoryUndo();
  if (hb) hb.textContent = snaps.length ? `📜 历史(${snaps.length})` : "📜 历史";
  const drawer = $('[data-role="history-drawer"]');
  if (drawer && !drawer.classList.contains("rd-hidden")) renderHistoryDrawer(ctx);
}

export function writeCurrentPlanToCanvas(ctx, label = "视觉导演写入") {
  const { state, getEditor } = ctx;
  const pwEditor = getEditor();
  pushHistorySnapshot(label);
  syncUndoHistoryUI(ctx);
  const msgs = [];
  let allOk = true;
  const toWrite = collectActiveLorasForDirector(ctx);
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

export async function queueAllVariants(ctx, btn) {
  const { state, showToast } = ctx;
  if (!state.variants.length) return;
  btn.disabled = true;
  let queued = 0;
  try {
    for (let i = 0; i < state.variants.length; i++) {
      applySelectedVariantToUI(ctx, i);
      writeCurrentPlanToCanvas(ctx, `3组分镜连跑 · ${state.variants[i].slot_id || i + 1}`);
      const qr = await queueCurrentCanvasPrompt(1);
      if (qr.ok) queued++;
      await new Promise((r) => setTimeout(r, 220));
    }
    showToast("main-msg", `⚡ 已将全部 ${queued}/${state.variants.length} 组差异分镜依次送入 ComfyUI 出图队列！`, queued > 0 ? "ok" : "err");
  } finally {
    btn.disabled = false;
  }
}
