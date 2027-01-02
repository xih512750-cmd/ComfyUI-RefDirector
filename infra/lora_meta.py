"""
Local LoRA Path Resolution, Sidecar Metadata Parsing & Preview Image Grounding
for ComfyUI-RefDirector (infra layer).

Handles filesystem & Civitai SHA256 lookup cleanly with ZERO imports from domain/services/api.
"""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import requests
from PIL import Image, ImageOps

from . import config

_NOISE_TRIGGER_TOKENS = {
    "masterpiece", "best quality", "very aesthetic", "high quality", "absurdres",
    "style", "lighting", "contrast", "shadows", "highlights", "dramatic", "dark",
    "illuminated", "evocative", "volumetric", "oil painting", "brushstroke",
    "comical_expression", "1girl", "1boy", "solo", "anime", "illustration",
}

_LOCAL_CHAR_DIR_RE = re.compile(
    r"(?:^|[/\\])(?:01_角色|角色|人物|characters?|char|cos[^/\\]*|refdirector_characters)(?:[/\\]|$)",
    re.IGNORECASE,
)
_LOCAL_EXPR_RE = re.compile(
    r"(?:better[-_ ]?expression|comical[-_ ]?expression|facial[-_ ]?expr|emotion[-_ ]?slider|表情)",
    re.IGNORECASE,
)
_LOCAL_TOOL_DIR_RE = re.compile(
    r"(?:^|[/\\])(?:08_功能与工具|工具|tools?|sliders?|utility)(?:[/\\]|$)",
    re.IGNORECASE,
)
_VIDEO_EXT_RE = re.compile(r"\.(?:mp4|webm|mov|avi|mkv)(?:\?|$)", re.IGNORECASE)
_SAFE_PROFILE_KEY_RE = re.compile(r"^[A-Za-z0-9_\-\u4e00-\u9fff]{3,80}$")

RECOMMENDED_EXPRESSION_LORA: Dict[str, Any] = {
    "model_id": 3072027,
    "version_id": 3506157,
    "name": "Better Expression（自然到夸张微表情 & 侧面视角修正）",
    "filename": "better-expression-krea2-v1-1-krea-2-base-epoch-09.safetensors",
    "base_model": "Krea 2",
    "civitai_url": "https://civitai.com/models/3072027?modelVersionId=3506157",
    "download_url": "https://civitai.com/api/download/models/3506157",
    "trained_words": ["comical_expression"],
    "recommended_weight": 0.72,
}


def make_char_profile_key(rel_path: str = "", name: str = "") -> str:
    """Stable filename-safe cache key for a character LoRA or named character."""
    rp = str(rel_path or "").strip()
    if rp:
        base = os.path.basename(rp.replace("\\", "/")).lower()
        stem = re.sub(r"[^a-z0-9\u4e00-\u9fff_-]+", "_", Path(base).stem).strip("_")[:36] or "char"
        h = hashlib.sha1(base.encode("utf-8")).hexdigest()[:10]
        return f"lora_{stem}_{h}"
    nm = str(name or "").strip().lower()
    if nm:
        slug = re.sub(r"[^a-z0-9\u4e00-\u9fff_-]+", "_", nm).strip("_")[:36] or "char"
        h = hashlib.sha1(nm.encode("utf-8")).hexdigest()[:10]
        return f"name_{slug}_{h}"
    return ""


def _get_all_local_lora_files() -> List[str]:
    """List all local .safetensors LoRAs (uses ComfyUI folder_paths with filesystem fallback)."""
    try:
        import folder_paths  # type: ignore

        files = list(folder_paths.get_filename_list("loras") or [])
        if files:
            return files
    except Exception:
        pass
    root = config._find_comfy_root()
    if root is None:
        return []
    lroot = root / "models" / "loras"
    if not lroot.is_dir():
        return []
    out: List[str] = []
    for p in sorted(lroot.rglob("*.safetensors")):
        try:
            out.append(str(p.relative_to(lroot)))
        except Exception:
            pass
    return out


def _strip_lora_ext(name: str) -> str:
    return re.sub(r"\.(?:safetensors|pt|ckpt)$", "", str(name or "").strip(), flags=re.IGNORECASE)


def _resolve_lora_abs_path(rel_path: str) -> Optional[Path]:
    """Resolve a LoRA path from canvas loaders (supports exact path, extension-less LoraManager names with dots like v1.0, and bare stems)."""
    root = config._find_comfy_root()
    if root is None or not rel_path:
        return None
    lroot = root / "models" / "loras"
    raw = str(rel_path).strip().replace("\\", "/")
    cand = lroot / raw
    if cand.is_file():
        return cand
    if not re.search(r"\.(?:safetensors|pt|ckpt)$", raw, re.IGNORECASE):
        for ext in (".safetensors", ".pt", ".ckpt"):
            c2 = lroot / (raw + ext)
            if c2.is_file():
                return c2
    raw_low = raw.lower()
    raw_noext = _strip_lora_ext(raw_low)
    base_low = os.path.basename(raw_low)
    stem_low = _strip_lora_ext(base_low)
    for f_rel in _get_all_local_lora_files():
        f_pos = f_rel.replace("\\", "/").lower()
        f_noext = _strip_lora_ext(f_pos)
        f_base = os.path.basename(f_pos)
        f_stem = _strip_lora_ext(f_base)
        if f_pos == raw_low or f_noext == raw_noext or f_base == base_low or f_stem == stem_low:
            hit = lroot / f_rel
            if hit.is_file():
                return hit
    return None


def _extract_clean_triggers_from_sidecar(data: Dict[str, Any], max_items: int = 4) -> List[str]:
    """Safely extract concise real trigger words from .info / .civitai.info / .rgthree-info.json.
    Handles rgthree dict entries (`{'word': ..., 'civitai': True, 'user': True, 'metadata': True}`)
    and strictly ignores `metadata: True` training-dataset captions!"""
    candidates: List[str] = []
    seen = set()

    def _push(raw_word: Any) -> None:
        s = str(raw_word or "").strip().strip(",")
        if not s:
            return
        if (s.startswith("{") and ("'word'" in s or '"word"' in s)) or "\n" in s:
            return
        if len(s) > 48 or len(s.split()) > 5:
            return
        low = s.lower()
        if low in _NOISE_TRIGGER_TOKENS or low in seen:
            return
        seen.add(low)
        candidates.append(s)

    def _ingest(val: Any) -> None:
        if isinstance(val, list):
            for entry in val:
                if isinstance(entry, dict):
                    is_explicit = bool(entry.get("user") or entry.get("civitai"))
                    is_meta_only = bool(entry.get("metadata")) and not is_explicit
                    if is_meta_only:
                        continue
                    w = entry.get("word") or entry.get("text") or ""
                    for part in re.split(r"[,;\n]+", str(w)):
                        _push(part)
                elif isinstance(entry, str):
                    for part in re.split(r"[,;\n]+", entry):
                        _push(part)
        elif isinstance(val, str):
            for part in re.split(r"[,;\n]+", val):
                _push(part)

    _ingest(data.get("trainedWords"))
    _ingest(data.get("trained_words"))
    _ingest(data.get("activation text"))
    _ingest(data.get("activation_text"))
    civ_direct = data.get("civitai") if isinstance(data.get("civitai"), dict) else None
    if isinstance(civ_direct, dict):
        _ingest(civ_direct.get("trainedWords"))
    civ_block = (data.get("raw") or {}).get("civitai") if isinstance(data.get("raw"), dict) else None
    if isinstance(civ_block, dict):
        _ingest(civ_block.get("trainedWords"))
    return candidates[:max_items]


def _read_lora_sidecar_meta(rel_path: str) -> Dict[str, Any]:
    """Read local display name, clean trainedWords triggers, tags & notes from sidecar .info / .civitai.info / .rgthree-info.json / .metadata.json (LoraManager)."""
    stem = Path(str(rel_path or "").replace("\\", "/")).stem
    out: Dict[str, Any] = {
        "rel_path": rel_path,
        "filename": os.path.basename(str(rel_path or "").replace("\\", "/")),
        "display_name": stem,
        "triggers": [],
        "tags": [],
        "note": "",
    }
    abs_p = _resolve_lora_abs_path(rel_path)
    if abs_p is None:
        return out
    out["filename"] = abs_p.name
    root = config._find_comfy_root()
    if root is not None:
        try:
            out["rel_path"] = str(abs_p.relative_to(root / "models" / "loras"))
        except Exception:
            pass
    for suf in (".metadata.json", ".info", ".civitai.info", ".safetensors.rgthree-info.json"):
        sp = abs_p.with_suffix(suf) if not suf.startswith(".safetensors") else Path(str(abs_p) + suf[len(".safetensors"):])
        if not sp.is_file():
            continue
        try:
            data = json.loads(sp.read_text(encoding="utf-8", errors="ignore"))
            if not isinstance(data, dict):
                continue
            civ_direct = data.get("civitai") if isinstance(data.get("civitai"), dict) else {}
            name_cand = str(
                data.get("anomalous_custom_name")
                or data.get("model_name")
                or (data.get("model") or {}).get("name")
                or (civ_direct.get("model") or {}).get("name")
                or (((data.get("raw") or {}).get("civitai") or {}).get("model") or {}).get("name")
                or data.get("name")
                or ""
            ).strip()
            if name_cand and out["display_name"] == stem:
                out["display_name"] = name_cand
            for ws in _extract_clean_triggers_from_sidecar(data, max_items=4):
                if ws not in out["triggers"] and len(out["triggers"]) < 4:
                    out["triggers"].append(ws)
            for tag_src in (
                data.get("tags"),
                (data.get("model") or {}).get("tags") if isinstance(data.get("model"), dict) else None,
                (civ_direct.get("model") or {}).get("tags") if isinstance(civ_direct.get("model"), dict) else None,
            ):
                if isinstance(tag_src, list):
                    for tg in tag_src:
                        ts = str(tg or "").strip().lower()
                        if ts and ts not in out["tags"] and len(out["tags"]) < 12:
                            out["tags"].append(ts)
            note = str(data.get("anomalous_custom_notes") or data.get("notes") or "").strip()
            if note and not out["note"]:
                out["note"] = note[:240]
        except Exception:
            continue
    return out


def get_expression_lora_status() -> Dict[str, Any]:
    """Detect whether the recommended micro-expression enhancement LoRA is installed locally."""
    files = _get_all_local_lora_files()
    best_rel = ""
    best_score = 0
    for rel in files:
        fn = os.path.basename(rel).lower()
        sc = 0
        if "better-expression" in fn or "better_expression" in fn:
            sc = 100
        elif _LOCAL_EXPR_RE.search(rel):
            sc = 60
        if sc > best_score:
            best_score = sc
            best_rel = rel
    if best_rel:
        meta = _read_lora_sidecar_meta(best_rel)
        return {
            "ok": True,
            "installed": True,
            "rel_path": best_rel,
            "filename": meta["filename"],
            "display_name": meta["display_name"],
            "triggers": meta["triggers"],
            "recommended_weight": 0.72,
            "civitai_info": dict(RECOMMENDED_EXPRESSION_LORA),
        }
    return {
        "ok": True,
        "installed": False,
        "rel_path": "",
        "filename": RECOMMENDED_EXPRESSION_LORA["filename"],
        "display_name": RECOMMENDED_EXPRESSION_LORA["name"],
        "triggers": list(RECOMMENDED_EXPRESSION_LORA["trained_words"]),
        "recommended_weight": 0.72,
        "civitai_info": dict(RECOMMENDED_EXPRESSION_LORA),
    }


def find_local_lora_thumb_path(rel_path: str = "", profile_key: str = "") -> Optional[Path]:
    """Safely locate a local sibling preview image or cached showcase thumbnail for a LoRA (zero path traversal)."""
    rp = str(rel_path or "").strip()
    if rp and ".." not in rp.replace("\\", "/").split("/"):
        abs_p = _resolve_lora_abs_path(rp)
        if abs_p is not None:
            parent = abs_p.parent
            stem = abs_p.stem
            for suf in (".preview.webp", ".preview.jpg", ".preview.jpeg", ".preview.png", ".webp", ".jpg", ".jpeg", ".png"):
                cp = parent / f"{stem}{suf}"
                if cp.is_file():
                    try:
                        if cp.resolve().parent == parent.resolve():
                            return cp
                    except Exception:
                        continue
    key = str(profile_key or "").strip()
    if key and not _SAFE_PROFILE_KEY_RE.match(key):
        key = ""
    if not key and rp:
        key = make_char_profile_key(rel_path=rp)
    if key:
        thumbs_dir = config.get_char_profiles_dir() / "thumbs"
        if thumbs_dir.is_dir():
            hits = sorted(thumbs_dir.glob(f"{key}_*.jpg"))
            if hits and hits[0].is_file():
                return hits[0]
    return None


def list_local_character_loras(query: str = "", include_all: bool = False) -> Dict[str, Any]:
    """List local .safetensors LoRAs from ComfyUI/models/loras/, prioritizing character subfolders."""
    files = _get_all_local_lora_files()
    q_low = str(query or "").strip().lower()
    char_items: List[Dict[str, Any]] = []
    other_items: List[Dict[str, Any]] = []
    for rel in files:
        norm = rel.replace("\\", "/")
        is_char_dir = bool(_LOCAL_CHAR_DIR_RE.search(norm))
        if not include_all and not is_char_dir and not q_low:
            continue
        fn = os.path.basename(norm)
        folder = os.path.dirname(norm) or "根目录"
        if q_low and q_low not in norm.lower():
            continue
        meta = _read_lora_sidecar_meta(rel)
        rec = {
            "rel_path": rel,
            "filename": fn,
            "display_name": meta["display_name"],
            "folder": folder,
            "triggers": meta["triggers"],
            "is_char_folder": is_char_dir,
            "has_thumb": find_local_lora_thumb_path(rel) is not None,
            "default_weight": 0.80,
        }
        if is_char_dir:
            char_items.append(rec)
        elif include_all or q_low:
            other_items.append(rec)
    if not char_items and not other_items and not q_low and files:
        for rel in files[:80]:
            norm = rel.replace("\\", "/")
            meta = _read_lora_sidecar_meta(rel)
            other_items.append({
                "rel_path": rel,
                "filename": os.path.basename(norm),
                "display_name": meta["display_name"],
                "folder": os.path.dirname(norm) or "根目录",
                "triggers": meta["triggers"],
                "is_char_folder": False,
                "has_thumb": find_local_lora_thumb_path(rel) is not None,
                "default_weight": 0.80,
            })
    merged = (char_items + other_items)[:100]
    return {
        "ok": True,
        "char_folder_count": len(char_items),
        "total_local_loras": len(files),
        "items": merged,
    }


def inspect_local_loras_metadata(rel_paths: Sequence[str]) -> Dict[str, Any]:
    """Return enriched display names, triggers, resolved .safetensors paths & auto-classified roles for canvas-mounted LoRAs."""
    all_files = _get_all_local_lora_files()
    by_posix_noext = {_strip_lora_ext(f.replace("\\", "/").lower()): f for f in all_files}
    by_base = {os.path.basename(f).lower(): f for f in all_files}
    by_stem = {_strip_lora_ext(os.path.basename(f).lower()): f for f in all_files}
    results: Dict[str, Dict[str, Any]] = {}
    for raw in rel_paths or []:
        s = str(raw or "").strip()
        if not s:
            continue
        s_pos = s.replace("\\", "/").lower()
        s_noext = _strip_lora_ext(s_pos)
        s_base = os.path.basename(s_pos)
        s_stem = _strip_lora_ext(s_base)
        if _resolve_lora_abs_path(s):
            resolved = s
        else:
            resolved = by_posix_noext.get(s_noext) or by_base.get(s_base) or by_stem.get(s_stem) or s
        meta = _read_lora_sidecar_meta(resolved)
        eff_rel = meta.get("rel_path") or resolved
        norm = eff_rel.replace("\\", "/")
        meta_tags = set(meta.get("tags") or [])
        if _LOCAL_CHAR_DIR_RE.search(norm) or ("character" in meta_tags and "style" not in meta_tags):
            role = "character"
        elif _LOCAL_EXPR_RE.search(norm) or _LOCAL_EXPR_RE.search(meta["display_name"]):
            role = "expression"
        elif _LOCAL_TOOL_DIR_RE.search(norm):
            role = "tool"
        else:
            role = "style"
        meta["resolved_rel_path"] = eff_rel
        meta["suggested_role"] = role
        meta["has_thumb"] = find_local_lora_thumb_path(eff_rel) is not None
        results[s] = meta
    return {"ok": True, "items": results}


def find_local_char_lora(terms: Sequence[str]) -> Optional[Dict[str, Any]]:
    lora_files = _get_all_local_lora_files()
    norm_terms = [re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "", str(t or "").lower()) for t in terms if str(t or "").strip()]
    norm_terms = [t for t in norm_terms if len(t) >= 2]
    if not norm_terms:
        return None
    best = None
    best_score = 0
    for rel in lora_files:
        norm_rel = re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "", rel.lower())
        norm_fn = re.sub(r"[^a-z0-9\u4e00-\u9fff]+", "", os.path.basename(rel).lower())
        score = 0
        for t in norm_terms:
            if t in norm_fn:
                score = max(score, 100 + len(t))
            elif t in norm_rel:
                score = max(score, 60 + len(t))
        if score > 0 and _LOCAL_CHAR_DIR_RE.search(rel.replace("\\", "/")):
            score += 25
        if score > best_score:
            best_score = score
            best = rel
    if not best:
        return None
    meta = _read_lora_sidecar_meta(best)
    return {
        "rel_path": best,
        "filename": meta["filename"],
        "display_name": meta["display_name"],
        "strength_model": 0.80,
        "strength_clip": 0.80,
        "triggers": meta["triggers"],
    }


def _collect_sidecar_preview_urls(abs_lora_path: Path) -> Tuple[List[str], str]:
    """Read preview image URLs & sha256 from sidecar .metadata.json (LoraManager) / .rgthree-info.json / .civitai.info / .info."""
    urls: List[str] = []
    seen = set()
    sha256_hex = ""
    for suf in (".metadata.json", ".safetensors.rgthree-info.json", ".civitai.info", ".info"):
        sp = abs_lora_path.with_suffix(suf) if not suf.startswith(".safetensors") else Path(str(abs_lora_path) + suf[len(".safetensors"):])
        if not sp.is_file():
            continue
        try:
            data = json.loads(sp.read_text(encoding="utf-8", errors="ignore"))
            if not isinstance(data, dict):
                continue
            if not sha256_hex:
                sha_cand = str(data.get("sha256") or "").strip()
                if not sha_cand and isinstance(data.get("files"), list) and data["files"]:
                    hashes = (data["files"][0] or {}).get("hashes") or {}
                    sha_cand = str(hashes.get("SHA256") or "").strip()
                if len(sha_cand) >= 32:
                    sha256_hex = sha_cand
            img_lists = []
            if isinstance(data.get("images"), list):
                img_lists.append(data["images"])
            civ_direct = data.get("civitai") if isinstance(data.get("civitai"), dict) else None
            if isinstance(civ_direct, dict) and isinstance(civ_direct.get("images"), list):
                img_lists.append(civ_direct["images"])
            raw_civ = (data.get("raw") or {}).get("civitai") if isinstance(data.get("raw"), dict) else None
            if isinstance(raw_civ, dict) and isinstance(raw_civ.get("images"), list):
                img_lists.append(raw_civ["images"])
            for lst in img_lists:
                sorted_imgs = sorted(
                    [x for x in lst if isinstance(x, dict) and x.get("url")],
                    key=lambda x: (int(x.get("nsfwLevel", 1) or 1) > 2, int(x.get("nsfwLevel", 1) or 1)),
                )
                for im_obj in sorted_imgs:
                    u = str(im_obj.get("url") or "").strip()
                    if not u or u in seen or _VIDEO_EXT_RE.search(u):
                        continue
                    if str(im_obj.get("type") or "").lower() == "video":
                        continue
                    if config.is_valid_http_url(u):
                        seen.add(u)
                        urls.append(u)
        except Exception:
            continue
    return urls[:6], sha256_hex


def _download_image_pil(url: str, timeout: int = 12) -> Optional[Image.Image]:
    if not config.is_valid_http_url(url):
        return None
    cfg = config.load_raw_config()
    custom_p = config.get_requests_proxies(cfg)
    proxy_opts = [custom_p, None, {"http": "", "https": ""}] if custom_p else [None, {"http": "", "https": ""}]
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ComfyUI-RefDirector/1.2"}
    for prx in proxy_opts:
        try:
            r = requests.get(url, headers=headers, proxies=prx, timeout=timeout)
            if r.status_code == 200 and r.content and len(r.content) > 512:
                im = Image.open(io.BytesIO(r.content))
                im = ImageOps.exif_transpose(im).convert("RGB")
                if max(im.size) > 768:
                    im.thumbnail((768, 768), Image.Resampling.LANCZOS)
                return im
        except Exception:
            continue
    return None


def _lookup_civitai_preview_urls_by_sha256(abs_lora_path: Path, known_sha256: str = "") -> List[str]:
    """Tier-4 bare .safetensors fallback: look up official Civitai showcase images by file SHA256."""
    sha = str(known_sha256 or "").strip()
    if not sha and abs_lora_path.is_file():
        try:
            h = hashlib.sha256()
            with abs_lora_path.open("rb") as f:
                while True:
                    chunk = f.read(1024 * 1024)
                    if not chunk:
                        break
                    h.update(chunk)
            sha = h.hexdigest()
        except Exception:
            return []
    if len(sha) < 32:
        return []
    url = f"https://civitai.com/api/v1/model-versions/by-hash/{sha}"
    cfg = config.load_raw_config()
    custom_p = config.get_requests_proxies(cfg)
    proxy_opts = [custom_p, None, {"http": "", "https": ""}] if custom_p else [None, {"http": "", "https": ""}]
    headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ComfyUI-RefDirector/1.2"}
    for prx in proxy_opts:
        try:
            r = requests.get(url, headers=headers, proxies=prx, timeout=10)
            if r.status_code == 200:
                data = r.json()
                imgs = data.get("images") if isinstance(data, dict) else []
                out: List[str] = []
                for im in imgs or []:
                    if not isinstance(im, dict):
                        continue
                    u = str(im.get("url") or "").strip()
                    if u and not _VIDEO_EXT_RE.search(u) and str(im.get("type") or "").lower() != "video":
                        out.append(u)
                return out[:4]
            if r.status_code == 404:
                return []
        except Exception:
            continue
    return []


def resolve_character_lora_preview_images(
    rel_path: str,
    *,
    max_images: int = 2,
    allow_network: bool = True,
) -> Tuple[List[Image.Image], str]:
    """
    4-tier zero-friction character visual grounding:
      1) Local sibling preview images (<stem>.preview.png/.jpg/.webp, <stem>.png/.jpg/.webp)
      2) Cached downloaded thumbnails in char_profiles/thumbs/<key>_*.jpg
      3) Official showcase image URLs inside .rgthree-info.json / .civitai.info / .info (lazy-cached!)
      4) Bare .safetensors SHA256 lookup on Civitai API (lazy-cached!)
    Returns (pil_images, source_tag).
    """
    rp = str(rel_path or "").strip()
    if not rp:
        return [], "none"
    abs_p = _resolve_lora_abs_path(rp)
    if abs_p is None:
        return [], "none"

    key = make_char_profile_key(rel_path=rp)
    thumbs_dir = config.get_char_profiles_dir() / "thumbs"
    thumbs_dir.mkdir(parents=True, exist_ok=True)

    # Tier 1: Local sibling preview images
    parent = abs_p.parent
    stem = abs_p.stem
    local_imgs: List[Image.Image] = []
    for cand_name in (
        f"{stem}.preview.png", f"{stem}.preview.jpg", f"{stem}.preview.jpeg", f"{stem}.preview.webp",
        f"{stem}.png", f"{stem}.jpg", f"{stem}.jpeg", f"{stem}.webp",
    ):
        cp = parent / cand_name
        if cp.is_file():
            try:
                im = ImageOps.exif_transpose(Image.open(cp)).convert("RGB")
                if max(im.size) > 768:
                    im.thumbnail((768, 768), Image.Resampling.LANCZOS)
                local_imgs.append(im)
                if len(local_imgs) >= max_images:
                    return local_imgs, "local_preview"
            except Exception:
                continue
    if local_imgs:
        return local_imgs, "local_preview"

    # Tier 2: Already cached showcase thumbnails from earlier fetch
    cached_files = sorted(thumbs_dir.glob(f"{key}_*.jpg"))
    if cached_files:
        loaded: List[Image.Image] = []
        for cf in cached_files[:max_images]:
            try:
                loaded.append(Image.open(cf).convert("RGB"))
            except Exception:
                continue
        if loaded:
            return loaded, "cached_showcase"

    if not allow_network:
        return [], "none"

    # Tier 3: Sidecar .rgthree-info.json / .civitai.info URLs
    urls, known_sha = _collect_sidecar_preview_urls(abs_p)
    src_tag = "sidecar_showcase"
    # Tier 4: Bare .safetensors SHA256 Civitai lookup
    if not urls:
        urls = _lookup_civitai_preview_urls_by_sha256(abs_p, known_sha256=known_sha)
        src_tag = "civitai_hash_showcase"

    fetched: List[Image.Image] = []
    for idx, u in enumerate(urls):
        im = _download_image_pil(u, timeout=12)
        if im is not None:
            fetched.append(im)
            try:
                im.save(thumbs_dir / f"{key}_{idx}.jpg", format="JPEG", quality=86, optimize=True)
            except Exception:
                pass
            if len(fetched) >= max_images:
                break
    return fetched, (src_tag if fetched else "none")
