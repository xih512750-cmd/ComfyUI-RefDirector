/**
 * ComfyUI-RefDirector — Modal Tab 1: Style Gallery Corridor & Local PNG Collector (modal layer)
 * Pure native ES Module (zero side effects on import).
 */

import {
  buildLoraGroups,
  esc,
  getArOrientationInfo,
  getCardAspect,
  getFilteredCards,
  normalizeThumbUrl,
} from "./modal_state.js";

export function renderCategories(mctx) {
  const { $g, gState } = mctx;
  const bar = $g('[data-g="catbar"]');
  if (!bar) return;
  const catCounts = new Map();
  for (const c of gState.cards) {
    catCounts.set(c.category, (catCounts.get(c.category) || 0) + 1);
  }
  const pills = [
    { id: "全部", label: `全部 (${gState.cards.length})` },
    { id: "⭐ 我的收藏", label: `⭐ 我的收藏 (${gState.userCount})` },
    ...gState.categories.map((cat) => ({ id: cat, label: `${cat} (${catCounts.get(cat) || 0})` })),
  ];
  const readyCnt = gState.cards.filter((c) => c.total_lora_count === 0 || c.installed_lora_count >= c.total_lora_count).length;
  const totalGroupsCnt = buildLoraGroups(gState, gState.cards).length;
  bar.innerHTML =
    pills
      .map(
        (p) =>
          `<button class="rdg-cat ${gState.activeCategory === p.id ? "active" : ""}" data-gcat="${esc(p.id)}">${esc(p.label)}</button>`
      )
      .join("") +
    `<button class="rdg-cat ${gState.groupByLora ? "active" : ""}" style="margin-left:auto;" data-ga="toggle-group-lora" title="将 LoRA 配方相同的多张参考图合并为一张卡片，点卡片右下角即可折叠/展开查看全部参考图（抽卡与轮跑照常包含全部原图）">📚 合并同 LoRA (${totalGroupsCnt}组/${gState.cards.length}图)</button>` +
    `<button class="rdg-cat ${gState.onlyCompleteLoras ? "active-green" : ""}" data-ga="toggle-only-complete" title="只显示本机 LoRA 已全部齐套（可直接 100% 复刻）的风格卡">✅ 仅看已齐套 (${readyCnt})</button>`;

  const colCat = $g('[data-g="col-cat"]');
  if (colCat && !colCat.options.length) {
    colCat.innerHTML = gState.categories.map((cat) => `<option value="${esc(cat)}">${esc(cat)}</option>`).join("");
  }
}

export function renderFlatCardHtml(mctx, c) {
  const { gState, buildApiUrl } = mctx;
  const ar = getCardAspect(gState, c);
  const arInfo = getArOrientationInfo(ar);
  const isSel = c.id === gState.selectedId;
  const instCls = c.total_lora_count > 0 && c.installed_lora_count === c.total_lora_count ? "ok" : "";
  const loraBadge =
    c.total_lora_count > 0
      ? `<span class="rdg-mini-badge ${instCls}" title="本机已安装风格 LoRA 数">LoRA ${c.installed_lora_count}/${c.total_lora_count}</span>`
      : `<span class="rdg-mini-badge">纯词</span>`;
  const userBadge = c.scope === "user" ? `<span class="rdg-mini-badge user">⭐</span>` : "";
  const batchIdx = gState.batchIds.indexOf(c.id);
  const batchBadge =
    gState.batchMode && batchIdx >= 0
      ? `<span class="rdg-mini-badge" style="background:rgba(14,165,233,0.92); color:#fff; border-color:#38bdf8; font-weight:700;">✓${batchIdx + 1}</span>`
      : "";
  const thumbUrl = normalizeThumbUrl(buildApiUrl, c.thumb_url);
  return `
    <div class="rdg-card ${isSel ? "selected" : ""}" style="${gState.batchMode && batchIdx >= 0 ? "box-shadow:0 0 0 2px #38bdf8;" : ""}" data-gid="${esc(c.id)}">
      <div class="rdg-card-imgwrap">
        <span class="rdg-ar-chip ${arInfo.cls}" data-ga="cycle-ar" data-gid="${esc(c.id)}" title="点击循环切换 竖 → 横 → 方 画幅">${esc(arInfo.label)}</span>
        <div class="rdg-card-top-right">${batchBadge}${userBadge}${loraBadge}</div>
        <img src="${esc(thumbUrl)}" alt="${esc(c.title)}" loading="lazy" />
      </div>
      <div class="rdg-card-meta">
        <div class="rdg-card-title">${esc(c.title)}</div>
        <div class="rdg-card-sub">${esc(c.summary)}</div>
      </div>
    </div>
  `;
}

export function renderGrid(mctx) {
  const { $g, gState, buildApiUrl } = mctx;
  const grid = $g('[data-g="grid"]');
  if (!grid) return;
  const list = getFilteredCards(gState);
  if (!list.length) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:54px 16px; color:#64748b;">
      ${gState.activeCategory === "⭐ 我的收藏" ? "还没有个人收藏卡片～点上方「⭐ 收藏本地图」拖入一张 ComfyUI 成图即可收录！" : "没有匹配的风格卡片，试试清空搜索词。"}
    </div>`;
    return;
  }
  if (!gState.groupByLora) {
    grid.innerHTML = list.map((c) => renderFlatCardHtml(mctx, c)).join("");
    return;
  }

  const groups = buildLoraGroups(gState, list);
  grid.innerHTML = groups
    .map((g) => {
      if (!g.isMulti) {
        return renderFlatCardHtml(mctx, g.activeCard);
      }
      const c = g.activeCard;
      const isOpen = gState.expandedGroupKeys.has(g.key);
      const ar = getCardAspect(gState, c);
      const arInfo = getArOrientationInfo(ar);
      const isGroupSel = g.cards.some((item) => item.id === gState.selectedId);
      const instCls = c.total_lora_count > 0 && c.installed_lora_count === c.total_lora_count ? "ok" : "";
      const loraBadge =
        c.total_lora_count > 0
          ? `<span class="rdg-mini-badge ${instCls}" title="该合集共用同一套风格 LoRA 配方">LoRA ${c.installed_lora_count}/${c.total_lora_count}</span>`
          : `<span class="rdg-mini-badge">纯词</span>`;
      const groupBatchCnt = gState.batchMode
        ? g.cards.filter((item) => gState.batchIds.includes(item.id)).length
        : 0;
      const batchBadge =
        gState.batchMode && groupBatchCnt > 0
          ? `<span class="rdg-mini-badge" style="background:rgba(14,165,233,0.92); color:#fff; border-color:#38bdf8; font-weight:700;">✓${groupBatchCnt}/${g.cards.length}</span>`
          : "";
      const thumbUrl = normalizeThumbUrl(buildApiUrl, c.thumb_url);

      const previewMax = 4;
      const miniThumbsHtml = g.cards
        .slice(0, previewMax)
        .map((item) => {
          const mUrl = normalizeThumbUrl(buildApiUrl, item.thumb_url);
          const mActive = item.id === gState.selectedId;
          return `<button type="button" class="rdg-stack-thumb ${mActive ? "active" : ""}" data-ga="pick-stack-card" data-gid="${esc(item.id)}" title="直接切换：${esc(item.title)}"><img src="${esc(mUrl)}" alt="${esc(item.title)}" loading="lazy" /></button>`;
        })
        .join("");
      const moreCount = g.cards.length - previewMax;
      const moreBtnHtml =
        moreCount > 0
          ? `<button type="button" class="rdg-stack-more" data-ga="toggle-stack" data-gkey="${esc(g.key)}" title="展开查看全部 ${g.cards.length} 张参考图">${isOpen ? "收起" : `+${moreCount}`}</button>`
          : `<button type="button" class="rdg-stack-more" data-ga="toggle-stack" data-gkey="${esc(g.key)}" title="展开/折叠合集">${isOpen ? "收起" : "展开"}</button>`;

      const mainCardHtml = `
        <div class="rdg-card rdg-stacked ${isGroupSel ? "selected" : ""} ${isOpen ? "rdg-expanded" : ""}" style="${gState.batchMode && groupBatchCnt > 0 ? "box-shadow:0 0 0 2px #38bdf8;" : ""}" data-gid="${esc(c.id)}" data-gkey="${esc(g.key)}" data-gmulti="1">
          <div class="rdg-card-imgwrap">
            <span class="rdg-ar-chip ${arInfo.cls}" data-ga="cycle-ar" data-gid="${esc(c.id)}" title="点击循环切换 竖 → 横 → 方 画幅">${esc(arInfo.label)}</span>
            <div class="rdg-card-top-right">${batchBadge}${loraBadge}</div>
            <button type="button" class="rdg-stack-pill ${isOpen ? "open" : ""}" data-ga="toggle-stack" data-gkey="${esc(g.key)}" title="共用同一套 LoRA 的 ${g.cards.length} 张参考图，点击展开/折叠查看全部">📚 ${g.cards.length} 张参考图 ${isOpen ? "▾" : "▸"}</button>
            <img src="${esc(thumbUrl)}" alt="${esc(c.title)}" loading="lazy" />
          </div>
          <div class="rdg-card-meta">
            <div class="rdg-card-title">${esc(c.title)}</div>
            <div class="rdg-card-sub">${esc(c.summary)}</div>
            <div class="rdg-stack-thumbs">${miniThumbsHtml}${moreBtnHtml}</div>
          </div>
        </div>
      `;

      if (!isOpen) return mainCardHtml;

      const loraChipsHtml = g.loraNames
        .slice(0, 6)
        .map((nm) => `<span class="rdg-drawer-chip" title="${esc(nm)}">${esc(nm)}</span>`)
        .join("");
      const extraLoras =
        g.loraNames.length > 6 ? `<span class="rdg-drawer-chip">+${g.loraNames.length - 6}</span>` : "";

      const subCardsHtml = g.cards
        .map((item) => {
          const subAr = getCardAspect(gState, item);
          const subArInfo = getArOrientationInfo(subAr);
          const subSel = item.id === gState.selectedId;
          const subUser = item.scope === "user" ? `<span class="rdg-mini-badge user">⭐</span>` : "";
          const subBatchIdx = gState.batchIds.indexOf(item.id);
          const subBatchBadge =
            gState.batchMode && subBatchIdx >= 0
              ? `<span class="rdg-mini-badge" style="background:rgba(14,165,233,0.92); color:#fff; border-color:#38bdf8; font-weight:700;">✓${subBatchIdx + 1}</span>`
              : "";
          const subThumb = normalizeThumbUrl(buildApiUrl, item.thumb_url);
          return `
            <div class="rdg-subcard ${subSel ? "selected" : ""}" style="${gState.batchMode && subBatchIdx >= 0 ? "box-shadow:0 0 0 2px #38bdf8;" : ""}" data-gid="${esc(item.id)}">
              <div class="rdg-subcard-img">
                <span class="rdg-ar-chip ${subArInfo.cls}" data-ga="cycle-ar" data-gid="${esc(item.id)}" title="点击循环切换画幅">${esc(subArInfo.label)}</span>
                <div class="rdg-card-top-right">${subBatchBadge}${subUser}</div>
                <img src="${esc(subThumb)}" alt="${esc(item.title)}" loading="lazy" />
              </div>
              <div class="rdg-subcard-meta">
                <div class="rdg-subcard-title">${esc(item.title)}</div>
                <div class="rdg-subcard-sub">${esc(item.summary)}</div>
              </div>
            </div>
          `;
        })
        .join("");

      const batchGroupBtnHtml = gState.batchMode
        ? `<button type="button" class="rdg-btn rdg-btn-sm" data-ga="batch-toggle-group" data-gkey="${esc(g.key)}">${groupBatchCnt === g.cards.length ? "取消全选本组" : "✓ 全选本组"}</button>`
        : "";

      const drawerHtml = `
        <div class="rdg-stack-drawer" data-gdrawer="${esc(g.key)}">
          <div class="rdg-drawer-head">
            <div class="rdg-drawer-title">
              <span>📚 同 LoRA 配方参考图合集（共 ${g.cards.length} 张 · 点击切换构图与提示词）</span>
              <div class="rdg-drawer-loras">${loraChipsHtml}${extraLoras}</div>
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
              ${batchGroupBtnHtml}
              <button type="button" class="rdg-btn rdg-btn-sm" data-ga="toggle-stack" data-gkey="${esc(g.key)}">▴ 折叠收起</button>
            </div>
          </div>
          <div class="rdg-stack-subgrid">${subCardsHtml}</div>
        </div>
      `;

      return mainCardHtml + drawerHtml;
    })
    .join("");
}

export async function runCollectorPreviewParse(mctx) {
  const { $g, gState, apiPost } = mctx;
  if (!gState.colImgB64) return;
  const statusEl = $g('[data-g="col-meta-status"]');
  if (statusEl) statusEl.textContent = "⏳ 正在解析 PNG 元数据...";
  const stripChar = Boolean($g('[data-g="col-strip-char"]')?.checked ?? true);
  const res = await apiPost("/refdirector/gallery/parse_preview", {
    image_b64: gState.colImgB64,
    strip_character_loras: stripChar,
  });
  if (!res || !res.ok) {
    if (statusEl) statusEl.textContent = `⚠️ ${res?.error || "解析失败"}`;
    return;
  }
  gState.colParsed = res;
  if (statusEl) {
    const srcLabel =
      res.meta_source === "comfyui_png"
        ? `✅ ComfyUI 元数据 (${res.natural_width}×${res.natural_height} · ${res.loras.length} 款风格 LoRA)`
        : res.meta_source === "a1111_parameters"
        ? `✅ A1111 参数 (${res.loras.length} 款 LoRA)`
        : `ℹ️ 无内嵌元数据 (${res.natural_width}×${res.natural_height} · 可手填提示词收藏)`;
    statusEl.textContent = srcLabel;
  }
  const pBox = $g('[data-g="col-prompt"]');
  if (pBox && res.prompt) pBox.value = res.prompt;
  const lp = $g('[data-g="col-loras-preview"]');
  if (lp) {
    lp.textContent = res.loras.length
      ? "已提取 LoRA：" + res.loras.map((x) => `${x.display_name}(${x.strength})`).join(" + ")
      : "未检测到风格 LoRA（将保存为纯视觉/提示词参考卡）";
  }
}

export async function handleCollectorFile(mctx, file) {
  if (!file) return;
  const { $g, gState } = mctx;
  const reader = new FileReader();
  reader.onload = async () => {
    gState.colImgB64 = String(reader.result || "");
    const drop = $g('[data-g="col-drop"]');
    if (drop) {
      drop.innerHTML = `<img src="${esc(gState.colImgB64)}" alt="preview" /><input type="file" accept="image/png,image/jpeg,image/webp" class="rdg-hidden" data-g="col-file" />`;
    }
    await runCollectorPreviewParse(mctx);
  };
  reader.readAsDataURL(file);
}

export async function saveCollectedCard(mctx, actEl) {
  const { $g, gState, apiPost, showFooterToast, loadData } = mctx;
  if (!gState.colImgB64) {
    showFooterToast("请先拖入或选择一张本地图片！", true);
    return;
  }
  actEl.disabled = true;
  try {
    const res = await apiPost("/refdirector/gallery/add", {
      image_b64: gState.colImgB64,
      title: ($g('[data-g="col-title"]')?.value || "").trim(),
      category: $g('[data-g="col-cat"]')?.value || gState.categories[0] || "电影光影与胶片",
      summary: ($g('[data-g="col-summary"]')?.value || "").trim(),
      strip_character_loras: Boolean($g('[data-g="col-strip-char"]')?.checked ?? true),
      custom_prompt: ($g('[data-g="col-prompt"]')?.value || "").trim(),
    });
    if (res && res.ok && res.card) {
      gState.collectorOpen = false;
      gState.colImgB64 = "";
      gState.colParsed = null;
      $g('[data-g="collector"]')?.classList.add("rdg-hidden");
      const tIn = $g('[data-g="col-title"]');
      if (tIn) tIn.value = "";
      const sIn = $g('[data-g="col-summary"]');
      if (sIn) sIn.value = "";
      const pIn = $g('[data-g="col-prompt"]');
      if (pIn) pIn.value = "";
      const drop = $g('[data-g="col-drop"]');
      if (drop) {
        drop.innerHTML = `<span>🖼️ 拖入 / 点击选择<br/>ComfyUI PNG 成图<br/><span style="font-size:10.5px; color:#64748b;">自动提取 LoRA、权重与提示词</span></span><input type="file" accept="image/png,image/jpeg,image/webp" class="rdg-hidden" data-g="col-file" />`;
      }
      gState.activeCategory = "⭐ 我的收藏";
      await loadData(res.card.id);
      showFooterToast(`⭐ 已收藏「${res.card.title}」进个人风格走廊！`);
    } else {
      showFooterToast(`❌ 收藏失败：${res?.error || "未知错误"}`, true);
    }
  } catch (err) {
    showFooterToast(`❌ 收藏异常：${err}`, true);
  } finally {
    actEl.disabled = false;
  }
}
