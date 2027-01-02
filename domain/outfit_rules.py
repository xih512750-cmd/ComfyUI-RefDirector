"""
Curated Outfit Presets (45 outfits), 12-Theme Combinatorial Offline Weaver & External Outfit Loader
for ComfyUI-RefDirector (domain layer).

Loads static preset data from `assets/data/outfit_presets.json`.
"""

from __future__ import annotations

import csv
import io
import json
import random
from typing import Any, Dict, List, Sequence

from ..infra import config

_OUTFIT_JSON_PATH = config.PLUGIN_DIR / "assets" / "data" / "outfit_presets.json"


def _load_outfit_presets_data() -> Dict[str, Any]:
    if not _OUTFIT_JSON_PATH.is_file():
        return {
            "outfit_categories": [],
            "builtin_outfit_presets": [],
            "outfit_vibe_themes": [],
            "offline_weave_pools": {},
        }
    try:
        raw = json.loads(_OUTFIT_JSON_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return raw
    except Exception:
        pass
    return {
        "outfit_categories": [],
        "builtin_outfit_presets": [],
        "outfit_vibe_themes": [],
        "offline_weave_pools": {},
    }


_OUTFIT_DATA = _load_outfit_presets_data()

OUTFIT_CATEGORIES: List[str] = list(_OUTFIT_DATA.get("outfit_categories") or [])
BUILTIN_OUTFIT_PRESETS: List[Dict[str, Any]] = list(_OUTFIT_DATA.get("builtin_outfit_presets") or [])
OUTFIT_VIBE_THEMES: List[Dict[str, Any]] = list(_OUTFIT_DATA.get("outfit_vibe_themes") or [])
_THEME_MAP: Dict[str, Dict[str, Any]] = {t["id"]: t for t in OUTFIT_VIBE_THEMES}
_OFFLINE_WEAVE_POOLS: Dict[str, Dict[str, List[str]]] = dict(_OUTFIT_DATA.get("offline_weave_pools") or {})


def _load_external_outfits() -> List[Dict[str, Any]]:
    """Loosely-coupled bridge: load user-imported custom outfits from external_libraries/."""
    out: List[Dict[str, Any]] = []
    lib_dir = config.get_external_library_dir()
    seen_ids = set()

    for path in sorted(lib_dir.glob("*")):
        if not path.is_file():
            continue
        low_name = path.name.lower()
        try:
            if path.suffix.lower() == ".json":
                data = json.loads(path.read_text(encoding="utf-8"))
                items = []
                if isinstance(data, dict) and isinstance(data.get("outfits"), list):
                    items = data["outfits"]
                elif isinstance(data, list) and ("outfit" in low_name or "服装" in low_name or "cloth" in low_name):
                    items = data
                for idx, it in enumerate(items):
                    if not isinstance(it, dict):
                        continue
                    pr = str(it.get("prompt_en") or it.get("prompt") or it.get("tags_en") or "").strip()
                    nz = str(it.get("name_zh") or it.get("name") or it.get("title") or "").strip()
                    if not pr or not nz:
                        continue
                    oid = str(it.get("id") or f"ext_out_{path.stem}_{idx}").strip()
                    if oid in seen_ids:
                        continue
                    seen_ids.add(oid)
                    cat = str(it.get("category") or "外置服装库").strip()
                    tags = (
                        it.get("tags")
                        if isinstance(it.get("tags"), list)
                        else [x.strip() for x in str(it.get("tags") or "").split(",") if x.strip()]
                    )
                    out.append({
                        "id": oid,
                        "name_zh": nz,
                        "category": cat,
                        "prompt_en": pr,
                        "tags": tags,
                        "source": f"external:{path.name}",
                    })
            elif path.suffix.lower() == ".csv" and ("outfit" in low_name or "服装" in low_name or "cloth" in low_name):
                text = path.read_text(encoding="utf-8-sig")
                reader = csv.DictReader(io.StringIO(text))
                for idx, row in enumerate(reader):
                    nz = str(row.get("name_zh") or row.get("name") or row.get("名称") or "").strip()
                    pr = str(row.get("prompt_en") or row.get("prompt") or row.get("提示词") or "").strip()
                    if not nz or not pr:
                        continue
                    oid = str(row.get("id") or f"ext_out_csv_{path.stem}_{idx}").strip()
                    if oid in seen_ids:
                        continue
                    seen_ids.add(oid)
                    cat = str(row.get("category") or row.get("分类") or "外置服装库").strip()
                    tags = [x.strip() for x in str(row.get("tags") or row.get("标签") or "").split(",") if x.strip()]
                    out.append({
                        "id": oid,
                        "name_zh": nz,
                        "category": cat,
                        "prompt_en": pr,
                        "tags": tags,
                        "source": f"external:{path.name}",
                    })
        except Exception:
            continue
    return out


load_external_outfits = _load_external_outfits


def list_outfits_for_ui() -> Dict[str, Any]:
    ext = _load_external_outfits()
    all_items = list(BUILTIN_OUTFIT_PRESETS) + ext
    cats = list(OUTFIT_CATEGORIES)
    for item in ext:
        c = item.get("category") or "外置服装库"
        if c not in cats:
            cats.append(c)
    return {
        "ok": True,
        "builtin_count": len(BUILTIN_OUTFIT_PRESETS),
        "external_count": len(ext),
        "total": len(all_items),
        "categories": cats,
        "vibe_themes": [
            {
                "id": t["id"],
                "label": t["label"],
                "icon": t["icon"],
                "desc": t["desc"],
            }
            for t in OUTFIT_VIBE_THEMES
        ],
        "items": all_items,
    }


def _offline_weave_outfit(
    theme_id: str,
    avoid_recent: Sequence[str],
    style_mode: str = "natural_en",
) -> Dict[str, Any]:
    """Generate a fresh combinatorial outfit design without needing any API key."""
    eff_tid = theme_id
    if eff_tid not in _OFFLINE_WEAVE_POOLS:
        eff_tid = random.choice(list(_OFFLINE_WEAVE_POOLS.keys()))
    theme = _THEME_MAP.get(eff_tid) or OUTFIT_VIBE_THEMES[1]
    pool = _OFFLINE_WEAVE_POOLS[eff_tid]
    avoid_low = {str(a or "").strip().lower() for a in (avoid_recent or []) if str(a or "").strip()}

    best_prompt = ""
    best_parts: Dict[str, str] = {}
    for _ in range(18):
        pal = random.choice(pool["palettes"])
        top = random.choice(pool["tops"])
        lay = random.choice(pool["layers"])
        bot = random.choice(pool["bottoms"])
        acc = random.choice(pool["acc"])
        sho = random.choice(pool["shoes"])
        segs = [f"wearing {top} in a {pal} color palette"]
        if lay:
            segs.append(lay)
        segs.append(f"paired with {bot}")
        segs.append(f"accessorized with {acc}")
        segs.append(f"completed with {sho}")
        cand = ", ".join(segs)
        best_prompt = cand
        best_parts = {"palette": pal, "top": top, "bottom": bot}
        if not any(cand[:48].lower() in av or av in cand.lower() for av in avoid_low):
            break

    short_title = f"{theme['label']} · 随机灵感 #{random.randint(100, 999)}"
    summary = f"配色：{best_parts.get('palette', '')}｜纯离线多维部位组合发散（无 API 亦可无限抽卡）"
    final_prompt = best_prompt
    if style_mode in ("danbooru_tags", "moss_tags", "nai_artist"):
        final_prompt = (
            final_prompt.replace("wearing ", "")
            .replace("paired with ", "")
            .replace("accessorized with ", "")
            .replace("completed with ", "")
        )

    return {
        "ok": True,
        "mode": "offline_combinatorial",
        "theme_id": eff_tid,
        "theme_label": theme["label"],
        "title_zh": short_title,
        "summary_zh": summary,
        "palette": best_parts.get("palette", ""),
        "prompt_en": final_prompt,
    }


offline_weave_outfit = _offline_weave_outfit


def build_unlimited_outfit_prompt(
    eff_theme: Dict[str, Any],
    *,
    eff_fmt: str,
    character_hint: str,
    custom_hint: str,
    avoid_list: Sequence[str],
) -> str:
    fmt_desc = {
        "natural_en": "fluent vivid English natural language starting with 'wearing ...' (describe garment silhouette, fabric texture, color palette, layering, subtle accessories, socks/footwear; NO character hair/eyes/face/background/art-style words!)",
        "natural_zh": "精炼富有画面感的中文服饰描述（以「身穿……」开头，写清剪裁、面料质感、配色层次、配饰与鞋袜；严禁描写发色/瞳色/背景/画风词）",
        "danbooru_tags": "clean comma-separated Danbooru clothing tags in English (e.g. off-shoulder knit sweater, cream cardigan, pleated mini skirt, pearl choker, thighhighs, loafers; NO hair/eye/background/style tags!)",
        "moss_tags": "clean comma-separated English clothing descriptors suitable for MOSS-Image (garment pieces, fabric, colors, accessories; NO hair/eye/style tags!)",
        "nai_artist": "clean comma-separated NovelAI/Danbooru clothing tags in English (garment silhouette, colors, fabric, accessories; NO artist/hair/eye/background tags!)",
    }.get(eff_fmt, "fluent English natural language starting with 'wearing ...'")

    avoid_block = (
        "\nMUST NOT repeat or closely resemble ANY of these previously drawn outfits (invent a genuinely different silhouette, color scheme, and fabric combination!):\n- "
        + "\n- ".join(avoid_list)
        if avoid_list
        else ""
    )
    char_block = (
        f"\nCharacter context (tailor the outfit aesthetics to flatter this character, WITHOUT describing her hair/eyes/face): {character_hint.strip()[:120]}"
        if character_hint.strip()
        else ""
    )
    hint_block = (
        f"\nUser's extra preference (MUST incorporate): {custom_hint.strip()[:180]}"
        if custom_hint.strip()
        else ""
    )
    seed_salt = random.randint(10000, 99999)

    return f"""You are a world-class anime & editorial fashion stylist inventing ONE completely original, high-taste outfit design (creativity seed #{seed_salt}).
Broad Fashion Category: {eff_theme['label']} ({eff_theme['id']})
Category Direction: {eff_theme['prompt_brief']}{char_block}{hint_block}{avoid_block}

Rules:
1. Think BEYOND cliché templates! Be boldly creative within the «{eff_theme['label']}» vibe — vary seasonal layering, necklines, sleeve shapes, fabrics (silk, tweed, sheer organza, washed denim, mohair, jacquard, velvet, technical nylon, etc.), tasteful color harmonies, subtle jewelry/bags/ribbons, and footwear.
2. Describe ONLY clothing, accessories, and footwear. NEVER include hair color, eye color, facial features, character name, pose, camera angle, background, or rendering/art style words (no "anime", "watercolor", "cinematic", etc.).
3. Output `prompt_en` in this EXACT format: {fmt_desc}. Keep it vivid yet concise (25–55 words / 8–16 tags).

Return STRICT JSON ONLY:
{{
  "title_zh": "富有画面感的中文穿搭名称（6-14字，如：雨后雾蓝法式针织约会裙）",
  "summary_zh": "一句话中文造型亮点（<=30字）",
  "palette": "配色关键词（如：雾霾蓝 + 燕麦奶白 + 珍珠金）",
  "prompt_en": "..."
}}"""
