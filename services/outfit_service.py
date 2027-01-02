"""
Outfit Generation & External Outfit Service for ComfyUI-RefDirector (services layer).
"""

from __future__ import annotations

import random
import time
from typing import Any, Dict, Optional, Sequence

from ..domain import outfit_rules
from ..infra import config, vlm_client


def list_outfits_for_ui() -> Dict[str, Any]:
    return outfit_rules.list_outfits_for_ui()


def generate_unlimited_outfit(
    theme_id: str = "daily",
    *,
    custom_hint: str = "",
    character_hint: str = "",
    base_model: str = "krea2",
    style_mode: str = "natural_en",
    avoid_recent: Optional[Sequence[str]] = None,
    use_api: bool = True,
    provider_override: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Unlimited creative fashion gacha above & beyond the 45 static presets:
      - If API is configured and `use_api=True`, calls the LLM as an unbounded fashion designer
        to invent a completely fresh, original outfit in the chosen broad vibe category,
        strictly avoiding recent draws.
      - Otherwise (0 API or API error), falls back seamlessly to the multi-dimensional offline
        combinatorial weaver.
    """
    t0 = time.perf_counter()
    tid = str(theme_id or "daily").strip().lower()
    if tid not in outfit_rules._THEME_MAP:
        tid = "random"
    eff_tid = (
        random.choice([t["id"] for t in outfit_rules.OUTFIT_VIBE_THEMES if t["id"] != "random"])
        if tid == "random"
        else tid
    )
    eff_theme = outfit_rules._THEME_MAP[eff_tid]

    base_spec = config.resolve_base_model_spec(base_model)
    eff_fmt = (
        style_mode
        if style_mode in ("natural_en", "natural_zh", "danbooru_tags", "moss_tags", "nai_artist")
        else str(base_spec.get("default_prompt_mode") or "natural_en")
    )
    avoid_list = [str(x).strip()[:100] for x in (avoid_recent or []) if str(x).strip()][-10:]

    can_call_api = False
    if use_api:
        try:
            cfg_safe = config.get_sanitized_config()
            pid = str(provider_override or cfg_safe.get("active_provider") or "deepseek")
            pinfo = (cfg_safe.get("providers") or {}).get(pid) or {}
            base_low = str(pinfo.get("api_base") or "").lower()
            is_local = any(h in base_low for h in ("127.0.0.1", "localhost", "0.0.0.0", "[::1]"))
            can_call_api = (
                bool(pinfo.get("has_key"))
                or str(pinfo.get("protocol") or "").lower() == "ollama"
                or (is_local and bool(pinfo.get("model")))
            )
        except Exception:
            can_call_api = False

    api_fallback_reason = ""
    if can_call_api:
        prompt = outfit_rules.build_unlimited_outfit_prompt(
            eff_theme,
            eff_fmt=eff_fmt,
            character_hint=character_hint,
            custom_hint=custom_hint,
            avoid_list=avoid_list,
        )
        try:
            raw = vlm_client.call_vlm_with_images(
                prompt,
                [],
                provider_override=provider_override,
                max_tokens=512,
                timeout=30,
                thinking_mode="disabled",
            )
            parsed = vlm_client.extract_json_from_text(raw)
            pr = str(parsed.get("prompt_en") or "").strip().strip('"').strip("'")
            if pr and len(pr) >= 12:
                return {
                    "ok": True,
                    "mode": "api_unlimited",
                    "theme_id": eff_tid,
                    "theme_label": eff_theme["label"],
                    "title_zh": str(parsed.get("title_zh") or f"{eff_theme['label']} · AI 原创穿搭").strip()[:32],
                    "summary_zh": str(parsed.get("summary_zh") or "AI 无上限原创发散设计").strip()[:80],
                    "palette": str(parsed.get("palette") or "").strip()[:40],
                    "prompt_en": pr,
                    "elapsed_sec": round(time.perf_counter() - t0, 2),
                }
            api_fallback_reason = "API 返回内容为空，已自动回退离线组合发散"
        except Exception as e:
            api_fallback_reason = f"API 调用临时异常（{vlm_client.sanitize_error_msg(str(e))[:60]}），已自动回退离线组合发散"

    res = outfit_rules._offline_weave_outfit(eff_tid, avoid_list, style_mode=eff_fmt)
    if api_fallback_reason:
        res["fallback_reason"] = api_fallback_reason
    res["elapsed_sec"] = round(time.perf_counter() - t0, 2)
    return res
