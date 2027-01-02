/**
 * ComfyUI-RefDirector — Modal Tab 2: Dedicated 136 Built-in Character Studio (modal layer)
 * Pure native ES Module (zero side effects on import).
 */

import { esc } from "./modal_state.js";

export function renderCharacterTab(mctx) {
  const { $g, gState } = mctx;
  const fAll = $g('[data-g="fid-all"]');
  const fHigh = $g('[data-g="fid-high"]');
  const fMed = $g('[data-g="fid-medium"]');
  if (fAll) {
    fAll.textContent = `全部 (${gState.builtinItems.length})`;
    fAll.classList.toggle("active-green", gState.charFidelityFilter === "all");
  }
  if (fHigh) {
    fHigh.textContent = `🟢 高度还原 (${gState.builtinHighCount})`;
    fHigh.classList.toggle("active-green", gState.charFidelityFilter === "high");
  }
  if (fMed) {
    fMed.textContent = `🟡 中度还原 (${gState.builtinMediumCount})`;
    fMed.classList.toggle("active-green", gState.charFidelityFilter === "medium");
  }

  const outfitChk = $g('[data-g="char-outfit-global"]');
  if (outfitChk) outfitChk.checked = gState.builtinKeepOutfit;

  const fBar = $g('[data-g="char-franchise-bar"]');
  if (fBar) {
    const frList = ["全部作品", ...gState.builtinFranchises];
    fBar.innerHTML = frList
      .map(
        (fr) =>
          `<button class="rdg-cat ${gState.charFranchiseFilter === fr ? "active" : ""}" style="padding:3px 10px; font-size:11.5px;" data-gfr="${esc(fr)}">${esc(fr)}</button>`
      )
      .join("");
  }

  const grid = $g('[data-g="char-grid"]');
  if (!grid) return;
  const q = gState.charSearch.trim().toLowerCase();
  const list = gState.builtinItems.filter((ch) => {
    if (gState.charFidelityFilter !== "all" && (ch.fidelity || "high") !== gState.charFidelityFilter) {
      return false;
    }
    const grp = ch.group || ch.franchise_zh || "";
    if (gState.charFranchiseFilter !== "全部作品" && grp !== gState.charFranchiseFilter) {
      return false;
    }
    if (!q) return true;
    const hay = [
      ch.name_zh,
      ch.name_en,
      ch.franchise_zh,
      ch.franchise_en,
      ch.group,
      ch.danbooru_tag,
      ...(ch.aliases || []),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });

  if (!list.length) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:54px 16px; color:#64748b;">
      没有搜到「${esc(gState.charSearch)}」——你可以在右侧绿色「② 角色主体槽位」里直接手填角色英文名或本地角色 LoRA 触发词，照样 1:1 复刻原图！
    </div>`;
    return;
  }

  grid.innerHTML = list
    .map((ch) => {
      const isSel = gState.charMode === "builtin" && gState.selectedBuiltinId === ch.id;
      const isMed = ch.fidelity === "medium";
      const badge = isMed
        ? `<span class="rdg-mini-badge user">🟡 中度还原</span>`
        : `<span class="rdg-mini-badge ok">🟢 高度还原</span>`;
      return `
        <div class="rdg-char-card ${isSel ? "selected" : ""}" data-gcharid="${esc(ch.id)}">
          <div class="rdg-char-head">
            <span class="rdg-char-name">${esc(ch.name_zh)}</span>
            ${badge}
          </div>
          <div class="rdg-char-en">${esc(ch.name_en)} · ${esc(ch.franchise_zh || ch.group || "")}</div>
          <div class="rdg-char-lock">${esc(ch.hair_eye_lock || ch.identity_anchor || "")}</div>
        </div>
      `;
    })
    .join("");
}
