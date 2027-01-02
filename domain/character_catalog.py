"""
Curated Built-In Character Anchor Catalog & External Character Record Normalization
for ComfyUI-RefDirector (domain layer).

Loads the 136 built-in character definitions from `assets/data/builtin_characters.json`.
"""

from __future__ import annotations

import csv
import io
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from ..infra import config

_BUILTIN_CHAR_JSON_PATH = config.PLUGIN_DIR / "assets" / "data" / "builtin_characters.json"

_DEFAULT_FIDELITY_LABELS_ZH: Dict[str, str] = {
    "high": "高度还原",
    "medium": "中度还原",
}

_DEFAULT_MAJOR_GROUPS: Dict[str, str] = {
    "VOCALOID": "VOCALOID",
    "Vsinger": "VOCALOID",
    "原神": "原神",
    "崩坏：星穹铁道": "崩坏：星穹铁道",
    "鸣潮": "鸣潮",
    "绝区零": "绝区零",
    "明日方舟": "明日方舟",
    "蔚蓝档案": "蔚蓝档案",
    "Fate": "Fate",
}


def _load_builtin_catalog_data() -> Dict[str, Any]:
    if not _BUILTIN_CHAR_JSON_PATH.is_file():
        return {
            "fidelity_labels_zh": dict(_DEFAULT_FIDELITY_LABELS_ZH),
            "major_groups": dict(_DEFAULT_MAJOR_GROUPS),
            "characters": [],
        }
    try:
        raw = json.loads(_BUILTIN_CHAR_JSON_PATH.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return raw
    except Exception:
        pass
    return {
        "fidelity_labels_zh": dict(_DEFAULT_FIDELITY_LABELS_ZH),
        "major_groups": dict(_DEFAULT_MAJOR_GROUPS),
        "characters": [],
    }


_CATALOG_DATA = _load_builtin_catalog_data()

FIDELITY_LABELS_ZH: Dict[str, str] = dict(_CATALOG_DATA.get("fidelity_labels_zh") or _DEFAULT_FIDELITY_LABELS_ZH)
_MAJOR_GROUPS: Dict[str, str] = dict(_CATALOG_DATA.get("major_groups") or _DEFAULT_MAJOR_GROUPS)
BUILTIN_NATIVE_CHARACTERS: List[Dict[str, Any]] = list(_CATALOG_DATA.get("characters") or [])


def _norm_key(s: str) -> str:
    return re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "", str(s or "").lower())


def _build_lookup_tables() -> Dict[str, List[Dict[str, Any]]]:
    by_norm: Dict[str, List[Dict[str, Any]]] = {}

    def _add(k: str, ch: Dict[str, Any]) -> None:
        if not k:
            return
        bucket = by_norm.setdefault(k, [])
        if all(x["id"] != ch["id"] for x in bucket):
            bucket.append(ch)

    for ch in BUILTIN_NATIVE_CHARACTERS:
        keys = [ch["id"], ch["name_zh"], ch["name_en"], ch["danbooru_tag"]] + list(ch.get("aliases") or [])
        for k in keys:
            _add(_norm_key(k), ch)
            base_k = re.sub(r"\s*\([^)]*\)\s*", "", str(k or "")).strip()
            nb = _norm_key(base_k)
            if nb and len(nb) >= 3:
                _add(nb, ch)
    return by_norm


_LOOKUP_BY_NORM: Dict[str, List[Dict[str, Any]]] = _build_lookup_tables()
_BY_ID: Dict[str, Dict[str, Any]] = {ch["id"]: ch for ch in BUILTIN_NATIVE_CHARACTERS}


def get_character_by_id(char_id: str) -> Optional[Dict[str, Any]]:
    ch = _BY_ID.get(str(char_id or "").strip())
    return dict(ch) if ch else None


def match_builtin_character(
    name_zh: str = "",
    name_en: str = "",
    aliases: Sequence[str] = (),
    franchise_zh: str = "",
    franchise_en: str = "",
) -> Optional[Dict[str, Any]]:
    """
    Strictly match a recognized or user-queried character against the curated
    high-fidelity (`high`) and medium-fidelity (`medium`) built-in roster.
    Disambiguates same-name characters across franchises (e.g. Asuna SAO vs Blue Archive).
    """
    raw_candidates = [name_zh, name_en] + list(aliases or [])
    fran_hint = _norm_key(f"{franchise_zh} {franchise_en}")

    hits: List[Dict[str, Any]] = []
    seen_ids = set()
    for raw in raw_candidates:
        s = str(raw or "").strip()
        if not s:
            continue
        nk = _norm_key(s)
        if not nk:
            continue
        if nk in _LOOKUP_BY_NORM:
            for ch in _LOOKUP_BY_NORM[nk]:
                if ch["id"] not in seen_ids:
                    seen_ids.add(ch["id"])
                    hits.append(ch)
            continue
        has_cjk = bool(re.search(r"[\u4e00-\u9fff]", nk))
        if (has_cjk and len(nk) >= 2) or (not has_cjk and len(nk) >= 4):
            for ch in BUILTIN_NATIVE_CHARACTERS:
                if ch["id"] in seen_ids:
                    continue
                ch_keys = [_norm_key(ch["name_zh"]), _norm_key(ch["name_en"])] + [
                    _norm_key(a) for a in (ch.get("aliases") or [])
                ]
                if any(nk == ck or (len(nk) >= 3 and ck and nk in ck) for ck in ch_keys if ck):
                    seen_ids.add(ch["id"])
                    hits.append(ch)

    if not hits:
        return None
    if len(hits) == 1:
        hit = hits[0]
        if fran_hint:
            hf = _norm_key(f"{hit['franchise_zh']} {hit['franchise_en']}")
            short_query = all(len(_norm_key(x)) <= 6 for x in raw_candidates if x)
            if short_query and hf and (hf not in fran_hint) and (fran_hint not in hf):
                return None
        return dict(hit)

    if fran_hint:
        for ch in hits:
            hf = _norm_key(f"{ch['franchise_zh']} {ch['franchise_en']}")
            if hf and (hf in fran_hint or fran_hint in hf):
                return dict(ch)
    hits.sort(key=lambda c: 0 if c.get("fidelity") == "high" else 1)
    return dict(hits[0])


def format_character_prompt(
    ch: Dict[str, Any],
    base_model: str = "krea2",
    include_outfit: bool = True,
) -> str:
    """
    Build a high-fidelity character prompt string adapted to the active base model:
      - Krea 2 / Flux / Z-Image / All / Custom: rich natural-language identity anchor (+ optional canonical outfit)
      - NAI: Danbooru character tag (+ concise visual cue)
      - Illustrious / NoobAI / Pony / SDXL / MOSS: Danbooru tag + compact identity cue
    """
    bid = str(base_model or "krea2").strip().lower()
    if bid in ("nai", "novelai", "nai (novelai v4/v4.5)"):
        return str(ch.get("danbooru_tag") or ch.get("name_en") or "").strip()

    if bid in ("illustrious", "noobai", "pony", "sdxl", "sdxl 1.0", "sd15", "sd 1.5", "moss", "moss-image"):
        parts = [str(ch.get("danbooru_tag") or "").strip(), str(ch.get("hair_eye_lock") or "").strip()]
        if include_outfit and ch.get("canonical_outfit"):
            parts.append(str(ch["canonical_outfit"]).strip())
        return ", ".join(p for p in parts if p)

    anchor = str(ch.get("identity_anchor") or "").strip()
    outfit = str(ch.get("canonical_outfit") or "").strip() if include_outfit else ""
    if anchor and outfit:
        return f"{anchor}; wearing {outfit}"
    return anchor


def list_builtin_characters_for_ui() -> Dict[str, Any]:
    """Return grouped summary of built-in high-fidelity & medium-fidelity characters for the sidebar picker."""
    franchises: List[str] = []
    items: List[Dict[str, Any]] = []
    high_count = 0
    medium_count = 0
    for ch in BUILTIN_NATIVE_CHARACTERS:
        fz = ch["franchise_zh"]
        grp = _MAJOR_GROUPS.get(fz, "经典日漫 / 游戏")
        if grp not in franchises:
            franchises.append(grp)
        fid = ch.get("fidelity", "high")
        if fid == "medium":
            medium_count += 1
        else:
            high_count += 1
        items.append({
            "id": ch["id"],
            "name_zh": ch["name_zh"],
            "name_en": ch["name_en"],
            "franchise_zh": fz,
            "franchise_en": ch["franchise_en"],
            "group": grp,
            "fidelity": fid,
            "fidelity_label": ch.get("fidelity_label") or FIDELITY_LABELS_ZH.get(fid, "高度还原"),
            "danbooru_tag": ch["danbooru_tag"],
            "hair_eye_lock": ch["hair_eye_lock"],
            "identity_anchor": ch["identity_anchor"],
            "canonical_outfit": ch["canonical_outfit"],
            "aliases": ch["aliases"],
        })
    return {
        "ok": True,
        "total": len(items),
        "high_count": high_count,
        "medium_count": medium_count,
        "franchises": franchises,
        "items": items,
    }


def _normalize_external_char_record(raw: Dict[str, Any], source_label: str, idx: int) -> Optional[Dict[str, Any]]:
    name_zh = str(raw.get("name_zh") or raw.get("name") or raw.get("名称") or raw.get("角色") or "").strip()
    name_en = str(raw.get("name_en") or raw.get("english") or raw.get("英文名") or "").strip()
    id_anchor = str(raw.get("identity_anchor") or raw.get("prompt") or raw.get("prompt_en") or raw.get("提示词") or raw.get("tags") or "").strip()
    if not (name_zh or name_en) or not id_anchor:
        return None
    outfit_anchor = str(raw.get("outfit_anchor") or raw.get("outfit") or raw.get("服装") or "").strip()
    fran_zh = str(raw.get("franchise_zh") or raw.get("franchise") or raw.get("series") or raw.get("作品") or "外置扩展库").strip()
    fran_en = str(raw.get("franchise_en") or "").strip()
    aliases_raw = raw.get("aliases") or raw.get("别名") or []
    if isinstance(aliases_raw, str):
        aliases = [x.strip() for x in re.split(r"[,，;/|]+", aliases_raw) if x.strip()]
    elif isinstance(aliases_raw, list):
        aliases = [str(x).strip() for x in aliases_raw if str(x).strip()]
    else:
        aliases = []
    cid = str(raw.get("id") or f"ext_ch_{idx}_{re.sub(r'[^a-zA-Z0-9]+', '_', (name_en or name_zh).lower())[:24]}").strip()
    danbooru_tag = str(raw.get("danbooru_tag") or name_en.lower().replace(" ", "_")).strip()
    hair_eye_lock = str(raw.get("hair_eye_lock") or id_anchor[:72]).strip()
    return {
        "id": cid,
        "name_zh": name_zh or name_en,
        "name_en": name_en or name_zh,
        "franchise_zh": fran_zh,
        "franchise_en": fran_en,
        "group": fran_zh,
        "fidelity": "external",
        "fidelity_label": "外置扩展",
        "danbooru_tag": danbooru_tag,
        "aliases": list(dict.fromkeys([name_zh, name_en] + aliases)),
        "identity_anchor": id_anchor,
        "canonical_outfit": outfit_anchor,
        "hair_eye_lock": hair_eye_lock,
        "prompt_with_outfit": f"{id_anchor}, {outfit_anchor}" if outfit_anchor else id_anchor,
        "prompt_identity_only": id_anchor,
        "source": source_label,
    }


normalize_external_char_record = _normalize_external_char_record


def parse_external_characters_from_file(path: Path, src_tag: str, seen_keys: set) -> List[Dict[str, Any]]:
    """Parse external JSON/CSV character records, skipping outfit-only files and deduplicating against seen_keys."""
    low = path.name.lower()
    if any(k in low for k in ("outfit", "服装", "cloth")) and "char" not in low and "角色" not in low:
        return []
    added_items: List[Dict[str, Any]] = []
    try:
        if path.suffix.lower() == ".json":
            data = json.loads(path.read_text(encoding="utf-8"))
            rows = (
                data.get("characters")
                if isinstance(data, dict) and isinstance(data.get("characters"), list)
                else (data if isinstance(data, list) else [])
            )
            for idx, row in enumerate(rows):
                if not isinstance(row, dict):
                    continue
                rec = _normalize_external_char_record(row, src_tag, idx)
                if not rec:
                    continue
                k1, k2 = rec["name_zh"].lower(), rec["name_en"].lower()
                if k1 in seen_keys or k2 in seen_keys:
                    continue
                seen_keys.add(k1)
                seen_keys.add(k2)
                added_items.append(rec)
        elif path.suffix.lower() == ".csv":
            text = path.read_text(encoding="utf-8-sig")
            for idx, row in enumerate(csv.DictReader(io.StringIO(text))):
                rec = _normalize_external_char_record(dict(row), src_tag, idx)
                if not rec:
                    continue
                k1, k2 = rec["name_zh"].lower(), rec["name_en"].lower()
                if k1 in seen_keys or k2 in seen_keys:
                    continue
                seen_keys.add(k1)
                seen_keys.add(k2)
                added_items.append(rec)
    except Exception:
        return []
    return added_items
