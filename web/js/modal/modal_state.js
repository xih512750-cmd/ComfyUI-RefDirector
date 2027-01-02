/**
 * ComfyUI-RefDirector — Modal State, Aspect Helpers, 3-Block Prompt Assembly & LoRA Grouping (modal layer)
 * Pure native ES Module (zero side effects on import).
 */

export const AR_PRESETS_1K = {
  "2:3":  [832, 1248],
  "3:4":  [896, 1152],
  "9:16": [768, 1344],
  "1:1":  [1024, 1024],
  "4:3":  [1152, 896],
  "3:2":  [1248, 832],
  "16:9": [1344, 768],
  "21:9": [1536, 640],
};

export const AR_PRESETS_15K = {
  "2:3":  [1024, 1536],
  "3:4":  [1088, 1472],
  "9:16": [896, 1600],
  "1:1":  [1280, 1280],
  "4:3":  [1472, 1088],
  "3:2":  [1536, 1024],
  "16:9": [1600, 896],
  "21:9": [1792, 768],
};

export const QUICK_AR_CYCLE = ["2:3", "16:9", "1:1"];

export function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getArOrientationInfo(arId) {
  if (arId === "2:3" || arId === "3:4" || arId === "9:16") {
    return { label: `竖 ${arId}`, cls: "rdg-ar-v" };
  }
  if (arId === "1:1") {
    return { label: "方 1:1", cls: "rdg-ar-s" };
  }
  return { label: `横 ${arId || "16:9"}`, cls: "rdg-ar-h" };
}

export function getCssAspectRatio(arId) {
  const map = {
    "2:3": "2 / 3",
    "3:4": "3 / 4",
    "9:16": "9 / 16",
    "1:1": "1 / 1",
    "4:3": "4 / 3",
    "3:2": "3 / 2",
    "16:9": "16 / 9",
    "21:9": "21 / 9",
  };
  return map[arId] || "16 / 9";
}

export function dimsForAspect(arId, tier = "1k") {
  const tbl = tier === "1.5k" ? AR_PRESETS_15K : AR_PRESETS_1K;
  return tbl[arId] || tbl["16:9"];
}

export function buildBuiltinCharacterPrompt(ch, keepOutfit = true) {
  if (!ch) return "";
  const idPart = String(ch.identity_anchor || ch.name_en || ch.name_zh || "").trim();
  const outfitPart = String(ch.canonical_outfit || "").trim();
  if (keepOutfit && outfitPart) {
    return `1girl, solo, ${idPart}; wearing ${outfitPart}`;
  }
  return `1girl, solo, ${idPart}`;
}

export function createModalState(initialTab = "gallery") {
  return {
    activeTab: initialTab === "characters" ? "characters" : "gallery",
    cards: [],
    categories: [],
    builtinCount: 0,
    userCount: 0,
    activeCategory: "全部",
    search: "",
    selectedId: "",
    cardArOverride: {},
    cardLoraState: {},
    arTier: "1k",

    builtinItems: [],
    builtinFranchises: [],
    builtinHighCount: 0,
    builtinMediumCount: 0,
    charFidelityFilter: "all",
    charFranchiseFilter: "全部作品",
    charSearch: "",

    charMode: "original",
    selectedBuiltinId: "",
    builtinKeepOutfit: true,
    stripForeignWeapons: true,
    customCharText: "",

    outfitItems: [],
    outfitCategories: [],
    vibeThemes: [],
    selectedOutfitId: "",
    selectedVibeId: "daily",
    generatedOutfit: null,
    recentOutfits: [],
    onlyCompleteLoras: false,

    groupByLora: true,
    expandedGroupKeys: new Set(),

    batchMode: false,
    batchIds: [],
    batchRunning: false,

    cardTriggersOverride: {},
    cardSceneOverride: {},

    collectorOpen: false,
    colImgB64: "",
    colParsed: null,
  };
}

export function getSelectedCard(gState) {
  return gState.cards.find((c) => c.id === gState.selectedId) || gState.cards[0] || null;
}

export function getSelectedBuiltinChar(gState) {
  return gState.builtinItems.find((x) => x.id === gState.selectedBuiltinId) || null;
}

export function getCardAspect(gState, card) {
  return gState.cardArOverride[card.id] || card.aspect_id || "16:9";
}

export function ensureCardLoraState(gState, card) {
  if (!gState.cardLoraState[card.id]) {
    gState.cardLoraState[card.id] = (card.loras || []).map((l) => ({
      ...l,
      checked: Boolean(l.installed),
    }));
  }
  return gState.cardLoraState[card.id];
}

export function isMultiSubjectCharText(charText) {
  const s = String(charText || "").trim();
  if (!s) return false;
  return /\b(2girls|2boys|2people|3girls|3boys|multiple\s+girls|multiple\s+boys|duo|couple|pair\s+of)\b|双人|两人|两个|三人|二人/i.test(s);
}

export function characterExplicitlyWantsWeapon(charText) {
  return /\b(sword|katana|blade|greatsword|gun|pistol|rifle|spear|lance|polearm|staff|wand|bow|scythe|dagger|knife|axe|shield|shears|weapon)\b|剑|刀|枪|法杖|弓|镰刀|盾|武器/i.test(
    String(charText || "")
  );
}

export function sanitizeSceneForCharSwap(sceneText, isSingleChar, stripWeapons = false) {
  let s = String(sceneText || "").trim();
  if (!s) return s;
  if (isSingleChar) {
    s = s.replace(/\b(?:1girl|1boy|2girls|2boys|2people|solo|multiple\s+girls)\b/gi, "");
  }
  if (stripWeapons) {
    s = s.replace(
      /(?:holding|gripping|wielding|carrying|swinging|brandishing|unsheathing|resting[^,.;]*?on)\s+(?:a|an|the|strictly\s+one\s+single|twin|massive|sleek|long|ornate|oversized|blazing)?[^,.;]{0,75}\b(?:shears|scissors|sword|katana|odachi|blade|greatsword|longsword|dagger|knife|gun|pistol|rifle|spear|polearm|flagpole|lance|halberd|scythe|baton|grapple\s+cables|weapon)\b[^,.;]{0,40}/gi,
      ""
    );
    s = s.replace(/\b(?:industrial\s+garden\s+shears|garden\s+shears|odachi\s+katana|banner-spear\s+polearm|grapple\s+cables)\b/gi, "");
  }
  s = s.replace(/\s*,\s*(?:,\s*)+/g, ", ").replace(/^[\s,，;；]+/, "").replace(/[\s,，;；]+$/, "").trim();
  return s;
}

export function getBlock1Triggers(gState, card) {
  if (!card) return "";
  if (gState.cardTriggersOverride[card.id] !== undefined) {
    return gState.cardTriggersOverride[card.id];
  }
  return String(card.triggers_prefix ?? (card.triggers || []).join(", ")).trim();
}

export function getSelectedOutfit(gState) {
  return gState.outfitItems.find((x) => x.id === gState.selectedOutfitId) || null;
}

export function getBlock2Character(gState, card) {
  let base = "";
  if (gState.charMode === "builtin") {
    const ch = getSelectedBuiltinChar(gState);
    if (ch) base = buildBuiltinCharacterPrompt(ch, gState.builtinKeepOutfit);
  } else if (gState.charMode === "custom") {
    base = gState.customCharText.trim();
  } else {
    base = String(card?.original_character || "1girl, solo").trim();
  }
  const outfitPrompt = gState.generatedOutfit?.prompt_en
    ? String(gState.generatedOutfit.prompt_en).trim()
    : (getSelectedOutfit(gState)?.prompt_en || "");
  if (outfitPrompt) {
    return base ? `${base.replace(/,\s*$/, "")}, ${outfitPrompt}` : outfitPrompt;
  }
  return base;
}

export function getBlock3ScenePose(gState, card) {
  if (!card) return "";
  if (gState.cardSceneOverride[card.id] !== undefined) {
    return gState.cardSceneOverride[card.id];
  }
  return String(card.scene_pose_block || card.original_prompt || "").trim();
}

export function buildCharSwapSoloLock(gState, card) {
  if (!card || gState.charMode === "original") return "";
  const b2 = getBlock2Character(gState, card).trim();
  if (!b2 || isMultiSubjectCharText(b2)) return "";
  const noWeaponClause =
    gState.stripForeignWeapons && !characterExplicitlyWantsWeapon(b2)
      ? ", unarmed hands with no foreign weapons"
      : "";
  if (gState.charMode === "builtin" && gState.builtinKeepOutfit) {
    return `strictly ONE single character only in the entire frame (solo, no second person), keeping this character's exact hair, eyes, and outfit throughout the scene${noWeaponClause}`;
  }
  return `strictly ONE single character only in the entire frame (solo, no second person), keeping this character's exact face, hair, and eyes${noWeaponClause}`;
}

export function assembleEncoderPrompt(gState, card) {
  if (!card) return "";
  const b1 = getBlock1Triggers(gState, card).trim();
  const b2 = getBlock2Character(gState, card).trim();
  const soloLock = buildCharSwapSoloLock(gState, card);
  const rawB3 = getBlock3ScenePose(gState, card).trim();
  const doStripWeapons = gState.charMode !== "original" && gState.stripForeignWeapons && !characterExplicitlyWantsWeapon(b2);
  const b3 = (soloLock || doStripWeapons) ? sanitizeSceneForCharSwap(rawB3, Boolean(soloLock), doStripWeapons) : rawB3;
  const parts = [];
  if (b1) parts.push(b1.replace(/,\s*$/, ""));
  if (b2) parts.push(b2.replace(/,\s*$/, ""));
  if (soloLock) parts.push(soloLock);
  if (b3) parts.push(b3);
  return parts.join(", ");
}

export function assembleAnnotatedTemplate(gState, card) {
  if (!card) return "";
  const b1 = getBlock1Triggers(gState, card).trim();
  const b2 = getBlock2Character(gState, card).trim() || "1girl, solo, <在此替换为你的角色名称/外貌/角色LoRA触发词>";
  const soloLock = buildCharSwapSoloLock(gState, card);
  const rawB3 = getBlock3ScenePose(gState, card).trim();
  const doStripWeapons = gState.charMode !== "original" && gState.stripForeignWeapons && !characterExplicitlyWantsWeapon(b2);
  const b3 = (soloLock || doStripWeapons) ? sanitizeSceneForCharSwap(rawB3, Boolean(soloLock), doStripWeapons) : rawB3;
  const lines = [];
  if (b1) lines.push(`[① 画风触发词（保持在最前）]\n${b1},`);
  lines.push(`[② 👤 角色替换区（只需替换这一段，即可 1:1 复刻原图！）]\n${b2},`);
  if (soloLock) lines.push(`[🔒 单主体防双人锁定（换角自动注入）]\n${soloLock},`);
  lines.push(`[③ 🎬 1:1 原图动作 · 构图 · 光影 · 场景母版（已去原角色，勿动即可锁定原图神韵）]\n${b3}`);
  return lines.join("\n\n");
}

export function getActiveCharacterLabel(gState) {
  if (gState.charMode === "builtin") {
    const ch = getSelectedBuiltinChar(gState);
    if (ch) {
      const icon = ch.fidelity === "medium" ? "🟡" : "🟢";
      return `${icon} ${ch.name_zh}${gState.builtinKeepOutfit ? " · 含原设服装" : " · 仅特征换装"}`;
    }
  }
  if (gState.charMode === "custom") {
    return "✏️ 自定义角色词";
  }
  return "🖼️ 原图自带角色";
}

export function getFilteredCards(gState) {
  const q = gState.search.trim().toLowerCase();
  return gState.cards.filter((c) => {
    if (gState.onlyCompleteLoras && c.total_lora_count > 0 && c.installed_lora_count < c.total_lora_count) {
      return false;
    }
    if (gState.activeCategory === "⭐ 我的收藏" && c.scope !== "user") return false;
    if (gState.activeCategory !== "全部" && gState.activeCategory !== "⭐ 我的收藏" && c.category !== gState.activeCategory) {
      return false;
    }
    if (!q) return true;
    const hay = [
      c.title,
      c.category,
      c.summary,
      ...(c.tags || []),
      ...(c.loras || []).map((l) => `${l.display_name} ${l.filename}`),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export function normalizeThumbUrl(buildApiUrl, url) {
  return buildApiUrl(
    String(url || "").replace(/^\/refstyle\/gallery\/thumb\//, "/refdirector/gallery/thumb/")
  );
}

export function getLoraRecipeKey(card) {
  if (!card) return "solo:none";
  const loras = Array.isArray(card.loras) ? card.loras : [];
  const names = Array.from(
    new Set(
      loras
        .map((l) =>
          String(l.filename || l.local_rel_path || l.display_name || "")
            .split(/[\\/]/)
            .pop()
            .replace(/\.safetensors$/i, "")
            .trim()
            .toLowerCase()
        )
        .filter(Boolean)
    )
  ).sort();
  if (!names.length) return `solo:${card.id}`;
  return `lora:${names.join("|")}`;
}

export function buildLoraGroups(gState, cards) {
  const groups = [];
  const map = new Map();
  for (const c of cards || []) {
    const key = getLoraRecipeKey(c);
    let g = map.get(key);
    if (!g) {
      g = { key, cards: [] };
      map.set(key, g);
      groups.push(g);
    }
    g.cards.push(c);
  }
  for (const g of groups) {
    g.isMulti = g.cards.length >= 2;
    g.activeCard = g.cards.find((c) => c.id === gState.selectedId) || g.cards[0];
    g.loraNames = (g.activeCard?.loras || []).map((l) => l.display_name || l.filename).filter(Boolean);
  }
  return groups;
}

export function getSiblingCardsForRecipe(gState, card) {
  if (!card) return [];
  const key = getLoraRecipeKey(card);
  if (key.startsWith("solo:")) return [card];
  return gState.cards.filter((c) => getLoraRecipeKey(c) === key);
}
