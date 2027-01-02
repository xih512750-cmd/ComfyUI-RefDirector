/**
 * ComfyUI-RefDirector — Unified Sidebar Event Delegation & Cross-Component Wiring (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiPost } from "../core/api.js";
import {
  queueCurrentCanvasPrompt,
  readPromptFromCanvas,
  restoreHistorySnapshot,
} from "../core/canvas/index.js";
import {
  setActiveStep,
  syncActiveWorkflowAspect,
  updateStepSummaries,
} from "./wizard_nav.js";
import { applyAuditFixes, renderLoraAuditBar } from "./lora_audit.js";
import {
  renderCanvasStyleList,
  scanCanvasLoras,
  silentCheckCanvasLoraDrift,
  toggleLoraRole,
} from "./step1_style.js";
import {
  installCharCivitai,
  loadCharProfileInfo,
  loadLocalCharLoras,
  renderLocalCharLoraList,
  renderStep2CharUI,
  runCharSearch,
  saveCharProfile,
  useAiCharName,
} from "./step2_character.js";
import {
  installExpressionLora,
  loadExpressionLoraStatus,
  loadMoodRefFile,
  renderCanvasPromptCheckCard,
  renderDelusionFlavorChips,
  renderExpressionLoraBox,
  renderMoodRefStrip,
  renderThemeChips,
  syncBreakOutfitUI,
  syncCanvasPromptRef,
  syncCreativityUI,
  syncDirectionUI,
  syncSwitchCardsUI,
} from "./step3_direction.js";
import {
  applySelectedVariantToUI,
  queueAllVariants,
  renderHistoryDrawer,
  renderPromptBlocksView,
  runDirectorGenerate,
  runQuickRefine,
  runTargetedPartReroll,
  syncStoryboardToggleUI,
  syncUndoHistoryUI,
  writeCurrentPlanToCanvas,
} from "./step4_output.js";
import {
  applyProfileBookItem,
  deleteProfileBookItem,
  loadAndRenderProfileBook,
} from "./profile_book.js";
import {
  applyOfflineOutfitToEditor,
  drawOfflineOutfit,
  ensureOfflineDataLoaded,
  openGallery,
  pickOfflineBuiltinChar,
  renderBuiltinPickerGrid,
  renderOfflineVibeChips,
} from "./offline_toolbox.js";
import {
  applyOneClickUpdate,
  checkForUpdates,
  clearVlmKey,
  openSettings,
  populateProviderForm,
  saveSettings,
  syncSettingsToggleBtn,
  testApi,
} from "./settings_updater.js";

export function wireCrossComponentActions(ctx) {
  ctx.actions = {
    updateStepSummaries: () => updateStepSummaries(ctx),
    setActiveStep: (s) => setActiveStep(ctx, s),
    syncActiveWorkflowAspect: () => syncActiveWorkflowAspect(ctx),
    renderLoraAuditBar: () => renderLoraAuditBar(ctx),
    renderCanvasStyleList: () => renderCanvasStyleList(ctx),
    silentCheckCanvasLoraDrift: () => silentCheckCanvasLoraDrift(ctx),
    loadLocalCharLoras: () => loadLocalCharLoras(ctx),
    loadCharProfileInfo: () => loadCharProfileInfo(ctx),
    renderStep2CharUI: () => renderStep2CharUI(ctx),
    syncCanvasPromptRef: (force) => syncCanvasPromptRef(ctx, force),
    syncBreakOutfitUI: () => syncBreakOutfitUI(ctx),
    loadExpressionLoraStatus: () => loadExpressionLoraStatus(ctx),
    renderExpressionLoraBox: () => renderExpressionLoraBox(ctx),
    renderPromptBlocksView: () => renderPromptBlocksView(ctx),
    syncStoryboardToggleUI: () => syncStoryboardToggleUI(ctx),
    syncUndoHistoryUI: () => syncUndoHistoryUI(ctx),
    openSettings: (forceOpen) => openSettings(ctx, forceOpen),
  };
}

export function bindSidebarEvents(ctx) {
  const { root, $, state, getEditor, showToast, getSelectedBaseModelInfo } = ctx;
  const pwEditor = getEditor();

  // Form / input / change / drag / paste listeners
  $('[data-cfg="active_provider"]')?.addEventListener("change", (ev) => populateProviderForm(ctx, ev.target.value));
  $('[data-in="base_model"]')?.addEventListener("change", () => {
    const bm = getSelectedBaseModelInfo();
    try { localStorage.setItem("rd_base_model", bm.id); } catch {}
    const sm = $('[data-pw="style_mode"]');
    if (sm && bm.default_prompt_mode) sm.value = bm.default_prompt_mode;
  });
  $('[data-in="local_char_filter"]')?.addEventListener("input", () => loadLocalCharLoras(ctx));
  $('[data-in="local_char_show_all"]')?.addEventListener("change", (ev) => {
    state.localCharShowAll = ev.target.checked;
    loadLocalCharLoras(ctx);
  });
  $('[data-in="char_search_query"]')?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); $('[data-act="run-char-search"]')?.click(); }
  });
  $('[data-in="quick_refine_input"]')?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") { ev.preventDefault(); runQuickRefine(ctx); }
  });
  $('[data-in="auto_lower_char_weight"]')?.addEventListener("change", (ev) => {
    state.autoLowerCharWeight = ev.target.checked;
    renderLoraAuditBar(ctx);
  });
  $('[data-in="dir_mood"]')?.addEventListener("change", (ev) => {
    state.mood = ev.target.value || "auto";
    renderLoraAuditBar(ctx);
  });
  $('[data-role="mood-ref-input"]')?.addEventListener("change", (ev) => {
    const f = ev.target.files?.[0];
    if (f) loadMoodRefFile(ctx, f);
    ev.target.value = "";
  });

  const moodDrop = $('[data-role="mood-ref-drop"]');
  if (moodDrop) {
    moodDrop.addEventListener("dragover", (ev) => { ev.preventDefault(); moodDrop.classList.add("dragover"); });
    moodDrop.addEventListener("dragleave", () => moodDrop.classList.remove("dragover"));
    moodDrop.addEventListener("drop", (ev) => {
      ev.preventDefault();
      moodDrop.classList.remove("dragover");
      const f = ev.dataTransfer?.files?.[0];
      if (f) loadMoodRefFile(ctx, f);
    });
  }

  pwEditor?.addEventListener("input", () => {
    const snBtn = $('[data-role="series-next-btn"]');
    if (snBtn) snBtn.disabled = !pwEditor.value.trim();
  });

  root.addEventListener("paste", (ev) => {
    const items = ev.clipboardData?.items;
    if (!items) return;
    let imgFile = null;
    for (const it of items) {
      if (it.type && it.type.startsWith("image/")) {
        imgFile = it.getAsFile();
        break;
      }
    }
    if (!imgFile) return;
    if (state.activeStep === 2 && state.charProfileEditorOpen) {
      ev.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          state.charRefImageB64 = reader.result;
          renderStep2CharUI(ctx);
          showToast("main-msg", "🖼️ 已粘贴角色参考图！下次生成将直接按此图锁死外貌与身高。", "ok");
        }
      };
      reader.readAsDataURL(imgFile);
    } else if (state.activeStep === 3) {
      ev.preventDefault();
      loadMoodRefFile(ctx, imgFile);
    }
  });

  $('[data-role="offline-toolbox"]')?.addEventListener("toggle", (ev) => {
    if (ev.target.open) ensureOfflineDataLoaded(ctx);
  });
  $('[data-in="builtin_char_filter"]')?.addEventListener("input", () => renderBuiltinPickerGrid(ctx));
  $('[data-role="extlib-file-input"]')?.addEventListener("change", async (ev) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    const res = await apiPost("/refdirector/external_library/import", {
      filename: f.name,
      content: await f.text(),
      lib_type: "auto",
    });
    showToast("main-msg", res?.ok ? res.message : res?.error || "导入失败", res?.ok ? "ok" : "err");
    state.builtinCatalog = null;
    state.outfitCatalog = null;
    await ensureOfflineDataLoaded(ctx);
    ev.target.value = "";
  });

  // Unified Action Click Dispatcher
  root.addEventListener("click", async (ev) => {
    const btn = ev.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.getAttribute("data-act");

    if (act === "settings") {
      await openSettings(ctx, false);
    } else if (act === "open-settings-pill") {
      await openSettings(ctx, true);
    } else if (act === "close-settings") {
      $('[data-role="settings-drawer"]').classList.add("rd-hidden");
      syncSettingsToggleBtn(ctx);
    } else if (act === "toggle-profile-book") {
      state.profileBookOpen = !state.profileBookOpen;
      const drawer = $('[data-role="profile-book-drawer"]');
      if (drawer) {
        drawer.classList.toggle("rd-hidden", !state.profileBookOpen);
        if (state.profileBookOpen) await loadAndRenderProfileBook(ctx);
      }
    } else if (act === "apply-profile-book-item") {
      applyProfileBookItem(ctx, Number(btn.getAttribute("data-pbidx")));
    } else if (act === "delete-profile-book-item") {
      await deleteProfileBookItem(ctx, btn.getAttribute("data-pbkey") || "");
    } else if (act === "dismiss-update") {
      $('[data-role="update-banner"]')?.classList.add("rd-hidden");
    } else if (act === "check-update") {
      showToast("main-msg", "🔄 正在检查 GitHub 最新版本...", "info");
      await checkForUpdates(ctx, true);
    } else if (act === "apply-update") {
      await applyOneClickUpdate(ctx);
    } else if (act === "clear-vlm-key") {
      await clearVlmKey(ctx);
    } else if (act === "save-settings") {
      await saveSettings(ctx, btn);
    } else if (act === "test-api") {
      await testApi(ctx, btn);
    } else if (act === "goto-step") {
      setActiveStep(ctx, Number(btn.getAttribute("data-step") || 1));
    } else if (act === "scan-canvas-loras") {
      await scanCanvasLoras(ctx, true);
    } else if (act === "toggle-lora-role") {
      toggleLoraRole(ctx, Number(btn.getAttribute("data-lidx")));
    } else if (act === "clear-gallery-card") {
      state.selectedGalleryCard = null;
      $('[data-role="gallery-card-banner"]')?.classList.add("rd-hidden");
      updateStepSummaries(ctx);
    } else if (act === "confirm-step-1") {
      state.stepDone[1] = true;
      setActiveStep(ctx, 2);
    } else if (act === "set-char-tab") {
      const tab = btn.getAttribute("data-ctab") === "search" ? "search" : "local";
      state.charTab = tab;
      root.querySelectorAll('[data-act="set-char-tab"]').forEach((b) => b.classList.toggle("active", b.getAttribute("data-ctab") === tab));
      $('[data-role="char-tab-local"]')?.classList.toggle("rd-hidden", tab !== "local");
      $('[data-role="char-tab-search"]')?.classList.toggle("rd-hidden", tab !== "search");
      if (tab === "local" && !state.localCharLoras.length) loadLocalCharLoras(ctx);
    } else if (act === "refresh-local-char-loras") {
      await loadLocalCharLoras(ctx);
    } else if (act === "pick-local-char-lora") {
      const idx = Number(btn.getAttribute("data-lcidx"));
      const item = state.localCharLoras[idx];
      if (!item) return;
      state.charSourceType = "local_lora";
      state.selectedCharLora = {
        ...item,
        strength_model: Number(item.default_weight || 0.8),
        strength_clip: Number(item.default_weight || 0.8),
        fromCanvas: false,
      };
      state.selectedCharNameInfo = null;
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.charProfileEditorOpen = false;
      state.stepDone[2] = true;
      renderStep2CharUI(ctx);
      renderLocalCharLoraList(ctx);
      loadCharProfileInfo(ctx);
    } else if (act === "change-step2-char") {
      state.charSourceType = "none";
      state.selectedCharLora = null;
      state.selectedCharNameInfo = null;
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.charProfileEditorOpen = false;
      state.stepDone[2] = false;
      renderStep2CharUI(ctx);
      if (!state.localCharLoras.length) loadLocalCharLoras(ctx);
    } else if (act === "toggle-char-profile-edit") {
      state.charProfileEditorOpen = !state.charProfileEditorOpen;
      renderStep2CharUI(ctx);
    } else if (act === "pick-char-ref-img") {
      $('[data-role="char-ref-input"]')?.click();
    } else if (act === "clear-char-ref-img") {
      state.charRefImageB64 = "";
      renderStep2CharUI(ctx);
    } else if (act === "save-char-profile") {
      await saveCharProfile(ctx, btn);
    } else if (act === "run-char-search") {
      await runCharSearch(ctx, btn);
    } else if (act === "install-char-civ") {
      await installCharCivitai(ctx, btn, Number(btn.getAttribute("data-cdidx")));
    } else if (act === "use-ai-char-name") {
      useAiCharName(ctx);
    } else if (act === "confirm-step-2") {
      state.stepDone[2] = true;
      setActiveStep(ctx, 3);
    } else if (act === "skip-step-2") {
      state.charSourceType = "none";
      state.selectedCharLora = null;
      state.selectedCharNameInfo = null;
      state.charProfileInfo = null;
      state.charRefImageB64 = "";
      state.charProfileEditorOpen = false;
      state.stepDone[2] = true;
      renderStep2CharUI(ctx);
      setActiveStep(ctx, 3);
    } else if (act === "set-break-outfit") {
      state.breakOutfit = btn.getAttribute("data-break") === "1";
      syncBreakOutfitUI(ctx);
      renderLoraAuditBar(ctx);
    } else if (act === "set-creativity") {
      state.creativityLevel = btn.getAttribute("data-crea") || "cinematic";
      syncCreativityUI(ctx);
    } else if (act === "pick-mood-ref-img") {
      if (ev.target.closest('[data-act="clear-mood-ref-img"]')) return;
      $('[data-role="mood-ref-input"]')?.click();
    } else if (act === "clear-mood-ref-img") {
      ev.stopPropagation();
      state.moodRefImageB64 = "";
      renderMoodRefStrip(ctx);
    } else if (act === "toggle-lore-switch") {
      state.useCharacterLore = !state.useCharacterLore;
      syncSwitchCardsUI(ctx);
    } else if (act === "toggle-expr-switch") {
      state.enhanceMicroExpr = !state.enhanceMicroExpr;
      syncSwitchCardsUI(ctx);
      if (state.enhanceMicroExpr) {
        if (!state.exprLoraStatus) await loadExpressionLoraStatus(ctx);
        else renderExpressionLoraBox(ctx);
      }
      renderLoraAuditBar(ctx);
    } else if (act === "refresh-canvas-prompt") {
      syncCanvasPromptRef(ctx, true);
      showToast("main-msg", state.canvasPromptText ? "🔄 已重新读取画布正面提示词，请核对是否配套。" : "当前画布正面提示词为空。", "info");
    } else if (act === "toggle-canvas-prompt-expand") {
      state.canvasPromptExpanded = !state.canvasPromptExpanded;
      renderCanvasPromptCheckCard(ctx);
    } else if (act === "confirm-canvas-prompt") {
      const verdict = btn.getAttribute("data-cpv") === "match" ? "match" : "ignore";
      if (verdict === "match" && !(state.canvasPromptText || "").trim()) {
        showToast("main-msg", "当前提示词为空，请先点「手填词」粘贴参考提示词！", "err");
        return;
      }
      state.canvasPromptConfirmed = verdict;
      if (verdict === "match") {
        if (state.direction !== "custom" && state.direction !== "delusion") state.direction = "same_vibe_diverge";
        showToast(
          "main-msg",
          state.direction === "delusion"
            ? "✅ 已确认画布提示词配套，并保留你选中的「⚡ 妄想风格」！"
            : "✅ 已确认画布提示词配套，已为你切至「同类型视觉发散」！",
          "ok"
        );
      } else {
        if (state.direction === "same_vibe_diverge") state.direction = "daily_candid";
        showToast("main-msg", "已忽略画布旧提示词。", "info");
      }
      renderCanvasPromptCheckCard(ctx);
      syncDirectionUI(ctx);
      renderLoraAuditBar(ctx);
    } else if (act === "set-direction") {
      const nextDir = btn.getAttribute("data-dir") || "daily_candid";
      if (nextDir === "same_vibe_diverge" && !(state.canvasPromptConfirmed === "match" && (state.canvasPromptText || "").trim())) {
        if ((state.canvasPromptText || "").trim()) {
          showToast("main-msg", "请先在上方点「✅ 是配套的」确认画布提示词属于当前画风！", "info");
        } else {
          state.canvasPromptExpanded = true;
          renderCanvasPromptCheckCard(ctx);
          showToast("main-msg", "已展开参考词框——请粘贴参考提示词再点「✅ 是配套的」！", "info");
        }
        return;
      }
      state.direction = nextDir;
      syncDirectionUI(ctx);
      renderLoraAuditBar(ctx);
      if (state.direction === "custom") setTimeout(() => $('[data-in="custom_direction"]')?.focus(), 60);
    } else if (act === "pick-theme-tag") {
      state.themeTag = btn.getAttribute("data-ttag") || "古风国韵";
      renderThemeChips(ctx);
      updateStepSummaries(ctx);
    } else if (act === "pick-delusion-flavor") {
      state.delusionFlavor = btn.getAttribute("data-dflav") || "extreme_framing";
      renderDelusionFlavorChips(ctx);
      syncStoryboardToggleUI(ctx);
      updateStepSummaries(ctx);
    } else if (act === "install-expr-lora") {
      await installExpressionLora(ctx, btn);
    } else if (act === "confirm-step-3") {
      if (state.direction === "custom" && !($('[data-in="custom_direction"]')?.value || "").trim()) {
        $('[data-in="custom_direction"]')?.focus();
        showToast("main-msg", "请先填写「自定义发散方向」内容！", "err");
        return;
      }
      if (state.direction === "same_vibe_diverge" && !(state.canvasPromptConfirmed === "match" && (state.canvasPromptText || "").trim())) {
        showToast("main-msg", "请先确认上方画布提示词后再进入下一步！", "err");
        return;
      }
      state.stepDone[3] = true;
      setActiveStep(ctx, 4);
    } else if (act === "refresh-workflow-ar") {
      syncActiveWorkflowAspect(ctx);
    } else if (act === "toggle-storyboard-3x") {
      state.storyboard3x = !state.storyboard3x;
      syncStoryboardToggleUI(ctx);
    } else if (act === "run-director-generate") {
      await runDirectorGenerate(ctx, { isReroll: false, isSeriesNext: false });
    } else if (act === "run-director-reroll") {
      await runDirectorGenerate(ctx, { isReroll: true, isSeriesNext: false });
    } else if (act === "run-series-next") {
      await runDirectorGenerate(ctx, { isReroll: false, isSeriesNext: true });
    } else if (act === "select-variant") {
      applySelectedVariantToUI(ctx, Number(btn.getAttribute("data-vidx") || 0));
    } else if (act === "queue-all-variants") {
      await queueAllVariants(ctx, btn);
    } else if (act === "reroll-part") {
      await runTargetedPartReroll(ctx, btn.getAttribute("data-part") || "outfit");
    } else if (act === "toggle-prompt-view") {
      state.promptViewMode = state.promptViewMode === "blocks" ? "text" : "blocks";
      renderPromptBlocksView(ctx);
      if (state.promptViewMode === "text") pwEditor?.focus();
    } else if (act === "run-quick-refine") {
      await runQuickRefine(ctx);
    } else if (act === "apply-audit-fixes") {
      applyAuditFixes(ctx);
    } else if (act === "pw-read-canvas") {
      const r = readPromptFromCanvas();
      if (r.ok) {
        pwEditor.value = r.text;
        state.promptViewMode = "text";
        renderPromptBlocksView(ctx);
        showToast("main-msg", "📥 已读取画布正面提示词。", "ok");
      } else showToast("main-msg", r.message, "err");
    } else if (act === "pw-copy") {
      if (pwEditor.value.trim()) {
        try { await navigator.clipboard.writeText(pwEditor.value.trim()); showToast("main-msg", "📋 已复制提示词！", "ok"); } catch {}
      }
    } else if (act === "apply-all") {
      const wr = writeCurrentPlanToCanvas(ctx, "视觉导演一键写入");
      showToast("main-msg", wr.msgs.length ? wr.msgs.join("\n") : "请先生成提示词后再写入画布。", wr.ok ? "ok" : "err");
    } else if (act === "apply-and-queue") {
      const wr = writeCurrentPlanToCanvas(ctx, "视觉导演写入并出图");
      if (!wr.msgs.length) {
        showToast("main-msg", "请先生成提示词后再出图。", "err");
        return;
      }
      const qr = await queueCurrentCanvasPrompt(1);
      showToast("main-msg", [...wr.msgs, qr.message].join("\n"), wr.ok && qr.ok ? "ok" : "err");
    } else if (act === "undo-canvas-write") {
      const ur = restoreHistorySnapshot(null, {
        onPromptRestored: (t) => { pwEditor.value = t; state.promptViewMode = "text"; renderPromptBlocksView(ctx); },
      });
      syncUndoHistoryUI(ctx);
      showToast("main-msg", ur.message, ur.ok ? "ok" : "err");
    } else if (act === "toggle-history") {
      const drawer = $('[data-role="history-drawer"]');
      if (drawer) {
        drawer.classList.toggle("rd-hidden");
        if (!drawer.classList.contains("rd-hidden")) renderHistoryDrawer(ctx);
      }
    } else if (act === "restore-history-snap") {
      const ur = restoreHistorySnapshot(btn.getAttribute("data-snapid") || "", {
        onPromptRestored: (t) => { pwEditor.value = t; state.promptViewMode = "text"; renderPromptBlocksView(ctx); },
      });
      syncUndoHistoryUI(ctx);
      showToast("main-msg", ur.message, ur.ok ? "ok" : "err");
    } else if (act === "open-gallery" || act === "open-gallery-chars") {
      await openGallery(ctx, act === "open-gallery-chars" ? "characters" : "gallery");
    } else if (act === "extlib-import-btn") {
      $('[data-role="extlib-file-input"]')?.click();
    } else if (act === "builtin-fidelity") {
      state.builtinFidelityFilter = btn.getAttribute("data-fid") || "all";
      renderBuiltinPickerGrid(ctx);
    } else if (act === "builtin-franchise") {
      state.builtinFranchiseFilter = btn.getAttribute("data-franchise") || "全部";
      renderBuiltinPickerGrid(ctx);
    } else if (act === "pick-offline-builtin-char") {
      pickOfflineBuiltinChar(ctx, btn.getAttribute("data-cid") || "");
    } else if (act === "pick-offline-vibe") {
      state.selectedOfflineVibe = btn.getAttribute("data-vid") || "daily";
      renderOfflineVibeChips(ctx);
    } else if (act === "offline-outfit-draw") {
      await drawOfflineOutfit(ctx);
    } else if (act === "apply-offline-gen") {
      if (state.lastOfflineOutfit?.prompt_en) {
        applyOfflineOutfitToEditor(ctx, state.lastOfflineOutfit.prompt_en, state.lastOfflineOutfit.title_zh || "离线抽卡穿搭");
      }
    } else if (act === "apply-offline-preset") {
      const oid = $('[data-in="outfit_preset_select"]')?.value || "";
      const o = (state.outfitCatalog?.items || []).find((x) => x.id === oid);
      if (o) applyOfflineOutfitToEditor(ctx, o.prompt_en, o.name_zh);
    }
  });
}
