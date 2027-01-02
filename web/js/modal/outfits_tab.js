/**
 * ComfyUI-RefDirector — Modal Right Inspector, 3-Block Planner, Outfit Gacha & Missing LoRA Installer (modal layer)
 * Pure native ES Module (zero side effects on import).
 */

import {
  buildCharSwapSoloLock,
  characterExplicitlyWantsWeapon,
  dimsForAspect,
  ensureCardLoraState,
  esc,
  getActiveCharacterLabel,
  getBlock1Triggers,
  getBlock2Character,
  getBlock3ScenePose,
  getCardAspect,
  getCssAspectRatio,
  getSelectedBuiltinChar,
  getSelectedCard,
  getSiblingCardsForRecipe,
  normalizeThumbUrl,
  sanitizeSceneForCharSwap,
} from "./modal_state.js";

export function updateLiveEncoderPreviewOnly(mctx) {
  const { $g, gState } = mctx;
  const card = getSelectedCard(gState);
  if (!card) return;
  const prevEl = $g('[data-g="encoder-preview"]');
  if (!prevEl) return;
  const b1 = getBlock1Triggers(gState, card).trim();
  const b2 = getBlock2Character(gState, card).trim();
  const soloLock = buildCharSwapSoloLock(gState, card);
  const rawB3 = getBlock3ScenePose(gState, card).trim();
  const doStripWeapons = gState.charMode !== "original" && gState.stripForeignWeapons && !characterExplicitlyWantsWeapon(b2);
  const b3 = (soloLock || doStripWeapons) ? sanitizeSceneForCharSwap(rawB3, Boolean(soloLock), doStripWeapons) : rawB3;
  const chunks = [];
  if (b1) chunks.push(`<span class="rdg-enc-t1" title="① 画风触发词（最前）">${esc(b1)}</span>`);
  if (b2) chunks.push(`<span class="rdg-enc-t2" title="② 👤 你的角色替换槽位">${esc(b2)}</span>`);
  if (soloLock)
    chunks.push(
      `<span style="color:#5eead4; background:rgba(20,184,166,0.12); padding:1px 4px; border-radius:4px;" title="🔒 单主体防双人锁定（换角自动注入）">${esc(soloLock)}</span>`
    );
  if (b3) chunks.push(`<span class="rdg-enc-t3" title="③ 🎬 1:1 原图动作·构图·光影·场景（已去原角色）">${esc(b3)}</span>`);
  prevEl.innerHTML = chunks.join('<span style="color:#475569;">, </span>');
}

export function renderInspector(mctx) {
  const { $g, gState, buildApiUrl, updateTopFormulaStrip } = mctx;
  const box = $g('[data-g="inspector"]');
  if (!box) return;
  const card = getSelectedCard(gState);
  updateTopFormulaStrip();
  if (!card) {
    box.innerHTML = `<div style="color:#64748b; text-align:center; padding:48px 12px;">请先在左侧选择一张风格卡片</div>`;
    return;
  }

  const ar = getCardAspect(gState, card);
  const [w, h] = dimsForAspect(ar, gState.arTier);
  const loras = ensureCardLoraState(gState, card);
  const thumbUrl = normalizeThumbUrl(buildApiUrl, card.thumb_url);
  const siblings = getSiblingCardsForRecipe(gState, card);
  const sibIdx = Math.max(0, siblings.findIndex((x) => x.id === card.id));
  const siblingsHtml =
    siblings.length >= 2
      ? `
    <details class="rdg-siblings-box" open>
      <summary>
        <span>📚 同 LoRA 配方参考图（共 ${siblings.length} 张 · 第 ${sibIdx + 1}/${siblings.length} 张）</span>
        <span style="font-size:10px; color:#94a3b8; font-weight:500;">点击折叠 / 切换构图</span>
      </summary>
      <div class="rdg-siblings-strip">
        ${siblings
          .map((item) => {
            const sUrl = normalizeThumbUrl(buildApiUrl, item.thumb_url);
            const sSel = item.id === card.id;
            return `
              <button type="button" class="rdg-sib-item ${sSel ? "selected" : ""}" data-gid="${esc(item.id)}" title="${esc(item.title)} — ${esc(item.summary || "")}">
                <img src="${esc(sUrl)}" alt="${esc(item.title)}" loading="lazy" />
                <span class="rdg-sib-title">${esc(item.title)}</span>
              </button>
            `;
          })
          .join("")}
      </div>
    </details>
    `
      : "";

  const b1 = getBlock1Triggers(gState, card);
  const b2 = getBlock2Character(gState, card);
  const b3 = getBlock3ScenePose(gState, card);
  const charLabel = getActiveCharacterLabel(gState);

  const loraRowsHtml = loras.length
    ? loras
        .map((l, idx) => {
          const cUrl = `https://civitai.com/search/models?query=${encodeURIComponent(l.display_name || l.filename)}`;
          return `
            <div class="rdg-lora-row ${l.installed ? "" : "missing"}">
              <input type="checkbox" data-glora-chk="${idx}" ${l.checked ? "checked" : ""} ${l.installed ? "" : "disabled"} />
              <span style="font-size:10px;">${l.installed ? "🟢" : "⚪"}</span>
              <span class="rdg-lora-name" title="${esc(l.filename)}">${esc(l.display_name)}</span>
              ${
                l.installed
                  ? `<input type="range" min="0.05" max="1.25" step="0.05" value="${l.strength}" data-glora-str="${idx}" style="width:66px; accent-color:#38bdf8;" />
                     <span class="rdg-num" data-glora-num="${idx}">${Number(l.strength).toFixed(2)}</span>`
                  : `<button type="button" class="rdg-btn rdg-btn-sm rdg-btn-emerald" style="padding:2px 6px; font-size:10.5px;" data-ga="install-missing-lora" data-lfn="${esc(l.filename)}" data-ldisp="${esc(l.display_name)}" data-lbm="${esc(card.base_model || "krea2")}" title="自动在 C 站搜索并一键下载安装这款缺失的风格 LoRA">⬇️ 一键补齐</button>
                     <a href="${esc(cUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:10px; color:#93c5fd; text-decoration:none; white-space:nowrap;">搜 ↗</a>`
              }
            </div>
          `;
        })
        .join("")
    : `<div style="font-size:11.5px; color:#94a3b8;">该卡无绑定 LoRA，仅写入三段式提示词与画幅。</div>`;

  const arChoices = ["2:3", "3:4", "9:16", "1:1", "4:3", "3:2", "16:9"];
  const arBtnsHtml = arChoices
    .map(
      (id) =>
        `<button class="rdg-cat ${ar === id ? "active" : ""}" style="padding:2px 7px; font-size:10.5px;" data-ga="set-ar" data-ar="${id}">${id}</button>`
    )
    .join("");

  const delBtnHtml =
    card.scope === "user"
      ? `<button class="rdg-btn rdg-btn-sm" style="color:#fda4af; border-color:#7f1d1d;" data-ga="delete-user" data-gid="${esc(card.id)}">🗑️ 删收藏</button>`
      : "";

  box.innerHTML = `
    <div class="rdg-preview-row">
      <div class="rdg-preview-stage">
        <div class="rdg-preview-frame" style="aspect-ratio:${getCssAspectRatio(ar)};">
          <img src="${esc(thumbUrl)}" alt="${esc(card.title)}" />
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:5px; min-width:0;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
          <div style="font-size:14px; font-weight:700; color:#f8fafc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(card.title)}</div>
          ${delBtnHtml}
        </div>
        <div style="font-size:11px; color:#94a3b8; line-height:1.4;">${esc(card.summary)}</div>
        <div style="display:flex; gap:4px; flex-wrap:wrap;">
          <span class="rdg-mini-badge">${esc(card.category)}</span>
          <span class="rdg-mini-badge ok" style="font-variant-numeric:tabular-nums;">📐 ${ar} · ${w}×${h}</span>
        </div>
        <div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:2px;">
          ${arBtnsHtml}
          <button class="rdg-cat ${gState.arTier === "1.5k" ? "active" : ""}" style="padding:2px 7px; font-size:10.5px;" data-ga="toggle-tier">${gState.arTier === "1.5k" ? "1.5K" : "1K"}</button>
        </div>
      </div>
    </div>

    ${siblingsHtml}

    <div class="rdg-planner">
      <div class="rdg-sec-title">
        <span style="color:#f8fafc;">🧭 编码器三段式规划（只改绿色区 = 1:1 复刻换角）</span>
      </div>
      <div class="rdg-roadmap">
        <span class="rdg-step-chip rdg-s1">① 画风触发词</span>
        <span style="color:#475569;">→</span>
        <span class="rdg-step-chip rdg-s2">② 👤 角色放这里</span>
        <span style="color:#475569;">→</span>
        <span class="rdg-step-chip rdg-s3">③ 🎬 1:1 动作光影场景</span>
      </div>

      <div class="rdg-block rdg-block-1">
        <div class="rdg-sec-title">
          <span style="color:#ddd6fe;">① 🎨 画风触发词（自动置于编码器最前）</span>
        </div>
        <input class="rdg-input" style="padding:4px 8px; font-size:11.5px;" data-g="block1-triggers" value="${esc(b1)}" placeholder="（该配方无需触发词，可留空）" />
      </div>

      <div class="rdg-block rdg-block-2">
        <div class="rdg-sec-title" style="flex-wrap:wrap;">
          <span style="color:#6ee7b7;">② 👤 角色主体槽位 · <b style="color:#ecfdf5;">${esc(charLabel)}</b></span>
          <div style="display:flex; gap:4px;">
            <button class="rdg-btn rdg-btn-sm rdg-btn-emerald" data-ga="open-char-tab">🎭 去角色库挑人 (${gState.builtinItems.length || 136})</button>
            <button class="rdg-btn rdg-btn-sm" data-ga="use-original-char" title="恢复为原图自带角色">↩ 原图角</button>
          </div>
        </div>
        <textarea class="rdg-textarea" style="min-height:66px; border-color:rgba(52,211,153,0.45);" data-g="block2-char" placeholder="点右上角「🎭 去角色库挑人」，或直接把你的角色 LoRA 触发词 / 外貌描述粘贴到这里！">${esc(b2)}</textarea>
        ${
          gState.charMode === "builtin"
            ? `<label style="font-size:11px; color:#a7f3d0; display:inline-flex; align-items:center; gap:5px; cursor:pointer;">
                 <input type="checkbox" data-g="char-outfit-right" ${gState.builtinKeepOutfit ? "checked" : ""} />
                 附带原作服装（取消勾选仅锁定发色/瞳色/特征，套用下方换装预设）
               </label>`
            : `<div style="font-size:10.5px; color:#86efac;">💡 新手秘籍：写入编码器后，角色词会自动插在【触发词】和【动作光影场景】正中间，绝不串戏！</div>`
        }
        ${
          gState.charMode !== "original"
            ? `<label style="font-size:10.8px; color:#bae6fd; display:inline-flex; align-items:center; gap:5px; cursor:pointer;" title="换角时自动屏蔽场景母版中不属于当前角色的陌生武器（若你的角色本身自带武器，可在上方槽位直接写明或取消此勾选）">
                 <input type="checkbox" data-g="strip-foreign-weapons" ${gState.stripForeignWeapons ? "checked" : ""} />
                 🛡️ 换角防陌生武器违和（过滤非角色自带武器/道具）
               </label>`
            : ""
        }
        <div style="display:flex; flex-direction:column; gap:5px; margin-top:3px; padding-top:5px; border-top:1px dashed rgba(244,114,182,0.32);">
          <div style="display:flex; align-items:center; gap:5px;">
            <span style="font-size:11px; color:#f9a8d4; white-space:nowrap;">🎲 无限抽穿搭</span>
            <select class="rdg-select" style="flex:1; padding:3px 7px; font-size:11px;" data-g="vibe-theme-select">
              ${(gState.vibeThemes.length
                ? gState.vibeThemes
                : [
                    { id: "random", icon: "🎲", label: "全类盲盒" },
                    { id: "daily", icon: "☕", label: "日常系" },
                    { id: "girlfriend", icon: "💕", label: "女友系" },
                    { id: "ancient_cn", icon: "🏮", label: "古风系" },
                  ]
              )
                .map(
                  (t) =>
                    `<option value="${esc(t.id)}" ${gState.selectedVibeId === t.id ? "selected" : ""}>${t.icon} ${esc(t.label)}</option>`
                )
                .join("")}
            </select>
            <button type="button" class="rdg-btn rdg-btn-sm" style="border-color:rgba(244,114,182,0.55); color:#fbcfe8; white-space:nowrap;" data-ga="roll-unlimited-outfit" title="按大类由 AI 无上限原创发散新穿搭（无 API 时自动多维组合发散）">🎲 抽一套</button>
            ${gState.generatedOutfit ? `<button type="button" class="rdg-btn rdg-btn-sm" data-ga="clear-gen-outfit" title="清除抽卡服装">✕</button>` : ""}
          </div>
          ${
            gState.generatedOutfit
              ? `<div style="font-size:10.5px; color:#fbcfe8; background:rgba(236,72,153,0.12); border:1px solid rgba(244,114,182,0.35); border-radius:6px; padding:4px 7px; line-height:1.4;">
                   <b>${gState.generatedOutfit.mode === "api_unlimited" ? "✨ AI 无限发散" : "🧩 离线组合发散"} · ${esc(gState.generatedOutfit.title_zh)}</b>${gState.generatedOutfit.palette ? `（${esc(gState.generatedOutfit.palette)}）` : ""}
                 </div>`
              : ""
          }
          <div style="display:flex; align-items:center; gap:5px;">
            <span style="font-size:11px; color:#94a3b8; white-space:nowrap;">👗 固定库</span>
            <select class="rdg-select" style="flex:1; padding:3px 7px; font-size:11px;" data-g="outfit-select">
              <option value="">不选固定预设（或用上方无限抽卡）</option>
              ${gState.outfitCategories
                .map(
                  (cat) =>
                    `<optgroup label="${esc(cat)}">${gState.outfitItems
                      .filter((o) => o.category === cat)
                      .map(
                        (o) =>
                          `<option value="${esc(o.id)}" ${gState.selectedOutfitId === o.id ? "selected" : ""}>${esc(o.name_zh)}</option>`
                      )
                      .join("")}</optgroup>`
                )
                .join("")}
            </select>
          </div>
        </div>
      </div>

      <details class="rdg-block rdg-block-3 rdg-details">
        <summary style="font-size:11.5px; font-weight:700; color:#bae6fd;">
          <span>③ 🎬 1:1 动作 · 构图 · 光影 · 场景母版（已去原角色与陌生武器 · ${b3.length} 字）</span>
        </summary>
        <textarea class="rdg-textarea" style="min-height:110px; margin-top:6px; font-size:11.5px;" data-g="block3-scene">${esc(b3)}</textarea>
      </details>

      <div style="display:flex; flex-direction:column; gap:4px;">
        <div class="rdg-sec-title">
          <span>🔍 载入正面提示词编码器后的完整结构预览</span>
          <span style="font-size:10px; color:#6ee7b7;">绿色高亮 = 你的角色所在位置</span>
        </div>
        <div class="rdg-encoder-preview" data-g="encoder-preview"></div>
      </div>
    </div>

    <details open class="rdg-details" style="display:flex; flex-direction:column; gap:5px;">
      <summary class="rdg-sec-title" style="margin-bottom:5px;">
        <span>🎛️ 实战风格 LoRA 配方（本机已装 ${card.installed_lora_count}/${card.total_lora_count} · 未装自动跳过）</span>
      </summary>
      <div style="display:flex; flex-direction:column; gap:5px;">
        ${loraRowsHtml}
      </div>
    </details>
  `;

  updateLiveEncoderPreviewOnly(mctx);
}

export async function rollUnlimitedOutfit(mctx, actEl) {
  const { $g, gState, apiPost, showFooterToast } = mctx;
  actEl.disabled = true;
  actEl.textContent = "🎲 发散中...";
  try {
    const ch = getSelectedBuiltinChar(gState);
    const res = await apiPost("/refdirector/outfits/generate", {
      theme_id: gState.selectedVibeId || "daily",
      character_hint: ch ? `${ch.name_zh} (${ch.name_en})` : "",
      base_model: getSelectedCard(gState)?.base_model || "krea2",
      avoid_recent: gState.recentOutfits.slice(-10),
      use_api: true,
    });
    if (res?.ok && res.prompt_en) {
      gState.generatedOutfit = res;
      gState.selectedOutfitId = "";
      gState.recentOutfits.push(res.title_zh || res.prompt_en.slice(0, 60));
      if (gState.recentOutfits.length > 20) gState.recentOutfits.shift();
      if (gState.charMode === "builtin") {
        gState.builtinKeepOutfit = false;
        const gChk = $g('[data-g="char-outfit-global"]');
        if (gChk) gChk.checked = false;
      }
      renderInspector(mctx);
      const modeTag = res.mode === "api_unlimited" ? "✨ AI 无限发散" : "🧩 离线多维组合";
      showFooterToast(`${modeTag}抽中「${res.title_zh}」（已自动关闭原作服装防串色），可直接写入画布或再抽一套！`);
    } else {
      showFooterToast(`❌ 穿搭发散失败：${res?.error || "未知错误"}`, true);
    }
  } catch (err) {
    showFooterToast(`❌ 穿搭发散异常：${err}`, true);
  } finally {
    actEl.disabled = false;
  }
}

export async function installMissingLora(mctx, actEl) {
  const { gState, apiPost, showFooterToast, loadData } = mctx;
  const fn = actEl.dataset.lfn || "";
  const disp = actEl.dataset.ldisp || fn;
  const bm = actEl.dataset.lbm || "krea2";
  if (!fn) return;
  actEl.disabled = true;
  actEl.textContent = "🔍 搜C站...";
  showFooterToast(`🔍 正在 C 站按「${bm}」检索缺失 LoRA：${disp}...`);
  try {
    const fRes = await apiPost("/refdirector/gallery/find_missing_lora", {
      filename: fn,
      display_name: disp,
      base_model: bm,
    });
    const best = (fRes?.results || [])[0];
    if (!best || !best.version_id) {
      actEl.disabled = false;
      actEl.textContent = "未命中·搜↗";
      showFooterToast(`⚠️ C 站暂未精确搜到「${disp}」(${bm})，可点右侧「搜 ↗」手动下载。`, true);
      return;
    }
    actEl.textContent = "⬇️ 安装中...";
    showFooterToast(`⬇️ 找到「${best.name}」(${best.size_mb}MB)，正在安全流式下载并自动入库...`);
    const dlRes = await apiPost("/refdirector/download_lora", {
      download_url: best.download_url || "",
      version_id: Number(best.version_id || 0),
      model_id: Number(best.model_id || 0),
      name: best.name || disp,
      filename: best.filename || fn,
      civitai_base_model: best.base_model || bm,
      trained_words: best.trained_words || [],
      preview_url: (best.preview_urls || [])[0] || "",
      civitai_url: best.civitai_url || "",
      category: "style",
      base_model: bm,
      auto_enrich_note: true,
    });
    if (dlRes?.ok) {
      gState.cardLoraState = {};
      await loadData(gState.selectedId);
      showFooterToast(`✅ 已成功补齐并入库「${best.name}」！当前走廊卡片齐套度已自动刷新！`);
    } else {
      actEl.disabled = false;
      actEl.textContent = "⬇️ 重试补齐";
      showFooterToast(`❌ 补齐下载失败：${dlRes?.error || "未知错误"}`, true);
    }
  } catch (err) {
    actEl.disabled = false;
    actEl.textContent = "⬇️ 重试补齐";
    showFooterToast(`❌ 补齐异常：${err}`, true);
  }
}
