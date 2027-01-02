"""
Director Prompt Block Assembly, Anti-Drift Sanitization & Response Parsing
for ComfyUI-RefDirector (domain layer).
"""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Sequence, Tuple

from .lora_audit import _strip_director_dirty_syntax, purify_prompt_for_loras


def _finalize_prompt_blocks(
    blocks_raw: Dict[str, Any],
    *,
    fallback_text: str = "",
    is_zero_neg: bool = True,
    char_trigs_list: Sequence[str] = (),
    style_trigs_list: Sequence[str] = (),
    is_bright_or_daytime: bool = False,
    scrubbed_dark_triggers: Sequence[str] = (),
    purify_enabled: bool = True,
    all_protected_trigs: str = "",
    fmt: str = "natural_en",
) -> Tuple[str, Dict[str, str], int]:
    b_global = _strip_director_dirty_syntax(str(blocks_raw.get("global_guard") or ""), is_zero_neg=is_zero_neg)
    b_subj = _strip_director_dirty_syntax(str(blocks_raw.get("subject_expression") or ""), is_zero_neg=is_zero_neg)
    b_env = _strip_director_dirty_syntax(str(blocks_raw.get("environment_props") or ""), is_zero_neg=is_zero_neg)

    pieces = [p for p in (b_global, b_subj, b_env) if p]
    if pieces:
        final_prompt = ", ".join(pieces)
    else:
        final_prompt = _strip_director_dirty_syntax(fallback_text, is_zero_neg=is_zero_neg)

    if not final_prompt:
        return "", {"global_guard": "", "subject_expression": "", "environment_props": ""}, 0

    if char_trigs_list:
        missing_c = [t for t in char_trigs_list if t.lower() not in final_prompt.lower()]
        if missing_c:
            prefix = ", ".join(missing_c)
            final_prompt = f"{prefix}, {final_prompt}"
            b_global = f"{prefix}, {b_global}".strip(" ,") if b_global else prefix
    if style_trigs_list:
        missing_s = [t for t in style_trigs_list if t.lower() not in final_prompt.lower()]
        if missing_s:
            suffix = ", ".join(missing_s)
            final_prompt = f"{final_prompt}, {suffix}"
            b_env = f"{b_env}, {suffix}".strip(" ,") if b_env else suffix

    if is_bright_or_daytime and scrubbed_dark_triggers:
        for dt in scrubbed_dark_triggers:
            pat = re.compile(rf"(?:^|,\s*){re.escape(dt)}(?=\s*,|$)", flags=re.IGNORECASE)
            final_prompt = pat.sub("", final_prompt)
            b_global = pat.sub("", b_global)
            b_subj = pat.sub("", b_subj)
            b_env = pat.sub("", b_env)
        final_prompt = re.sub(r"\s*,\s*(?:,\s*)+", ", ", final_prompt).strip(" ,")
        b_global = re.sub(r"\s*,\s*(?:,\s*)+", ", ", b_global).strip(" ,")
        b_subj = re.sub(r"\s*,\s*(?:,\s*)+", ", ", b_subj).strip(" ,")
        b_env = re.sub(r"\s*,\s*(?:,\s*)+", ", ", b_env).strip(" ,")

    stripped_hits = 0
    if purify_enabled:
        final_prompt, stripped_hits = purify_prompt_for_loras(final_prompt, triggers=all_protected_trigs, style_mode=fmt)
        if b_global:
            b_global, _ = purify_prompt_for_loras(b_global, triggers=all_protected_trigs, style_mode=fmt)
        if b_subj:
            b_subj, _ = purify_prompt_for_loras(b_subj, triggers=all_protected_trigs, style_mode=fmt)
        if b_env:
            b_env, _ = purify_prompt_for_loras(b_env, triggers=all_protected_trigs, style_mode=fmt)

    return final_prompt, {"global_guard": b_global, "subject_expression": b_subj, "environment_props": b_env}, stripped_hits


def extract_fallback_blocks_from_raw(parsed: Dict[str, Any], raw: str) -> Dict[str, Any]:
    blocks_raw = parsed.get("blocks") if isinstance(parsed.get("blocks"), dict) else {}
    if not blocks_raw and isinstance(parsed, dict):
        blocks_raw = {
            "global_guard": parsed.get("global_guard") or "",
            "subject_expression": parsed.get("subject_expression") or "",
            "environment_props": parsed.get("environment_props") or "",
        }
    if not any(str(blocks_raw.get(k) or "").strip() for k in ("global_guard", "subject_expression", "environment_props")) and raw:
        for k in ("global_guard", "subject_expression", "environment_props"):
            m_k = re.search(rf'"{k}"\s*:\s*"((?:\\.|[^"\\])*)"', raw, flags=re.S)
            if m_k:
                try:
                    blocks_raw[k] = json.loads(f'"{m_k.group(1)}"')
                except Exception:
                    blocks_raw[k] = m_k.group(1)
    return blocks_raw


def parse_director_variants_from_response(
    parsed: Dict[str, Any],
    raw: str,
    *,
    is_zero_neg: bool,
    char_trigs_list: Sequence[str],
    style_trigs_list: Sequence[str],
    is_bright_or_daytime: bool,
    scrubbed_dark_triggers: Sequence[str],
    purified_applied: bool,
    all_protected_trigs: str,
    fmt: str,
    fallback_slot_tag: str,
) -> List[Dict[str, Any]]:
    raw_variants = parsed.get("variants") if isinstance(parsed.get("variants"), list) else []
    default_tags = [("A", "叙事近景"), ("B", "动态构图"), ("C", "氛围切片")]
    normalized_variants: List[Dict[str, Any]] = []

    if raw_variants:
        for v_idx, rv in enumerate(raw_variants[:3]):
            if not isinstance(rv, dict):
                continue
            vb = rv.get("blocks") if isinstance(rv.get("blocks"), dict) else {
                "global_guard": rv.get("global_guard") or "",
                "subject_expression": rv.get("subject_expression") or "",
                "environment_props": rv.get("environment_props") or "",
            }
            vp, v_blocks, v_hits = _finalize_prompt_blocks(
                vb,
                fallback_text=str(rv.get("final_prompt") or rv.get("prompt") or ""),
                is_zero_neg=is_zero_neg,
                char_trigs_list=char_trigs_list,
                style_trigs_list=style_trigs_list,
                is_bright_or_daytime=is_bright_or_daytime,
                scrubbed_dark_triggers=scrubbed_dark_triggers,
                purify_enabled=purified_applied,
                all_protected_trigs=all_protected_trigs,
                fmt=fmt,
            )
            if not vp:
                continue
            d_id, d_tag = default_tags[min(v_idx, 2)]
            v_neg = []
            if not is_zero_neg and isinstance(rv.get("negative_prompt_patch"), list):
                v_neg = [str(x).strip() for x in rv["negative_prompt_patch"] if str(x).strip()][:10]
            normalized_variants.append({
                "slot_id": str(rv.get("slot_id") or d_id).strip()[:4],
                "slot_tag": str(rv.get("slot_tag") or d_tag).strip()[:16],
                "final_prompt": vp,
                "blocks": v_blocks,
                "story_summary_zh": str(rv.get("story_summary_zh") or "").strip(),
                "delusion_breakthrough_zh": str(rv.get("delusion_breakthrough_zh") or "").strip(),
                "director_notes_zh": str(rv.get("director_notes_zh") or "").strip(),
                "transcreated_motifs_zh": [str(m).strip() for m in (rv.get("transcreated_motifs_zh") or []) if str(m).strip()][:4],
                "micro_expression_zh": str(rv.get("micro_expression_zh") or "").strip(),
                "foreground_props_zh": [str(p).strip() for p in (rv.get("foreground_props_zh") or []) if str(p).strip()][:4],
                "negative_prompt_patch": v_neg,
                "negative_prompt_patch_str": ", ".join(v_neg),
                "stripped_medium_hits": v_hits,
            })

    if not normalized_variants:
        blocks_raw = extract_fallback_blocks_from_raw(parsed, raw)
        fallback_flat = str(parsed.get("final_prompt") or parsed.get("prompt") or "").strip()
        fp, f_blocks, f_hits = _finalize_prompt_blocks(
            blocks_raw,
            fallback_text=fallback_flat or raw,
            is_zero_neg=is_zero_neg,
            char_trigs_list=char_trigs_list,
            style_trigs_list=style_trigs_list,
            is_bright_or_daytime=is_bright_or_daytime,
            scrubbed_dark_triggers=scrubbed_dark_triggers,
            purify_enabled=purified_applied,
            all_protected_trigs=all_protected_trigs,
            fmt=fmt,
        )
        if not fp:
            raise ValueError("视觉导演未能生成有效提示词，请重试。")
        raw_neg = parsed.get("negative_prompt_patch")
        neg_list = [str(x).strip() for x in raw_neg if str(x).strip()][:10] if (not is_zero_neg and isinstance(raw_neg, list)) else []
        normalized_variants.append({
            "slot_id": "A",
            "slot_tag": fallback_slot_tag,
            "final_prompt": fp,
            "blocks": f_blocks,
            "story_summary_zh": str(parsed.get("story_summary_zh") or parsed.get("lore_calibration") or "").strip(),
            "delusion_breakthrough_zh": str(parsed.get("delusion_breakthrough_zh") or "").strip(),
            "director_notes_zh": str(parsed.get("director_notes_zh") or "").strip(),
            "transcreated_motifs_zh": [str(m).strip() for m in (parsed.get("transcreated_motifs_zh") or []) if str(m).strip()][:4],
            "micro_expression_zh": str(parsed.get("micro_expression_zh") or "").strip(),
            "foreground_props_zh": [str(p).strip() for p in (parsed.get("foreground_props_zh") or []) if str(p).strip()][:4],
            "negative_prompt_patch": neg_list,
            "negative_prompt_patch_str": ", ".join(neg_list),
            "stripped_medium_hits": f_hits,
        })

    return normalized_variants
