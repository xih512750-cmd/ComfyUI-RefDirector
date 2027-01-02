"""
Character External Library Bridge, Lookup, Grounding & Profile Cache Service
for ComfyUI-RefDirector (services layer).
"""

from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from ..domain import character_catalog, outfit_rules
from ..infra import config, lora_meta, vlm_client

make_char_profile_key = lora_meta.make_char_profile_key


def load_external_characters() -> Tuple[List[Dict[str, Any]], List[str]]:
    dirs_to_scan = [config.get_external_library_dir()]
    shared_dir = config.get_refstyle_shared_config_dir()
    if shared_dir and (shared_dir / "external_libraries").is_dir():
        dirs_to_scan.append(shared_dir / "external_libraries")
    items: List[Dict[str, Any]] = []
    sources: List[str] = []
    seen_keys = set()

    for bc in character_catalog.BUILTIN_NATIVE_CHARACTERS:
        for k in (bc.get("name_zh"), bc.get("name_en")):
            if k:
                seen_keys.add(str(k).strip().lower())

    for lib_dir in dirs_to_scan:
        for path in sorted(lib_dir.glob("*")):
            if path.is_file() and path.suffix.lower() in (".json", ".csv"):
                added_items = character_catalog.parse_external_characters_from_file(
                    path, f"external:{path.name}", seen_keys
                )
                if added_items:
                    items.extend(added_items)
                    sources.append(f"{path.name} ({len(added_items)})")
    return items, sources


def import_external_library_content(filename: str, content_text: str, lib_type: str = "auto") -> Dict[str, Any]:
    raw_name = Path(str(filename or "custom_library.json").replace("\\", "/")).name
    stem = re.sub(r"[^a-zA-Z0-9_\-\u4e00-\u9fff]+", "_", Path(raw_name).stem).strip("_")[:48] or "custom_library"
    ext = Path(raw_name).suffix.lower()
    if ext not in (".json", ".csv"):
        return {"ok": False, "error": "仅支持导入 .json 或 .csv 格式的角色/服装词库文件。"}
    text = str(content_text or "").strip()
    if not text:
        return {"ok": False, "error": "导入文件内容为空。"}
    if len(text.encode("utf-8")) > 4 * 1024 * 1024:
        return {"ok": False, "error": "词库文件不能超过 4 MB。"}
    if ext == ".json":
        try:
            json.loads(text)
        except Exception as e:
            return {"ok": False, "error": f"JSON 格式校验失败：{e}"}
    prefix = ""
    lt = str(lib_type or "auto").strip().lower()
    if lt == "outfit" and "outfit" not in stem.lower() and "服装" not in stem:
        prefix = "outfits_"
    elif lt == "character" and "char" not in stem.lower() and "角色" not in stem:
        prefix = "chars_"
    out_path = config.get_external_library_dir() / f"{prefix}{stem}{ext}"
    out_path.write_text(text, encoding="utf-8")
    ext_chars, _ = load_external_characters()
    outfits_info = outfit_rules.list_outfits_for_ui()
    return {
        "ok": True,
        "saved_filename": out_path.name,
        "external_character_count": len(ext_chars),
        "external_outfit_count": outfits_info["external_count"],
        "message": f"✅ 已成功导入外置词库「{out_path.name}」（外置角色 {len(ext_chars)} 位 · 外置服装 {outfits_info['external_count']} 套）！",
    }


def list_all_characters_for_ui() -> Dict[str, Any]:
    base = character_catalog.list_builtin_characters_for_ui()
    ext_chars, ext_sources = load_external_characters()
    if not ext_chars:
        base["external_count"] = 0
        base["external_sources"] = []
        return base
    merged_items = list(base.get("items") or []) + ext_chars
    franchises = list(base.get("franchises") or [])
    for c in ext_chars:
        g = c.get("group") or "外置扩展库"
        if g not in franchises:
            franchises.append(g)
    base["items"] = merged_items
    base["franchises"] = franchises
    base["external_count"] = len(ext_chars)
    base["external_sources"] = ext_sources
    base["total"] = len(merged_items)
    return base


def lookup_character_for_director(
    query: str,
    *,
    base_model: str = "krea2",
    custom_base_model: str = "",
    force_civitai: bool = False,
    online_lora_only: bool = False,
) -> Dict[str, Any]:
    """Lookup character: Local Character LoRA first -> Civitai downloads (+ optional AI text profile)."""
    q = str(query or "").strip()
    if not q:
        return {"ok": False, "error": "请输入角色名。"}
    base_spec = config.resolve_base_model_spec(base_model, custom_base_model)
    bc = character_catalog.get_character_by_id(q) or character_catalog.match_builtin_character(q, q)
    if bc is None:
        ext_chars, _ = load_external_characters()
        q_low = q.lower()
        for ec in ext_chars:
            if q_low in (
                str(ec.get("id") or "").lower(),
                str(ec.get("name_zh") or "").lower(),
                str(ec.get("name_en") or "").lower(),
            ):
                bc = ec
                break

    terms = [q]
    if bc:
        terms.extend([bc.get("name_zh", ""), bc.get("name_en", ""), bc.get("danbooru_tag", "")])
    local_hit = None if force_civitai else lora_meta.find_local_char_lora(terms)
    if local_hit and not force_civitai:
        return {
            "ok": True,
            "status": "found_local",
            "name_zh": bc["name_zh"] if bc else (local_hit.get("display_name") or q),
            "name_en": bc["name_en"] if bc else q,
            "franchise": f"{bc.get('franchise_zh', '')} · {bc.get('franchise_en', '')}".strip(" ·") if bc else "本机角色 LoRA",
            "local_lora": local_hit,
            "builtin_char": {
                **bc,
                "prompt_with_outfit": character_catalog.format_character_prompt(bc, include_outfit=True),
                "prompt_identity_only": character_catalog.format_character_prompt(bc, include_outfit=False),
            } if bc else None,
        }
    if bc and not force_civitai and not online_lora_only:
        return {
            "ok": True,
            "status": "builtin_native",
            "name_zh": bc["name_zh"],
            "name_en": bc["name_en"],
            "franchise": f"{bc.get('franchise_zh', '')} · {bc.get('franchise_en', '')}".strip(" ·"),
            "builtin_char": {
                **bc,
                "prompt_with_outfit": character_catalog.format_character_prompt(bc, include_outfit=True),
                "prompt_identity_only": character_catalog.format_character_prompt(bc, include_outfit=False),
            },
            "search_links": vlm_client.build_platform_search_links(bc.get("name_en") or q, base_spec),
        }
    search_q = (bc.get("name_en") if bc else q) or q
    civ_hits = vlm_client.search_civitai_models(
        search_q, base_model=base_model, custom_base_model=custom_base_model, limit=4, strict_base=True
    )
    return {
        "ok": True,
        "status": "civitai_only",
        "name_zh": bc["name_zh"] if bc else q,
        "name_en": bc["name_en"] if bc else q,
        "franchise": f"{bc.get('franchise_zh', '')} · {bc.get('franchise_en', '')}".strip(" ·") if bc else "联网搜角色",
        "civitai_downloads": civ_hits,
        "builtin_hint": {
            "name_zh": bc["name_zh"],
            "name_en": bc["name_en"],
            "identity_anchor": bc.get("identity_anchor", ""),
            "hair_eye_lock": bc.get("hair_eye_lock", ""),
            "canonical_outfit": bc.get("canonical_outfit", ""),
        } if bc else None,
        "search_links": vlm_client.build_platform_search_links(search_q, base_spec),
    }


def load_cached_char_profile(rel_path: str = "", name: str = "") -> Optional[Dict[str, Any]]:
    key = make_char_profile_key(rel_path=rel_path, name=name)
    if not key:
        return None
    p = config.get_char_profiles_dir() / f"{key}.json"
    if not p.is_file():
        return None
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        if isinstance(data, dict) and (data.get("visual_invariants") or data.get("age_body_lock") or data.get("lore_personality")):
            return data
    except Exception:
        pass
    return None


def save_cached_char_profile(
    profile: Dict[str, Any],
    *,
    rel_path: str = "",
    name: str = "",
    source: str = "vision_auto",
) -> Dict[str, Any]:
    key = make_char_profile_key(rel_path=rel_path, name=name)
    if not key:
        return {"ok": False, "error": "缺少角色标识，无法保存档案。"}
    existing = load_cached_char_profile(rel_path=rel_path, name=name) or {}
    if existing.get("source") == "user_edited" and source != "user_edited":
        return {"ok": True, "profile_key": key, "profile": existing, "kept_user_edit": True}

    def _clean(v: Any, max_len: int = 500) -> str:
        return str(v or "").strip()[:max_len]

    merged = {
        "profile_key": key,
        "rel_path": str(rel_path or existing.get("rel_path") or "").strip(),
        "name": _clean(name or profile.get("name") or existing.get("name") or "", 120),
        "franchise": _clean(profile.get("franchise") if "franchise" in profile else existing.get("franchise"), 120),
        "visual_invariants": _clean(profile.get("visual_invariants") if "visual_invariants" in profile else existing.get("visual_invariants"), 600),
        "age_body_lock": _clean(profile.get("age_body_lock") if "age_body_lock" in profile else existing.get("age_body_lock"), 260),
        "lore_personality": _clean(profile.get("lore_personality") if "lore_personality" in profile else existing.get("lore_personality"), 420),
        "ooc_taboos": _clean(profile.get("ooc_taboos") if "ooc_taboos" in profile else existing.get("ooc_taboos"), 320),
        "summary_zh": _clean(profile.get("summary_zh") if "summary_zh" in profile else existing.get("summary_zh"), 180),
        "source": source,
        "updated_at": int(time.time()),
    }
    out_p = config.get_char_profiles_dir() / f"{key}.json"
    tmp_p = out_p.with_suffix(".json.tmp")
    tmp_p.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp_p.replace(out_p)
    return {"ok": True, "profile_key": key, "profile": merged}


def get_character_grounding_info(rel_path: str = "", name: str = "") -> Dict[str, Any]:
    """Fast local-only inspection for Step 2 UI: returns cached/built-in profile & preview availability."""
    rp = str(rel_path or "").strip()
    nm = str(name or "").strip()
    key = make_char_profile_key(rel_path=rp, name=nm)
    cached = load_cached_char_profile(rel_path=rp, name=nm)
    bc = character_catalog.match_builtin_character(nm, nm) if nm else None
    if bc is None and rp:
        stem = Path(rp.replace("\\", "/")).stem
        bc = character_catalog.match_builtin_character(stem, stem)

    has_local = False
    has_sidecar_urls = False
    has_cached_thumbs = False
    if rp:
        abs_p = lora_meta._resolve_lora_abs_path(rp)
        if abs_p is not None:
            parent, stem = abs_p.parent, abs_p.stem
            has_local = any(
                (parent / f"{stem}{s}").is_file()
                for s in (".preview.png", ".preview.jpg", ".preview.jpeg", ".preview.webp", ".png", ".jpg", ".jpeg", ".webp")
            )
            urls, _ = lora_meta._collect_sidecar_preview_urls(abs_p)
            has_sidecar_urls = len(urls) > 0
            thumbs_dir = config.get_char_profiles_dir() / "thumbs"
            has_cached_thumbs = bool(list(thumbs_dir.glob(f"{key}_*.jpg"))) if thumbs_dir.is_dir() else False

    eff_profile = cached
    if eff_profile is None and bc is not None:
        eff_profile = {
            "profile_key": key,
            "rel_path": rp,
            "name": bc.get("name_zh") or bc.get("name_en") or nm,
            "franchise": bc.get("franchise_zh") or bc.get("franchise_en") or "",
            "visual_invariants": bc.get("identity_anchor") or bc.get("hair_eye_lock") or "",
            "age_body_lock": "",
            "lore_personality": "",
            "ooc_taboos": "",
            "summary_zh": f"已内置：{bc.get('name_zh', '')}（{bc.get('franchise_zh', '')}）",
            "source": "builtin",
        }

    return {
        "ok": True,
        "profile_key": key,
        "profile": eff_profile,
        "has_cached_profile": cached is not None,
        "has_builtin_match": bc is not None,
        "has_local_preview": has_local,
        "has_sidecar_urls": has_sidecar_urls,
        "has_cached_thumbs": has_cached_thumbs,
        "can_auto_vision": bool(has_local or has_cached_thumbs or has_sidecar_urls or bool(rp)),
    }


def list_cached_char_profiles() -> Dict[str, Any]:
    """List all saved character appearance/height/lore profiles in char_profiles/ for the Profile Book UI."""
    pdir = config.get_char_profiles_dir()
    thumbs_dir = pdir / "thumbs"
    items: List[Dict[str, Any]] = []
    if pdir.is_dir():
        for fp in sorted(pdir.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True):
            try:
                data = json.loads(fp.read_text(encoding="utf-8"))
                if not isinstance(data, dict):
                    continue
                key = str(data.get("profile_key") or fp.stem).strip()
                rp = str(data.get("rel_path") or "").strip()
                has_t = False
                if rp and lora_meta.find_local_lora_thumb_path(rp) is not None:
                    has_t = True
                elif thumbs_dir.is_dir() and bool(list(thumbs_dir.glob(f"{key}_*.jpg"))):
                    has_t = True
                items.append({
                    "profile_key": key,
                    "rel_path": rp,
                    "name": str(data.get("name") or key).strip(),
                    "franchise": str(data.get("franchise") or "").strip(),
                    "age_body_lock": str(data.get("age_body_lock") or "").strip(),
                    "visual_invariants": str(data.get("visual_invariants") or "").strip(),
                    "lore_personality": str(data.get("lore_personality") or "").strip(),
                    "ooc_taboos": str(data.get("ooc_taboos") or "").strip(),
                    "summary_zh": str(data.get("summary_zh") or "").strip(),
                    "source": str(data.get("source") or "vision_auto").strip(),
                    "updated_at": int(data.get("updated_at") or fp.stat().st_mtime),
                    "has_thumb": has_t,
                })
            except Exception:
                continue
    return {"ok": True, "total": len(items), "items": items}


def delete_cached_char_profile(profile_key: str) -> Dict[str, Any]:
    """Safely delete a cached character profile JSON (loopback-only route)."""
    key = str(profile_key or "").strip()
    if not key or not lora_meta._SAFE_PROFILE_KEY_RE.match(key):
        return {"ok": False, "error": "无效的角色档案键名。"}
    pdir = config.get_char_profiles_dir().resolve()
    target = (pdir / f"{key}.json").resolve()
    if target.parent != pdir or not target.is_file():
        return {"ok": False, "error": "未找到对应的角色外貌档案。"}
    try:
        target.unlink()
        return {"ok": True, "deleted": key}
    except Exception as e:
        return {"ok": False, "error": f"删除失败：{e}"}
