/**
 * ComfyUI-RefDirector — Thin Sidebar Entrypoint Shell (v1.5.3)
 *
 * ONLY file in `web/` that calls `app.registerExtension(...)`.
 * All sub-modules under `core/`, `modal/`, `components/` are pure side-effect-free ES modules.
 */

import { app } from "../../../scripts/app.js";
import { injectStyles } from "./core/styles.js";
import { _RD_PROVENANCE_ID, createDirectorContext } from "./core/store.js";
import { buildSidebarShellHtml } from "./components/template_shell.js";
import { syncActiveWorkflowAspect } from "./components/wizard_nav.js";
import { renderLoraAuditBar } from "./components/lora_audit.js";
import { scanCanvasLoras, silentCheckCanvasLoraDrift } from "./components/step1_style.js";
import {
  syncBreakOutfitUI,
  syncCanvasPromptRef,
  syncCreativityUI,
  syncDirectionUI,
  syncSwitchCardsUI,
} from "./components/step3_direction.js";
import { syncStoryboardToggleUI, syncUndoHistoryUI } from "./components/step4_output.js";
import { checkForUpdates, refreshStatus } from "./components/settings_updater.js";
import { bindSidebarEvents, wireCrossComponentActions } from "./components/event_wiring.js";

let _persistedDirectorInstance = null;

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
  root.innerHTML = buildSidebarShellHtml();
  container.appendChild(root);

  const ctx = createDirectorContext(root);
  wireCrossComponentActions(ctx);
  bindSidebarEvents(ctx);

  // Initial sync
  syncBreakOutfitUI(ctx);
  syncCreativityUI(ctx);
  syncSwitchCardsUI(ctx);
  syncStoryboardToggleUI(ctx);
  syncCanvasPromptRef(ctx, true);
  syncDirectionUI(ctx);
  syncUndoHistoryUI(ctx);
  refreshStatus(ctx);
  scanCanvasLoras(ctx, true);
  syncActiveWorkflowAspect(ctx);
  setTimeout(() => {
    scanCanvasLoras(ctx, true);
    syncCanvasPromptRef(ctx, false);
    syncActiveWorkflowAspect(ctx);
    checkForUpdates(ctx, false);
  }, 1200);

  _persistedDirectorInstance = {
    root,
    onReattach() {
      silentCheckCanvasLoraDrift(ctx);
      syncCanvasPromptRef(ctx, false);
      syncActiveWorkflowAspect(ctx);
      renderLoraAuditBar(ctx);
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
        tooltip: "RefDirector 视觉导演工作台（电影级四步发散 · 3组分镜 · 局部重骰 · 续拍 · 离线保底箱）",
        type: "custom",
        render: renderRefDirectorPanel,
      });
    }
  },
});
