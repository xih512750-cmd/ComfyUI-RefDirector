/**
 * ComfyUI-RefDirector — Fullscreen Style Gallery & Character Studio Modal Shell (modal layer)
 * Pure ES module imported by sidebar components (does NOT call app.registerExtension).
 */

import {
  pushHistorySnapshot,
  restoreHistorySnapshot,
  hasHistoryUndo,
} from "../core/canvas/index.js";
import { _RSL_GALLERY_PROVENANCE_ID, injectModalStyles } from "./modal_styles.js";
import {
  QUICK_AR_CYCLE,
  assembleAnnotatedTemplate,
  assembleEncoderPrompt,
  buildLoraGroups,
  createModalState,
  dimsForAspect,
  ensureCardLoraState,
  esc,
  getActiveCharacterLabel,
  getCardAspect,
  getFilteredCards,
  getSelectedBuiltinChar,
  getSelectedCard,
  getSelectedOutfit,
} from "./modal_state.js";
import {
  handleCollectorFile,
  renderCategories,
  renderGrid,
  runCollectorPreviewParse,
  saveCollectedCard,
} from "./styles_tab.js";
import { renderCharacterTab } from "./chars_tab.js";
import {
  installMissingLora,
  renderInspector,
  rollUnlimitedOutfit,
  updateLiveEncoderPreviewOnly,
} from "./outfits_tab.js";

export function hasCanvasUndo() {
  return hasHistoryUndo();
}

export function snapshotCanvasState({ label = "走廊写入" } = {}) {
  return pushHistorySnapshot(label);
}

export function restoreCanvasSnapshot({ onPromptRestored, onResolutionRestored } = {}) {
  return restoreHistorySnapshot(null, { onPromptRestored, onResolutionRestored });
}

export async function openDirectorGalleryModal(ctx) {
  injectModalStyles();

  const existing = document.getElementById("rd-style-gallery-backdrop");
  if (existing) existing.remove();

  const {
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
    onAppliedToSidebar,
    onUndoApplied,
    onGalleryCountChanged,
    onSendToDirector,
    initialTab = "gallery",
  } = ctx;

  const gState = createModalState(initialTab);

  const backdrop = document.createElement("div");
  backdrop.id = "rd-style-gallery-backdrop";
  backdrop.className = "rdg-backdrop";
  backdrop.dataset.rslSig = _RSL_GALLERY_PROVENANCE_ID;
  backdrop.innerHTML = `
    <div class="rdg-modal" role="dialog" aria-modal="true" aria-label="RefStyle 大屏风格走廊与角色工作台">
      <div class="rdg-topbar">
        <div class="rdg-brand">
          <div class="rdg-main-tabs">
            <button class="rdg-main-tab active" data-gtab="gallery">🏛️ 风格走廊 <span class="tab-pill" data-g="tab-gal-cnt">94</span></button>
            <button class="rdg-main-tab" data-gtab="characters">🎭 内置角色库 <span class="tab-pill" data-g="tab-char-cnt">136</span></button>
          </div>
          <div class="rdg-formula-strip" data-g="formula-strip" title="当前组合：选定风格 × 选定角色">正在加载...</div>
        </div>
        <div class="rdg-top-tools">
          <input class="rdg-search" data-g="search" placeholder="🔎 搜画风、光影、LoRA、标签..." />
          <button class="rdg-btn" data-ga="gacha-roll" title="锁定当前角色与服装，随机抽取一套风格大片！">🎲 抽卡</button>
          <button class="rdg-btn" data-ga="toggle-batch" data-g="batch-toggle-btn" title="多选多套风格卡片，锁定当前角色一键批量提交 ComfyUI 队列出套图！">🔁 轮跑</button>
          <button class="rdg-btn rdg-btn-gold" data-ga="toggle-collector" data-g="col-toggle-btn">⭐ 收藏本地图</button>
          <button class="rdg-btn" data-ga="export-pack" title="将个人收藏走廊打包为轻量 .refstyle.zip 分享给朋友（仅含无元数据 WebP + 配方，零模型权重/零密钥）">📤 导出包</button>
          <button class="rdg-btn" data-ga="import-pack-btn" title="导入别人分享的 .refstyle.zip 个人风格走廊包">📥 导入包</button>
          <input type="file" accept=".zip,.refstyle.zip" class="rdg-hidden" data-g="import-pack-file" />
          <button class="rdg-btn" data-ga="refresh" title="刷新走廊与本地 LoRA 状态">🔄</button>
          <button class="rdg-btn" data-ga="close">✕ 关闭</button>
        </div>
      </div>

      <div class="rdg-body">
        <div class="rdg-left">
          <div data-g="pane-gallery" style="display:flex; flex-direction:column; height:100%; min-height:0;">
            <div class="rdg-catbar" data-g="catbar"></div>

            <div class="rdg-collector rdg-hidden" data-g="collector">
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <span style="font-size:12.5px; font-weight:700; color:#fde68a;">⭐ 收藏我的本地 ComfyUI 成图到个人走廊（自动读 PNG 元数据 · 存在插件仓外升级不丢）</span>
                <button class="rdg-btn rdg-btn-sm" data-ga="toggle-collector">收起</button>
              </div>
              <div class="rdg-collector-grid">
                <div class="rdg-drop" data-g="col-drop">
                  <span>🖼️ 拖入 / 点击选择<br/>ComfyUI PNG 成图<br/><span style="font-size:10.5px; color:#64748b;">自动提取 LoRA、权重与提示词</span></span>
                  <input type="file" accept="image/png,image/jpeg,image/webp" class="rdg-hidden" data-g="col-file" />
                </div>
                <div style="display:flex; flex-direction:column; gap:7px;">
                  <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:7px;">
                    <input class="rdg-input" data-g="col-title" placeholder="给这套风格起个标题（如：雨夜霓虹胶片）" />
                    <select class="rdg-select" data-g="col-cat"></select>
                  </div>
                  <input class="rdg-input" data-g="col-summary" placeholder="一句话画风备注（留空自动按 LoRA 生成）" />
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                    <label style="font-size:11.5px; color:#cbd5e1; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                      <input type="checkbox" data-g="col-strip-char" checked />
                      自动剥离角色 LoRA（只保留纯画风配方，方便换角）
                    </label>
                    <span data-g="col-meta-status" style="font-size:11px; color:#7dd3fc;">等待选择图片...</span>
                  </div>
                  <textarea class="rdg-textarea" style="min-height:48px;" data-g="col-prompt" placeholder="正向提示词（选图后自动解析填入，也可手动编辑）"></textarea>
                  <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                    <div data-g="col-loras-preview" style="font-size:11px; color:#94a3b8; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;"></div>
                    <button class="rdg-btn rdg-btn-primary" style="padding:6px 14px; font-size:12px;" data-ga="col-save">💾 确认收藏进走廊</button>
                  </div>
                </div>
              </div>
            </div>

            <div class="rdg-grid-scroll">
              <div class="rdg-grid" data-g="grid"></div>
            </div>
          </div>

          <div data-g="pane-characters" class="rdg-hidden" style="display:flex; flex-direction:column; height:100%; min-height:0;">
            <div class="rdg-char-toolbar">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <input class="rdg-input" style="flex:1; min-width:220px;" data-g="char-search-input" placeholder="🔎 搜中文名 / 英文名 / 别名 / 作品（如：知更鸟、守岸人、芙宁娜、miku、星铁、鸣潮）..." />
                <button class="rdg-cat active-green" data-gfid="all" data-g="fid-all">全部 (136)</button>
                <button class="rdg-cat" data-gfid="high" data-g="fid-high">🟢 高度还原 (77)</button>
                <button class="rdg-cat" data-gfid="medium" data-g="fid-medium">🟡 中度还原 (59)</button>
              </div>
              <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:5px; overflow-x:auto; flex:1;" data-g="char-franchise-bar"></div>
                <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                  <label style="font-size:11.5px; color:#a7f3d0; display:inline-flex; align-items:center; gap:5px; cursor:pointer; background:rgba(16,185,129,0.12); padding:3px 9px; border-radius:999px; border:1px solid rgba(52,211,153,0.35);">
                    <input type="checkbox" data-g="char-outfit-global" checked />
                    附带原作服装
                  </label>
                  <button class="rdg-btn rdg-btn-sm" data-ga="use-original-char" title="切回当前风格卡片原本自带的角色">↩ 用原图角色</button>
                  <button class="rdg-btn rdg-btn-sm" data-ga="back-to-gallery">← 回风格走廊</button>
                </div>
              </div>
            </div>
            <div class="rdg-grid-scroll">
              <div class="rdg-char-grid" data-g="char-grid"></div>
            </div>
          </div>
        </div>

        <div class="rdg-right">
          <div class="rdg-right-scroll" data-g="inspector">
            <div style="color:#64748b; text-align:center; padding:48px 12px;">正在加载风格走廊...</div>
          </div>
          <div class="rdg-footer">
            <div data-g="footer-msg" class="rdg-toast rdg-hidden"></div>
            <button class="rdg-btn rdg-btn-emerald rdg-hidden" style="width:100%; justify-content:center; padding:8px 10px; font-weight:700;" data-ga="run-batch-queue" data-g="batch-run-btn">🔁 批量提交已选风格到 ComfyUI 队列 (0)</button>
            <div style="display:flex; gap:6px;">
              <button class="rdg-btn rdg-btn-primary" style="flex:1; justify-content:center;" data-ga="apply-canvas" title="0-API 纯离线直接套用当前 1:1 换角母版写入画布">⚡ 一键写入（0-API）</button>
              <button class="rdg-btn" style="justify-content:center; border-color:rgba(192,132,252,0.65); background:rgba(126,34,206,0.28); color:#f5d0fe; font-weight:700; white-space:nowrap;" data-ga="send-to-director" title="将本张走廊画风基因 + 所选角色 + 穿搭送入侧边栏「视觉导演台」，按人设防 OOC 发散重写并加微表情五件套！">🎬 导演发散重写</button>
              <button class="rdg-btn" data-ga="undo-canvas" data-g="undo-btn" title="还原写入前的画布 LoRA、提示词与分辨率" ${hasCanvasUndo() ? "" : "disabled"}>↩ 撤销</button>
            </div>
            <div style="display:flex; gap:6px;">
              <button class="rdg-btn rdg-btn-sm" style="flex:1; justify-content:center;" data-ga="copy-prompt">📋 复制完整提示词（直接丢进编码器）</button>
              <button class="rdg-btn rdg-btn-sm" style="flex:1; justify-content:center; border-color:rgba(52,211,153,0.42); color:#a7f3d0;" data-ga="copy-template" title="复制带明确【替换角色区】标记的模板，粘贴到任意编码器一眼知道改哪里">🧩 复制分区替换模板</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const $g = (sel) => backdrop.querySelector(sel);

  function showFooterToast(msg, isErr = false) {
    const el = $g('[data-g="footer-msg"]');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("err", Boolean(isErr));
    el.classList.remove("rdg-hidden");
  }

  function updateUndoBtn() {
    const btn = $g('[data-g="undo-btn"]');
    if (btn) btn.disabled = !hasCanvasUndo();
  }

  function updateTopFormulaStrip() {
    const strip = $g('[data-g="formula-strip"]');
    const card = getSelectedCard(gState);
    if (!strip) return;
    const styleName = card ? card.title : "未选风格";
    const charLabel = getActiveCharacterLabel(gState);
    strip.innerHTML = `<span style="color:#7dd3fc; font-weight:700;">① ${esc(styleName)}</span> <span style="color:#475569;">×</span> <span style="color:#6ee7b7; font-weight:700;">② ${esc(charLabel)}</span>`;
  }

  const mctx = {
    backdrop,
    $g,
    gState,
    apiGet,
    apiPost,
    apiDelete,
    buildApiUrl,
    showFooterToast,
    updateTopFormulaStrip,
    loadData: null,
  };

  function syncActiveTabUI() {
    const isGal = gState.activeTab === "gallery";
    $g('[data-g="pane-gallery"]')?.classList.toggle("rdg-hidden", !isGal);
    $g('[data-g="pane-characters"]')?.classList.toggle("rdg-hidden", isGal);
    $g('[data-g="search"]')?.classList.toggle("rdg-hidden", !isGal);
    $g('[data-g="col-toggle-btn"]')?.classList.toggle("rdg-hidden", !isGal);
    backdrop.querySelectorAll("[data-gtab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.gtab === gState.activeTab);
    });
    if (!isGal) {
      renderCharacterTab(mctx);
    }
  }

  async function loadData(preferId = "") {
    const [galRes, charRes, outfitRes] = await Promise.all([
      apiGet("/refdirector/gallery/list"),
      gState.builtinItems.length ? Promise.resolve(null) : apiGet("/refdirector/builtin_characters"),
      gState.outfitItems.length ? Promise.resolve(null) : apiGet("/refdirector/outfits"),
    ]);
    if (outfitRes && outfitRes.ok) {
      gState.outfitItems = Array.isArray(outfitRes.items) ? outfitRes.items : [];
      gState.outfitCategories = Array.isArray(outfitRes.categories) ? outfitRes.categories : [];
      gState.vibeThemes = Array.isArray(outfitRes.vibe_themes) ? outfitRes.vibe_themes : [];
    }
    if (galRes && galRes.ok) {
      gState.cards = galRes.cards || [];
      gState.categories = galRes.categories || [];
      gState.builtinCount = galRes.builtin_count || 0;
      gState.userCount = galRes.user_count || 0;
      if (preferId && gState.cards.some((c) => c.id === preferId)) {
        gState.selectedId = preferId;
      } else if (!gState.selectedId || !gState.cards.some((c) => c.id === gState.selectedId)) {
        gState.selectedId = gState.cards[0]?.id || "";
      }
      const gCnt = $g('[data-g="tab-gal-cnt"]');
      if (gCnt) gCnt.textContent = String(gState.cards.length);
      onGalleryCountChanged?.({
        builtin_count: gState.builtinCount,
        user_count: gState.userCount,
        total_count: gState.cards.length,
      });
    }
    if (charRes && charRes.ok) {
      gState.builtinItems = Array.isArray(charRes.items)
        ? charRes.items
        : Array.isArray(charRes.characters)
        ? charRes.characters
        : [];
      gState.builtinFranchises = Array.isArray(charRes.franchises) ? charRes.franchises : [];
      gState.builtinHighCount = Number(
        charRes.high_count ?? gState.builtinItems.filter((x) => (x.fidelity || "high") === "high").length
      );
      gState.builtinMediumCount = Number(
        charRes.medium_count ?? gState.builtinItems.filter((x) => x.fidelity === "medium").length
      );
      const cCnt = $g('[data-g="tab-char-cnt"]');
      if (cCnt) cCnt.textContent = String(gState.builtinItems.length);
    }
    renderCategories(mctx);
    renderGrid(mctx);
    syncActiveTabUI();
    renderInspector(mctx);
  }
  mctx.loadData = loadData;

  function closeModal() {
    document.removeEventListener("keydown", onKeyDown);
    backdrop.remove();
  }

  function onKeyDown(e) {
    if (e.key === "Escape") closeModal();
  }
  document.addEventListener("keydown", onKeyDown);

  backdrop.addEventListener("click", async (e) => {
    if (e.target === backdrop) {
      closeModal();
      return;
    }

    const tabBtn = e.target.closest("[data-gtab]");
    if (tabBtn) {
      gState.activeTab = tabBtn.dataset.gtab;
      syncActiveTabUI();
      return;
    }

    const catBtn = e.target.closest("[data-gcat]");
    if (catBtn) {
      gState.activeCategory = catBtn.dataset.gcat;
      renderCategories(mctx);
      renderGrid(mctx);
      return;
    }

    const fidBtn = e.target.closest("[data-gfid]");
    if (fidBtn) {
      gState.charFidelityFilter = fidBtn.dataset.gfid;
      renderCharacterTab(mctx);
      return;
    }

    const frBtn = e.target.closest("[data-gfr]");
    if (frBtn) {
      gState.charFranchiseFilter = frBtn.dataset.gfr;
      renderCharacterTab(mctx);
      return;
    }

    const charCard = e.target.closest(".rdg-char-card[data-gcharid]");
    if (charCard) {
      gState.charMode = "builtin";
      gState.selectedBuiltinId = charCard.dataset.gcharid;
      renderCharacterTab(mctx);
      renderInspector(mctx);
      const ch = getSelectedBuiltinChar(gState);
      if (ch) {
        showFooterToast(`🎭 已将「${ch.name_zh}」填入右侧【② 角色主体槽位】，点「🚀 一键写入画布」即可 1:1 复刻换角！`);
      }
      return;
    }

    const actEl = e.target.closest("[data-ga]");
    if (actEl) {
      const act = actEl.dataset.ga;
      if (act === "close") {
        closeModal();
        return;
      }
      if (act === "refresh") {
        await loadData(gState.selectedId);
        return;
      }
      if (act === "toggle-only-complete") {
        gState.onlyCompleteLoras = !gState.onlyCompleteLoras;
        renderCategories(mctx);
        renderGrid(mctx);
        return;
      }
      if (act === "toggle-group-lora") {
        gState.groupByLora = !gState.groupByLora;
        renderCategories(mctx);
        renderGrid(mctx);
        return;
      }
      if (act === "toggle-stack") {
        e.stopPropagation();
        const gkey = actEl.dataset.gkey || "";
        if (!gkey) return;
        if (gState.expandedGroupKeys.has(gkey)) {
          gState.expandedGroupKeys.delete(gkey);
        } else {
          gState.expandedGroupKeys.add(gkey);
          const visibleGrp = buildLoraGroups(gState, getFilteredCards(gState)).find((x) => x.key === gkey);
          if (visibleGrp && !visibleGrp.cards.some((item) => item.id === gState.selectedId)) {
            gState.selectedId = visibleGrp.cards[0].id;
            renderInspector(mctx);
          }
        }
        renderGrid(mctx);
        return;
      }
      if (act === "pick-stack-card") {
        e.stopPropagation();
        const cid = actEl.dataset.gid;
        if (!cid) return;
        gState.selectedId = cid;
        renderGrid(mctx);
        renderInspector(mctx);
        return;
      }
      if (act === "batch-toggle-group") {
        e.stopPropagation();
        const gkey = actEl.dataset.gkey || "";
        const visibleGrp = buildLoraGroups(gState, getFilteredCards(gState)).find((x) => x.key === gkey);
        if (!visibleGrp) return;
        const allSelected = visibleGrp.cards.every((item) => gState.batchIds.includes(item.id));
        if (allSelected) {
          const removeSet = new Set(visibleGrp.cards.map((item) => item.id));
          gState.batchIds = gState.batchIds.filter((id) => !removeSet.has(id));
        } else {
          for (const item of visibleGrp.cards) {
            if (!gState.batchIds.includes(item.id)) gState.batchIds.push(item.id);
          }
        }
        const bRun = $g('[data-g="batch-run-btn"]');
        if (bRun) {
          bRun.textContent = `🔁 批量提交已选风格到 ComfyUI 队列 (${gState.batchIds.length})`;
        }
        renderGrid(mctx);
        return;
      }
      if (act === "export-pack") {
        if (!gState.userCount) {
          showFooterToast("个人收藏走廊目前为空，请先用「⭐ 收藏本地图」添加卡片后再导出分享包。", true);
          return;
        }
        const dlUrl = buildApiUrl("/refdirector/gallery/export_pack");
        const a = document.createElement("a");
        a.href = dlUrl;
        a.download = "RefStyle_Corridor_Pack.refstyle.zip";
        document.body.appendChild(a);
        a.click();
        a.remove();
        showFooterToast(`📤 正在下载个人风格走廊分享包（共 ${gState.userCount} 套，纯 WebP + 配方，0 密钥/0 权重）！`);
        return;
      }
      if (act === "import-pack-btn") {
        $g('[data-g="import-pack-file"]')?.click();
        return;
      }
      if (act === "roll-unlimited-outfit") {
        await rollUnlimitedOutfit(mctx, actEl);
        return;
      }
      if (act === "clear-gen-outfit") {
        gState.generatedOutfit = null;
        renderInspector(mctx);
        return;
      }
      if (act === "install-missing-lora") {
        await installMissingLora(mctx, actEl);
        return;
      }
      if (act === "gacha-roll") {
        const pool = getFilteredCards(gState);
        if (!pool.length) {
          showFooterToast("当前筛选分类下没有可抽取的风格卡片。", true);
          return;
        }
        const candidates = pool.length > 1 ? pool.filter((c) => c.id !== gState.selectedId) : pool;
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        gState.activeTab = "gallery";
        gState.selectedId = picked.id;
        syncActiveTabUI();
        renderGrid(mctx);
        renderInspector(mctx);
        const el = backdrop.querySelector(`.rdg-card[data-gid="${CSS.escape(picked.id)}"]`);
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        showFooterToast(`🎲 随机抽中「${picked.title}」×「${getActiveCharacterLabel(gState)}」！点下方「🚀 一键写入画布」即可开跑！`);
        return;
      }
      if (act === "toggle-batch") {
        gState.batchMode = !gState.batchMode;
        if (!gState.batchMode) gState.batchIds = [];
        const bToggle = $g('[data-g="batch-toggle-btn"]');
        if (bToggle) {
          bToggle.textContent = gState.batchMode ? "🔁 退出轮跑" : "🔁 轮跑";
          bToggle.style.borderColor = gState.batchMode ? "#38bdf8" : "";
          bToggle.style.color = gState.batchMode ? "#7dd3fc" : "";
        }
        const bRun = $g('[data-g="batch-run-btn"]');
        if (bRun) {
          bRun.classList.toggle("rdg-hidden", !gState.batchMode);
          bRun.textContent = `🔁 批量提交已选风格到 ComfyUI 队列 (${gState.batchIds.length})`;
        }
        renderGrid(mctx);
        showFooterToast(
          gState.batchMode
            ? "🔁 已进入【队列轮跑模式】：点击左侧多张风格卡片勾选（可先选好角色/换装），再点右下角批量提交 ComfyUI 队列！"
            : "已退出队列轮跑模式。"
        );
        return;
      }
      if (act === "run-batch-queue") {
        if (gState.batchRunning) return;
        const targetCards = gState.batchIds
          .map((cid) => gState.cards.find((c) => c.id === cid))
          .filter(Boolean);
        if (!targetCards.length) {
          showFooterToast("请先点击左侧多张风格卡片勾选要轮跑的风格！", true);
          return;
        }
        if (typeof app?.graphToPrompt !== "function") {
          showFooterToast("当前 ComfyUI 前端不支持 graphToPrompt 批量入队，请逐张点击一键写入。", true);
          return;
        }
        gState.batchRunning = true;
        actEl.disabled = true;
        snapshotCanvasState({ app, findPrimaryPositivePromptWidget, findPrimaryResolutionTarget });
        updateUndoBtn();
        let queuedOk = 0;
        try {
          for (let i = 0; i < targetCards.length; i++) {
            const card = targetCards[i];
            showFooterToast(`🔁 正在提交队列 (${i + 1}/${targetCards.length})：${card.title}...`);
            const loras = ensureCardLoraState(gState, card).filter((l) => l.installed && l.checked);
            const clearOldCharLoras = gState.charMode === "builtin";
            const items = loras.map((l) => ({
              rel_path: l.local_rel_path || l.filename,
              display_name: l.display_name,
              strength_model: Number(l.strength),
              strength_clip: Number(l.strength),
            }));
            applyLorasToCanvas(items, true, clearOldCharLoras, true);
            const finalPrompt = assembleEncoderPrompt(gState, card).trim();
            if (finalPrompt) writePromptToCanvas(finalPrompt);
            const ar = getCardAspect(gState, card);
            const [w, h] = dimsForAspect(ar, gState.arTier);
            applyResolutionToCanvas(w, h);
            const pObj = await app.graphToPrompt();
            const qRes = await apiPost("/prompt", {
              prompt: pObj.output,
              extra_data: { extra_pnginfo: { workflow: pObj.workflow } },
            });
            if (qRes && !qRes.error) queuedOk++;
          }
          showFooterToast(`✅ 批量轮跑已提交 ${queuedOk}/${targetCards.length} 套风格到 ComfyUI 队列（角色已锁定），可在右上角队列查看出图进度！`);
        } catch (err) {
          showFooterToast(`⚠️ 批量入队中断（已提交 ${queuedOk} 套）：${err}`, true);
        } finally {
          gState.batchRunning = false;
          actEl.disabled = false;
        }
        return;
      }
      if (act === "open-char-tab") {
        gState.activeTab = "characters";
        syncActiveTabUI();
        setTimeout(() => $g('[data-g="char-search-input"]')?.focus(), 40);
        return;
      }
      if (act === "back-to-gallery") {
        gState.activeTab = "gallery";
        syncActiveTabUI();
        return;
      }
      if (act === "use-original-char") {
        gState.charMode = "original";
        gState.selectedBuiltinId = "";
        renderCharacterTab(mctx);
        renderInspector(mctx);
        showFooterToast("↩ 已切回当前风格卡的原图自带角色。");
        return;
      }
      if (act === "toggle-collector") {
        gState.collectorOpen = !gState.collectorOpen;
        $g('[data-g="collector"]')?.classList.toggle("rdg-hidden", !gState.collectorOpen);
        return;
      }
      if (act === "cycle-ar") {
        e.stopPropagation();
        const cid = actEl.dataset.gid;
        const card = gState.cards.find((c) => c.id === cid);
        if (!card) return;
        const cur = getCardAspect(gState, card);
        const curIdx = QUICK_AR_CYCLE.indexOf(cur);
        const nextAr = QUICK_AR_CYCLE[(curIdx + 1) % QUICK_AR_CYCLE.length];
        gState.cardArOverride[cid] = nextAr;
        renderGrid(mctx);
        if (gState.selectedId === cid) renderInspector(mctx);
        return;
      }
      if (act === "set-ar") {
        const card = getSelectedCard(gState);
        if (!card) return;
        gState.cardArOverride[card.id] = actEl.dataset.ar;
        renderGrid(mctx);
        renderInspector(mctx);
        return;
      }
      if (act === "toggle-tier") {
        gState.arTier = gState.arTier === "1.5k" ? "1k" : "1.5k";
        renderInspector(mctx);
        return;
      }
      if (act === "col-save") {
        await saveCollectedCard(mctx, actEl);
        return;
      }
      if (act === "delete-user") {
        const cid = actEl.dataset.gid;
        if (!cid) return;
        const res = await apiDelete(`/refdirector/gallery/user/${encodeURIComponent(cid)}`);
        if (res && res.ok) {
          await loadData("");
          showFooterToast("🗑️ 已从个人走廊移除该收藏卡片。");
        } else {
          showFooterToast(`❌ 删除失败：${res?.error || "未知错误"}`, true);
        }
        return;
      }
      if (act === "apply-canvas") {
        const card = getSelectedCard(gState);
        if (!card) return;
        snapshotCanvasState({ app, findPrimaryPositivePromptWidget, findPrimaryResolutionTarget });
        updateUndoBtn();

        const msgs = [];
        let allOk = true;
        const loras = ensureCardLoraState(gState, card).filter((l) => l.installed && l.checked);
        const missingCnt = ensureCardLoraState(gState, card).filter((l) => !l.installed).length;
        const clearOldCharLoras = gState.charMode === "builtin";
        const items = loras.map((l) => ({
          rel_path: l.local_rel_path || l.filename,
          display_name: l.display_name,
          strength_model: Number(l.strength),
          strength_clip: Number(l.strength),
        }));
        const lr = applyLorasToCanvas(items, true, clearOldCharLoras, true);
        if (loras.length > 0) {
          msgs.push(
            lr.message +
              (clearOldCharLoras ? "（已自动关闭旧角色 LoRA 防双人/串戏）" : "") +
              (missingCnt > 0 ? `（已安全跳过 ${missingCnt} 款未安装 LoRA）` : "")
          );
          if (!lr.ok) allOk = false;
        } else {
          const cleanHint = lr.ok
            ? clearOldCharLoras
              ? "（已自动关闭旧风格与旧角色 LoRA 防串戏）"
              : "（已自动关闭旧风格 LoRA 防串味）"
            : "";
          msgs.push(
            (missingCnt > 0
              ? `ℹ️ 本机暂未安装该卡的 ${missingCnt} 款风格 LoRA，已改用三段式纯画风提示词写入`
              : "🎨 该卡为纯提示词画风配方，已跳过 LoRA 堆叠") + cleanHint
          );
        }

        const finalPrompt = assembleEncoderPrompt(gState, card).trim();
        if (finalPrompt) {
          const pr = writePromptToCanvas(finalPrompt);
          msgs.push(pr.message);
          if (!pr.ok) allOk = false;
        }

        const ar = getCardAspect(gState, card);
        const [w, h] = dimsForAspect(ar, gState.arTier);
        const rr = applyResolutionToCanvas(w, h);
        if (rr.ok) {
          msgs.push(rr.message);
        }

        onAppliedToSidebar?.({ card, prompt: finalPrompt, width: w, height: h, arId: ar });
        showFooterToast(msgs.join("\n"), !allOk);
        return;
      }
      if (act === "undo-canvas") {
        const ur = restoreCanvasSnapshot({
          app,
          setNodeWidgetVal,
          onPromptRestored: (txt) => onUndoApplied?.({ prompt: txt }),
          onResolutionRestored: (w, h) => onUndoApplied?.({ width: w, height: h }),
        });
        updateUndoBtn();
        showFooterToast(ur.message, !ur.ok);
        return;
      }
      if (act === "copy-prompt") {
        const card = getSelectedCard(gState);
        const txt = assembleEncoderPrompt(gState, card).trim();
        if (!txt) return;
        try {
          await navigator.clipboard.writeText(txt);
          showFooterToast("📋 已复制完整三段拼接提示词（可直接粘贴进正面提示词编码器）！");
        } catch {
          showFooterToast("复制失败，请手动全选复制。", true);
        }
        return;
      }
      if (act === "send-to-director") {
        const card = getSelectedCard(gState);
        if (!card) return;
        const selChar = gState.builtinItems.find((c) => c.id === gState.selectedBuiltinId) || null;
        const selOutfit = (gState.outfitItems || []).find((o) => o.id === gState.selectedOutfitId) || null;
        const ar = getCardAspect(gState, card);
        const [w, h] = dimsForAspect(ar, gState.arTier);
        const loras = ensureCardLoraState(gState, card).map((l) => ({
          rel_path: l.local_rel_path || l.filename,
          filename: l.filename,
          display_name: l.display_name,
          strength_model: Number(l.strength),
          strength_clip: Number(l.strength),
          installed: Boolean(l.installed),
          checked: Boolean(l.installed && l.checked),
          triggers: l.triggers || [],
        }));
        onSendToDirector?.({
          card,
          loras,
          character: selChar,
          includeOutfit: gState.builtinKeepOutfit,
          outfitPrompt: gState.generatedOutfit?.prompt_en || selOutfit?.prompt_en || "",
          outfitTitle: gState.generatedOutfit?.title_zh || selOutfit?.name_zh || "",
          width: w,
          height: h,
          arId: ar,
        });
        closeModal();
        return;
      }
      if (act === "copy-template") {
        const card = getSelectedCard(gState);
        const txt = assembleAnnotatedTemplate(gState, card).trim();
        if (!txt) return;
        try {
          await navigator.clipboard.writeText(txt);
          showFooterToast("🧩 已复制带【② 角色替换区】标注的分段模板，以后改角色一眼定位！");
        } catch {
          showFooterToast("复制失败，请手动复制。", true);
        }
        return;
      }
    }

    const dropEl = e.target.closest('[data-g="col-drop"]');
    if (dropEl) {
      dropEl.querySelector('[data-g="col-file"]')?.click();
      return;
    }

    const subOrSib = e.target.closest(".rdg-subcard[data-gid], .rdg-sib-item[data-gid]");
    if (subOrSib) {
      const cid = subOrSib.dataset.gid;
      gState.selectedId = cid;
      if (gState.batchMode && subOrSib.classList.contains("rdg-subcard")) {
        const pos = gState.batchIds.indexOf(cid);
        if (pos >= 0) gState.batchIds.splice(pos, 1);
        else gState.batchIds.push(cid);
        const bRun = $g('[data-g="batch-run-btn"]');
        if (bRun) {
          bRun.textContent = `🔁 批量提交已选风格到 ComfyUI 队列 (${gState.batchIds.length})`;
        }
      }
      renderGrid(mctx);
      renderInspector(mctx);
      return;
    }

    const cardEl = e.target.closest(".rdg-card[data-gid]");
    if (cardEl) {
      const cid = cardEl.dataset.gid;
      const isMultiCard = cardEl.dataset.gmulti === "1";
      const gkey = cardEl.dataset.gkey || "";
      const wasSelected = gState.selectedId === cid;
      gState.selectedId = cid;
      if (gState.batchMode) {
        const pos = gState.batchIds.indexOf(cid);
        if (pos >= 0) gState.batchIds.splice(pos, 1);
        else gState.batchIds.push(cid);
        const bRun = $g('[data-g="batch-run-btn"]');
        if (bRun) {
          bRun.textContent = `🔁 批量提交已选风格到 ComfyUI 队列 (${gState.batchIds.length})`;
        }
      } else if (isMultiCard && wasSelected && gkey) {
        if (gState.expandedGroupKeys.has(gkey)) {
          gState.expandedGroupKeys.delete(gkey);
        } else {
          gState.expandedGroupKeys.add(gkey);
        }
      }
      renderGrid(mctx);
      renderInspector(mctx);
    }
  });

  backdrop.addEventListener("input", (e) => {
    const t = e.target;
    if (t.matches('[data-g="search"]')) {
      gState.search = t.value;
      renderGrid(mctx);
      return;
    }
    if (t.matches('[data-g="char-search-input"]')) {
      gState.charSearch = t.value;
      renderCharacterTab(mctx);
      return;
    }
    if (t.matches('[data-g="block1-triggers"]')) {
      const card = getSelectedCard(gState);
      if (card) gState.cardTriggersOverride[card.id] = t.value;
      updateLiveEncoderPreviewOnly(mctx);
      return;
    }
    if (t.matches('[data-g="block2-char"]')) {
      gState.charMode = "custom";
      gState.selectedBuiltinId = "";
      gState.customCharText = t.value;
      updateTopFormulaStrip();
      updateLiveEncoderPreviewOnly(mctx);
      return;
    }
    if (t.matches('[data-g="block3-scene"]')) {
      const card = getSelectedCard(gState);
      if (card) gState.cardSceneOverride[card.id] = t.value;
      updateLiveEncoderPreviewOnly(mctx);
      return;
    }
    if (t.matches("[data-glora-str]")) {
      const card = getSelectedCard(gState);
      if (!card) return;
      const idx = Number(t.dataset.gloraStr);
      const loras = ensureCardLoraState(gState, card);
      if (loras[idx]) {
        loras[idx].strength = Number(t.value);
        const num = $g(`[data-glora-num="${idx}"]`);
        if (num) num.textContent = Number(t.value).toFixed(2);
      }
      return;
    }
  });

  backdrop.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.matches('[data-g="col-file"]')) {
      await handleCollectorFile(mctx, t.files?.[0]);
      return;
    }
    if (t.matches('[data-g="col-strip-char"]')) {
      await runCollectorPreviewParse(mctx);
      return;
    }
    if (t.matches("[data-glora-chk]")) {
      const card = getSelectedCard(gState);
      if (!card) return;
      const idx = Number(t.dataset.gloraChk);
      const loras = ensureCardLoraState(gState, card);
      if (loras[idx]) loras[idx].checked = Boolean(t.checked);
      return;
    }
    if (t.matches('[data-g="vibe-theme-select"]')) {
      gState.selectedVibeId = String(t.value || "daily");
      return;
    }
    if (t.matches('[data-g="import-pack-file"]')) {
      const f = t.files?.[0];
      t.value = "";
      if (!f) return;
      try {
        const buf = await f.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        const res = await apiPost("/refdirector/gallery/import_pack", { pack_b64: btoa(bin) });
        if (res?.ok) {
          gState.activeCategory = "⭐ 我的收藏";
          await loadData("");
          showFooterToast(res.message || "📦 导入走廊分享包成功！");
        } else {
          showFooterToast(`❌ 导入失败：${res?.error || "未知错误"}`, true);
        }
      } catch (err) {
        showFooterToast(`❌ 读取分享包异常：${err}`, true);
      }
      return;
    }
    if (t.matches('[data-g="outfit-select"]')) {
      gState.selectedOutfitId = String(t.value || "");
      if (gState.selectedOutfitId) gState.generatedOutfit = null;
      if (gState.selectedOutfitId && gState.charMode === "builtin") {
        gState.builtinKeepOutfit = false;
        const gChk = $g('[data-g="char-outfit-global"]');
        const rChk = $g('[data-g="char-outfit-right"]');
        if (gChk) gChk.checked = false;
        if (rChk) rChk.checked = false;
      }
      renderInspector(mctx);
      const chosen = getSelectedOutfit(gState);
      if (chosen) {
        showFooterToast(`👗 已套用换装「${chosen.name_zh}」（已自动取消原作服装防串色）！`);
      }
      return;
    }
    if (t.matches('[data-g="strip-foreign-weapons"]')) {
      gState.stripForeignWeapons = Boolean(t.checked);
      updateLiveEncoderPreviewOnly(mctx);
      return;
    }
    if (t.matches('[data-g="char-outfit-global"]') || t.matches('[data-g="char-outfit-right"]')) {
      gState.builtinKeepOutfit = Boolean(t.checked);
      const gChk = $g('[data-g="char-outfit-global"]');
      const rChk = $g('[data-g="char-outfit-right"]');
      if (gChk) gChk.checked = gState.builtinKeepOutfit;
      if (rChk) rChk.checked = gState.builtinKeepOutfit;
      renderInspector(mctx);
      return;
    }
  });

  backdrop.addEventListener("dragover", (e) => {
    const drop = e.target.closest('[data-g="col-drop"]');
    if (!drop) return;
    e.preventDefault();
    e.stopPropagation();
    drop.classList.add("dragover");
  });
  backdrop.addEventListener("dragleave", (e) => {
    const drop = e.target.closest('[data-g="col-drop"]');
    if (drop) drop.classList.remove("dragover");
  });
  backdrop.addEventListener("drop", async (e) => {
    const drop = e.target.closest('[data-g="col-drop"]');
    if (!drop) return;
    e.preventDefault();
    e.stopPropagation();
    drop.classList.remove("dragover");
    const file = e.dataTransfer?.files?.[0];
    if (file) await handleCollectorFile(mctx, file);
  });

  await loadData();
}
