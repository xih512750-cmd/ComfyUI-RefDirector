"""
Secure Configuration & Shared-Key Secret Management for ComfyUI-RefDirector (v1.0.0).

Security & Zero-Friction Guarantees:
1. Real API keys are stored OUTSIDE the plugin repo in:
     ComfyUI/user/default/ComfyUI-RefDirector/secrets.json
2. Zero-Repeat-Key Sharing: if a provider key is not yet saved in RefDirector's own
   secrets.json, automatically and safely reuses the user's existing key from
   ComfyUI/user/default/ComfyUI-RefStyleLoRA/secrets.json (read-only fallback,
   never modifies RefStyleLoRA's file). Installing both plugins requires entering
   your API Key ONLY ONCE; installing RefDirector completely standalone works 100%.
3. Environment variables take highest precedence (REFDIRECTOR_* with REFSTYLE_* fallback).
4. Frontend reads (`get_sanitized_config`) NEVER expose plaintext API keys.
5. Loopback-only guard (127.0.0.1 / ::1) protects config writes and local downloads.
"""

from __future__ import annotations

import copy
import json
import os
import re
import stat
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

PLUGIN_DIR = Path(__file__).resolve().parent
PLUGIN_VERSION = "1.5.0"
GITHUB_REPO_SLUG = "xih512750-cmd/ComfyUI-RefDirector"
TEMPLATE_CONFIG_PATH = PLUGIN_DIR / "config.example.json"

_BUILD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ="
_BUILD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3"

BASE_MODEL_PRESETS: List[Dict[str, Any]] = [
    {
        "id": "krea2",
        "label": "Krea 2",
        "display_name": "Krea 2",
        "mode": "lora",
        "civitai_base": "Krea 2",
        "civitai_bases": ["Krea 2", "Krea 2 Turbo"],
        "default_prompt_mode": "natural_en",
        "extra_search_platforms": False,
        "aliases": ["krea 2", "krea2", "krea-2", "krea_2", "krea", "krea 2 turbo"],
    },
    {
        "id": "moss",
        "label": "MOSS-Image",
        "display_name": "MOSS-Image",
        "mode": "lora",
        "civitai_base": "MOSS Image",
        "civitai_bases": ["MOSS Image"],
        "default_prompt_mode": "moss_tags",
        "extra_search_platforms": True,
        "aliases": ["moss-image", "moss image", "moss_image", "mossimage", "moss", "openmoss"],
    },
    {
        "id": "nai",
        "label": "NAI (NovelAI V4/V4.5)",
        "display_name": "NAI (NovelAI V4/V4.5)",
        "mode": "nai_prompt",
        "civitai_base": "All",
        "civitai_bases": [],
        "default_prompt_mode": "nai_artist",
        "extra_search_platforms": False,
        "aliases": ["nai", "novelai", "nai v4", "nai v4.5", "novelai v4", "novelai v4.5"],
    },
    {
        "id": "illustrious",
        "label": "Illustrious (IL)",
        "display_name": "Illustrious",
        "mode": "lora",
        "civitai_base": "Illustrious",
        "civitai_bases": ["Illustrious"],
        "default_prompt_mode": "danbooru_tags",
        "extra_search_platforms": False,
        "aliases": ["illustrious", "il", "ilxl", "illustrious xl"],
    },
    {
        "id": "noobai",
        "label": "NoobAI",
        "display_name": "NoobAI",
        "mode": "lora",
        "civitai_base": "NoobAI",
        "civitai_bases": ["NoobAI"],
        "default_prompt_mode": "danbooru_tags",
        "extra_search_platforms": False,
        "aliases": ["noobai", "noob", "noob-ai", "nai-xl"],
    },
    {
        "id": "pony",
        "label": "Pony",
        "display_name": "Pony",
        "mode": "lora",
        "civitai_base": "Pony",
        "civitai_bases": ["Pony"],
        "default_prompt_mode": "danbooru_tags",
        "extra_search_platforms": False,
        "aliases": ["pony", "pdxl", "pony diffusion"],
    },
    {
        "id": "flux",
        "label": "Flux.1 D",
        "display_name": "Flux.1 D",
        "mode": "lora",
        "civitai_base": "Flux.1 D",
        "civitai_bases": ["Flux.1 D", "Flux.1 S"],
        "default_prompt_mode": "natural_en",
        "extra_search_platforms": False,
        "aliases": ["flux", "flux.1", "flux.1 d", "flux1", "flux dev", "flux.1 s"],
    },
    {
        "id": "sdxl",
        "label": "SDXL 1.0",
        "display_name": "SDXL 1.0",
        "mode": "lora",
        "civitai_base": "SDXL 1.0",
        "civitai_bases": ["SDXL 1.0"],
        "default_prompt_mode": "danbooru_tags",
        "extra_search_platforms": False,
        "aliases": ["sdxl", "sdxl 1.0", "sdxl1.0"],
    },
    {
        "id": "zimage",
        "label": "Z-Image / Qwen",
        "display_name": "Z-Image / Qwen",
        "mode": "lora",
        "civitai_base": "ZImageTurbo",
        "civitai_bases": ["ZImageTurbo", "ZImageBase", "Qwen"],
        "default_prompt_mode": "natural_en",
        "extra_search_platforms": True,
        "aliases": ["z-image", "zimage", "z image", "qwen", "qwen-image", "z-image / qwen"],
    },
    {
        "id": "sd15",
        "label": "SD 1.5",
        "display_name": "SD 1.5",
        "mode": "lora",
        "civitai_base": "SD 1.5",
        "civitai_bases": ["SD 1.5"],
        "default_prompt_mode": "danbooru_tags",
        "extra_search_platforms": False,
        "aliases": ["sd 1.5", "sd1.5", "sd15"],
    },
    {
        "id": "all",
        "label": "All (全部底模)",
        "display_name": "All",
        "mode": "lora",
        "civitai_base": "All",
        "civitai_bases": [],
        "default_prompt_mode": "natural_en",
        "extra_search_platforms": False,
        "aliases": ["all", "全部", "全部底模", "any"],
    },
    {
        "id": "custom",
        "label": "自定义底模",
        "display_name": "自定义底模",
        "mode": "lora",
        "civitai_base": "All",
        "civitai_bases": [],
        "default_prompt_mode": "natural_en",
        "extra_search_platforms": True,
        "aliases": ["custom", "自定义", "自定义底模"],
    },
]

_BASE_MODEL_BY_ID: Dict[str, Dict[str, Any]] = {p["id"]: p for p in BASE_MODEL_PRESETS}
_BASE_MODEL_ALIAS_MAP: Dict[str, str] = {}
for _p in BASE_MODEL_PRESETS:
    _BASE_MODEL_ALIAS_MAP[_p["id"].lower()] = _p["id"]
    _BASE_MODEL_ALIAS_MAP[_p["label"].lower()] = _p["id"]
    _BASE_MODEL_ALIAS_MAP[_p["display_name"].lower()] = _p["id"]
    for _al in _p.get("aliases") or []:
        _BASE_MODEL_ALIAS_MAP[str(_al).lower()] = _p["id"]


def resolve_base_model_spec(base_model: str = "krea2", custom_name: str = "") -> Dict[str, Any]:
    raw = str(base_model or "krea2").strip()
    custom = str(custom_name or "").strip()
    low = raw.lower()
    matched_id = _BASE_MODEL_ALIAS_MAP.get(low)
    if matched_id is None and low:
        spec = copy.deepcopy(_BASE_MODEL_BY_ID["custom"])
        eff_name = custom or raw
        spec["custom_name"] = eff_name
        spec["display_name"] = eff_name
        spec["label"] = f"自定义: {eff_name}"
        return spec
    pid = matched_id or "krea2"
    spec = copy.deepcopy(_BASE_MODEL_BY_ID[pid])
    spec["custom_name"] = custom if pid == "custom" else ""
    if pid == "custom" and custom:
        spec["display_name"] = custom
        spec["label"] = f"自定义: {custom}"
    return spec


def _find_comfy_root() -> Optional[Path]:
    try:
        import folder_paths  # type: ignore

        base = getattr(folder_paths, "base_path", None)
        if base:
            return Path(base)
    except Exception:
        pass
    for parent in PLUGIN_DIR.parents:
        if (parent / "models").is_dir() and (parent / "custom_nodes").is_dir():
            return parent
    return None


def get_comfy_user_config_dir() -> Path:
    comfy_root = _find_comfy_root()
    if comfy_root is not None:
        target = comfy_root / "user" / "default" / "ComfyUI-RefDirector"
    else:
        target = Path.home() / ".config" / "ComfyUI-RefDirector"
    target.mkdir(parents=True, exist_ok=True)
    return target


def get_refstyle_shared_config_dir() -> Optional[Path]:
    """Optional read-only path to sibling ComfyUI-RefStyleLoRA external user folder for shared API key reuse."""
    comfy_root = _find_comfy_root()
    if comfy_root is not None:
        cand = comfy_root / "user" / "default" / "ComfyUI-RefStyleLoRA"
    else:
        cand = Path.home() / ".config" / "ComfyUI-RefStyleLoRA"
    return cand if cand.is_dir() else None


def get_secrets_path() -> Path:
    return get_comfy_user_config_dir() / "secrets.json"


def get_external_library_dir() -> Path:
    d = get_comfy_user_config_dir() / "external_libraries"
    d.mkdir(parents=True, exist_ok=True)
    return d


def get_char_profiles_dir() -> Path:
    d = get_comfy_user_config_dir() / "char_profiles"
    d.mkdir(parents=True, exist_ok=True)
    return d


def mask_secret(val: str) -> str:
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "*" * len(s)
    return f"{s[:4]}****{s[-4:]}"


def is_valid_http_url(url: str) -> bool:
    u = (url or "").strip()
    if not u:
        return False
    try:
        parsed = urlparse(u)
        return parsed.scheme in ("http", "https") and bool(parsed.netloc)
    except Exception:
        return False


def is_loopback_remote(remote: Optional[str]) -> bool:
    if os.environ.get("REFDIRECTOR_ALLOW_REMOTE_CONFIG", "").strip() == "1" or os.environ.get("REFSTYLE_ALLOW_REMOTE_CONFIG", "").strip() == "1":
        return True
    if not remote:
        return True
    r = str(remote).strip().lower()
    return r in ("127.0.0.1", "::1", "localhost", "::ffff:127.0.0.1")


def _deep_merge(base: Dict[str, Any], override: Dict[str, Any]) -> Dict[str, Any]:
    out = copy.deepcopy(base)
    for k, v in (override or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _deep_merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def _read_json_safe(path: Path) -> Dict[str, Any]:
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _load_template() -> Dict[str, Any]:
    tpl = _read_json_safe(TEMPLATE_CONFIG_PATH)
    if tpl:
        return tpl
    return {
        "active_provider": "deepseek",
        "thinking_mode": "high",
        "http_proxy": "",
        "civitai_api_key": "",
        "default_base_model": "krea2",
        "default_custom_base_model": "",
        "providers": {
            "deepseek": {
                "label": "DeepSeek 官方 (deepseek-flash · 推荐)",
                "protocol": "openai",
                "api_base": "https://api.deepseek.com/v1",
                "model": "deepseek-flash",
                "api_key": "",
            },
            "gemini": {
                "label": "Google Gemini 官方 (gemini-2.5-flash)",
                "protocol": "openai",
                "api_base": "https://generativelanguage.googleapis.com/v1beta/openai",
                "model": "gemini-2.5-flash",
                "api_key": "",
            },
            "lmstudio": {
                "label": "本机 LM Studio (OpenAI 兼容 · 0 费用免 Key)",
                "protocol": "openai",
                "api_base": "http://127.0.0.1:1234/v1",
                "model": "qwen2.5-vl-7b-instruct",
                "api_key": "",
            },
            "ollama": {
                "label": "本机 Ollama (Qwen-VL · 0 费用免 Key)",
                "protocol": "ollama",
                "api_base": "http://127.0.0.1:11434",
                "model": "qwen2.5vl:7b",
                "api_key": "",
            },
        },
    }


def _load_shared_refstyle_secrets() -> Dict[str, Any]:
    shared_dir = get_refstyle_shared_config_dir()
    if shared_dir is None:
        return {}
    return _read_json_safe(shared_dir / "secrets.json")


def load_raw_config() -> Dict[str, Any]:
    """
    INTERNAL USE ONLY — returns merged config WITH plaintext keys.
    Priority: Template -> Shared RefStyleLoRA secrets (read-only zero-friction reuse)
              -> RefDirector's own secrets.json -> Environment variables.
    """
    cfg = _load_template()
    shared = _load_shared_refstyle_secrets()
    if shared:
        cfg = _deep_merge(cfg, shared)
    own = _read_json_safe(get_secrets_path())
    if own:
        # Merge own settings, preserving non-empty shared keys when own key is empty unless explicitly cleared
        own_providers = own.get("providers") if isinstance(own.get("providers"), dict) else {}
        for k, v in own.items():
            if k == "providers":
                continue
            if k == "civitai_api_key" and not str(v or "").strip() and str(cfg.get("civitai_api_key") or "").strip():
                continue
            cfg[k] = copy.deepcopy(v)
        provs = cfg.setdefault("providers", {})
        for pid, pval in own_providers.items():
            if not isinstance(pval, dict):
                continue
            cur = provs.setdefault(pid, {})
            for pk, pv in pval.items():
                if pk == "api_key" and not str(pv or "").strip() and str(cur.get("api_key") or "").strip():
                    continue
                cur[pk] = copy.deepcopy(pv)

    env_proxy = (os.environ.get("REFDIRECTOR_HTTP_PROXY") or os.environ.get("REFSTYLE_HTTP_PROXY") or "").strip()
    if env_proxy:
        cfg["http_proxy"] = env_proxy

    env_civ = (os.environ.get("REFDIRECTOR_CIVITAI_API_KEY") or os.environ.get("REFSTYLE_CIVITAI_API_KEY") or "").strip()
    if env_civ:
        cfg["civitai_api_key"] = env_civ

    active = cfg.get("active_provider", "deepseek")
    providers = cfg.setdefault("providers", {})
    active_p = providers.setdefault(active, {"protocol": "openai", "api_base": "", "model": "", "api_key": ""})

    env_key = (os.environ.get("REFDIRECTOR_VLM_API_KEY") or os.environ.get("REFSTYLE_VLM_API_KEY") or "").strip()
    env_base = (os.environ.get("REFDIRECTOR_VLM_API_BASE") or os.environ.get("REFSTYLE_VLM_API_BASE") or "").strip()
    env_model = (os.environ.get("REFDIRECTOR_VLM_MODEL") or os.environ.get("REFSTYLE_VLM_MODEL") or "").strip()
    if env_key:
        active_p["api_key"] = env_key
    if env_base:
        active_p["api_base"] = env_base
    if env_model:
        active_p["model"] = env_model

    return cfg


def get_active_provider_config(provider_override: Optional[str] = None) -> Tuple[str, Dict[str, Any], Dict[str, Any]]:
    cfg = load_raw_config()
    pid = (provider_override or "").strip()
    if not pid or pid == "default":
        pid = cfg.get("active_provider", "deepseek")
    providers = cfg.get("providers") or {}
    if pid not in providers:
        pid = next(iter(providers.keys()), "deepseek")
    pdict = copy.deepcopy(providers.get(pid) or {})
    return pid, pdict, cfg


def get_sanitized_config() -> Dict[str, Any]:
    """SAFE FOR FRONTEND / UI / LOGS — strips every plaintext key and indicates shared RefStyle key reuse."""
    cfg = load_raw_config()
    own = _read_json_safe(get_secrets_path())
    shared = _load_shared_refstyle_secrets()
    safe = copy.deepcopy(cfg)
    safe.pop("_comment", None)

    civ_key = str(safe.pop("civitai_api_key", "") or "").strip()
    own_civ = str(own.get("civitai_api_key") or "").strip()
    safe["civitai_has_key"] = bool(civ_key)
    safe["civitai_key_masked"] = mask_secret(civ_key)
    safe["civitai_key_source"] = (
        "env" if (os.environ.get("REFDIRECTOR_CIVITAI_API_KEY") or os.environ.get("REFSTYLE_CIVITAI_API_KEY") or "").strip()
        else ("user_secrets" if own_civ else ("shared_refstyle" if civ_key else "none"))
    )

    env_vlm_set = bool((os.environ.get("REFDIRECTOR_VLM_API_KEY") or os.environ.get("REFSTYLE_VLM_API_KEY") or "").strip())
    active_pid = safe.get("active_provider", "deepseek")
    safe_providers: Dict[str, Any] = {}
    own_provs = own.get("providers") if isinstance(own.get("providers"), dict) else {}
    shared_provs = shared.get("providers") if isinstance(shared.get("providers"), dict) else {}

    any_shared = False
    for pid, pdata in (safe.get("providers") or {}).items():
        if not isinstance(pdata, dict):
            continue
        p = copy.deepcopy(pdata)
        raw_k = str(p.pop("api_key", "") or "").strip()
        own_k = str((own_provs.get(pid) or {}).get("api_key") or "").strip()
        sh_k = str((shared_provs.get(pid) or {}).get("api_key") or "").strip()
        p["has_key"] = bool(raw_k)
        p["key_masked"] = mask_secret(raw_k)
        if env_vlm_set and pid == active_pid:
            src = "env"
        elif own_k:
            src = "user_secrets"
        elif sh_k and raw_k:
            src = "shared_refstyle"
            any_shared = True
        else:
            src = "none"
        p["key_source"] = src
        safe_providers[pid] = p

    safe["providers"] = safe_providers
    safe["using_shared_refstyle_keys"] = any_shared
    safe["secrets_storage_path"] = str(get_secrets_path())
    return safe


def save_user_config_patch(patch: Dict[str, Any]) -> Dict[str, Any]:
    secrets_path = get_secrets_path()
    secrets_path.parent.mkdir(parents=True, exist_ok=True)
    existing = _read_json_safe(secrets_path)
    merged = _deep_merge(_load_template(), existing)
    merged.pop("_comment", None)

    if "http_proxy" in patch:
        proxy_val = str(patch["http_proxy"] or "").strip()
        if proxy_val and not is_valid_http_url(proxy_val):
            raise ValueError("Invalid http_proxy URL (must start with http:// or https://)")
        merged["http_proxy"] = proxy_val

    for scalar_key in ("active_provider", "thinking_mode", "default_base_model", "default_custom_base_model"):
        if scalar_key in patch:
            merged[scalar_key] = patch[scalar_key]

    if "civitai_api_key" in patch:
        raw = str(patch["civitai_api_key"] or "").strip()
        if raw == "__CLEAR__":
            merged["civitai_api_key"] = ""
        elif raw:
            merged["civitai_api_key"] = raw

    if "providers" in patch and isinstance(patch["providers"], dict):
        providers = merged.setdefault("providers", {})
        for pid, ppatch in patch["providers"].items():
            if not isinstance(ppatch, dict):
                continue
            cur = providers.setdefault(pid, {"label": pid, "protocol": "openai", "api_base": "", "model": "", "api_key": ""})
            if "api_base" in ppatch:
                base_val = str(ppatch["api_base"] or "").strip()
                if base_val and not is_valid_http_url(base_val):
                    raise ValueError(f"Invalid api_base URL for provider '{pid}'")
                cur["api_base"] = base_val
            for f in ("label", "protocol", "model"):
                if f in ppatch:
                    cur[f] = str(ppatch[f] or "").strip()
            if "api_key" in ppatch:
                raw_k = str(ppatch["api_key"] or "").strip()
                if raw_k == "__CLEAR__":
                    cur["api_key"] = ""
                elif raw_k:
                    cur["api_key"] = raw_k

    tmp_path = secrets_path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(merged, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp_path.replace(secrets_path)
    try:
        os.chmod(secrets_path, stat.S_IRUSR | stat.S_IWUSR)
    except Exception:
        pass
    return get_sanitized_config()


def get_requests_proxies(cfg: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, str]]:
    c = cfg if cfg is not None else load_raw_config()
    p = str(c.get("http_proxy") or "").strip()
    if p:
        return {"http": p, "https": p}
    return None
