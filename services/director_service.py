"""
Visual Director 4-Step Orchestration Pipeline for ComfyUI-RefDirector (services layer).

Cleanly decomposes the director pipeline into readable internal stages:
  1. `_prepare_director_context`: validates inputs, resolves character grounding, audits LoRAs,
     samples 4D creative combos, separates & scrubs character/style triggers.
  2. `_build_director_messages`: builds multi-image manifest and full VLM prompt.
  3. `_invoke_and_parse_director`: invokes VLM with thinking-mode safety retry & JSON extraction.
  4. `_postprocess_director_result`: normalizes variants, caches vision-extracted profile, returns response.

Plus `reroll_director_block` and `refine_director_prompt`.
"""

from __future__ import annotations

import json
import random
import re
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

from PIL import Image

from ..domain import (
    character_catalog,
    creative_sampler,
    lora_audit,
    prompt_postprocess,
    prompt_templates,
)
from ..infra import config, lora_meta, vlm_client
from . import character_service, gallery_service

_SKIP_GENERIC_TRIGS = {
    "comical_expression", "masterpiece", "best quality", "very aesthetic",
    "style", "lighting", "contrast", "shadows", "highlights", "dramatic",
    "dark", "illuminated", "evocative", "volumetric", "oil painting", "brushstroke",
}
_OUTFIT_ANCHOR_TRIGS = {
    "default_outfit", "canon_outfit", "original_outfit", "default_costume",
    "base_outfit", "alt_skin", "default_dress", "default_uniform",
}


def _separate_and_scrub_triggers(
    merged_loras: Sequence[Dict[str, Any]],
    *,
    char_triggers_raw: str,
    card_trigs: str,
    eff_break_outfit: bool,
    is_bright_or_daytime: bool,
) -> Tuple[List[str], List[str], List[str], List[str], bool]:
    char_trigs_list: List[str] = []
    style_trigs_list: List[str] = []
    seen_char_t = set()
    seen_style_t = set()
    scrubbed_dark_triggers: List[str] = []

    def _clean_trig_str(val: Any) -> str:
        if isinstance(val, dict):
            if val.get("metadata") and not (val.get("user") or val.get("civitai")):
                return ""
            val = val.get("word") or val.get("text") or ""
        s = str(val or "").strip().strip(",")
        if not s or (s.startswith("{") and ("'word'" in s or '"word"' in s)) or "\n" in s:
            return ""
        if len(s) > 48 or len(s.split()) > 5:
            return ""
        if s.lower() in _SKIP_GENERIC_TRIGS:
            return ""
        return s

    def _add_char_trig(val: Any) -> None:
        if len(char_trigs_list) >= 3:
            return
        s = _clean_trig_str(val)
        if not s:
            return
        low = s.lower()
        if eff_break_outfit and low in _OUTFIT_ANCHOR_TRIGS:
            return
        norm_low = re.sub(r"[()\[\]]+", "", low)
        if norm_low not in seen_char_t:
            seen_char_t.add(norm_low)
            char_trigs_list.append(s)

    def _add_style_trig(val: Any, is_dark_lora: bool = False) -> None:
        if len(style_trigs_list) >= 4:
            return
        s = _clean_trig_str(val)
        if not s:
            return
        if is_bright_or_daytime and (is_dark_lora or lora_audit._DARK_STYLE_TRIGGER_RE.search(s)):
            if s not in scrubbed_dark_triggers:
                scrubbed_dark_triggers.append(s)
            return
        norm_low = re.sub(r"[()\[\]]+", "", s.lower())
        if norm_low not in seen_style_t and norm_low not in seen_char_t:
            seen_style_t.add(norm_low)
            style_trigs_list.append(s)

    lora_lines: List[str] = []
    has_active_style_lora = False
    for raw in merged_loras:
        if not isinstance(raw, dict) or raw.get("checked") is False or raw.get("on") is False:
            continue
        w = float(raw.get("strength_model", raw.get("weight", 0.5)) or 0.0)
        if w <= 0.01:
            continue
        role = lora_audit._classify_lora_role(raw)
        if role in ("style", "dark_contrast"):
            has_active_style_lora = True
        disp = str(raw.get("display_name") or raw.get("filename") or raw.get("rel_path") or "").strip()
        lora_lines.append(f"- [{role}] {disp} (weight={w:.2f})")
        t_raw = (
            raw.get("triggers")
            if isinstance(raw.get("triggers"), list)
            else re.split(r"[,;\n]+", str(raw.get("trigger_words") or raw.get("triggers") or ""))
        )
        for t in t_raw:
            if role == "character":
                _add_char_trig(t)
            elif role in ("style", "dark_contrast"):
                _add_style_trig(t, is_dark_lora=(role == "dark_contrast"))
    for t in re.split(r"[,;\n]+", char_triggers_raw):
        _add_char_trig(t)
    for t in re.split(r"[,;\n]+", card_trigs):
        _add_style_trig(t, is_dark_lora=False)

    return char_trigs_list, style_trigs_list, scrubbed_dark_triggers, lora_lines, has_active_style_lora


def _prepare_director_context(
    *,
    reference_image: Optional[Image.Image],
    char_ref_image: Optional[Image.Image],
    gallery_card: Optional[Dict[str, Any]],
    gen_mode: str,
    break_outfit: Optional[bool],
    direction: str,
    custom_direction: str,
    theme_tag: str,
    delusion_flavor: str,
    canvas_prompt_ref: str,
    use_canvas_prompt_ref: bool,
    use_character_lore: bool,
    enhance_micro_expression: bool,
    creativity_level: str,
    variant_count: int,
    series_prev_prompt: str,
    series_beat_index: int,
    is_reroll: bool,
    reroll_nonce: str,
    previous_prompt_snippet: str,
    used_reroll_axes: Sequence[str],
    avoid_scenarios: Sequence[str],
    mood_override: str,
    character_info: Optional[Dict[str, Any]],
    active_loras: Sequence[Dict[str, Any]],
    style_mode: str,
    base_model: str,
    custom_base_model: str,
    lora_first_purify: bool,
    strip_outfit: bool,
    aspect_id: str,
    canvas_width: int,
    canvas_height: int,
    framing_hint: str,
    custom_outfit: str,
    user_draft: str,
    extra_instruction: str,
    provider_override: Optional[str],
) -> Tuple[Optional[Dict[str, Any]], Optional[Dict[str, Any]]]:
    base_spec = config.resolve_base_model_spec(base_model, custom_base_model)
    base_id = str(base_spec.get("id") or "krea2")
    base_disp = str(base_spec.get("display_name") or "Krea 2")
    fmt = style_mode if style_mode in prompt_templates._FORMAT_GUIDES else str(base_spec.get("default_prompt_mode") or "natural_en")
    is_zero_neg = base_id in ("krea2", "flux", "moss", "zimage")

    dir_raw = str(direction or "").strip().lower()
    if dir_raw and dir_raw not in prompt_templates.DIRECTOR_DIRECTION_GUIDES:
        return None, {
            "ok": False,
            "final_prompt": "",
            "error": f"当前 ComfyUI 后台尚未加载发散方向「{dir_raw}」（前端已刷新但后端未重启），请彻底重启 ComfyUI 后再试！",
        }
    dir_key = dir_raw or "daily_candid"
    dir_spec = prompt_templates.DIRECTOR_DIRECTION_GUIDES[dir_key]
    del_key = str(delusion_flavor or "extreme_framing").strip().lower()
    if del_key not in prompt_templates.DELUSION_FLAVOR_GUIDES:
        del_key = "extreme_framing"
    del_spec = prompt_templates.DELUSION_FLAVOR_GUIDES[del_key]
    crea_key = str(creativity_level or "cinematic").strip().lower()
    if crea_key not in prompt_templates.DIRECTOR_CREATIVITY_LEVELS:
        crea_key = "cinematic"
    crea_spec = prompt_templates.DIRECTOR_CREATIVITY_LEVELS[crea_key]

    eff_variants = 3 if int(variant_count or 1) >= 3 else 1
    series_prev_clean = str(series_prev_prompt or "").strip()
    is_series_next = bool(series_prev_clean)
    if is_series_next:
        eff_variants = 1
    eff_break_outfit = (
        bool(break_outfit)
        if break_outfit is not None
        else (False if dir_key == "polish_only" else (str(gen_mode or "").strip().lower() != "replicate"))
    )
    mode_norm = "replicate" if (dir_key == "polish_only" and not eff_break_outfit) else "diverge"
    mood_norm = str(mood_override or "auto").strip().lower()
    if mood_norm not in prompt_templates.DIRECTOR_MOOD_PRESETS:
        mood_norm = "auto"
    mood_spec = prompt_templates.DIRECTOR_MOOD_PRESETS[mood_norm]

    eff_ref_img = reference_image
    card_title = ""
    card_trigs = ""
    card_scene_hint = ""
    merged_loras = list(active_loras or [])
    if isinstance(gallery_card, dict) and gallery_card:
        card_title = str(gallery_card.get("title") or "").strip()
        card_trigs = str(gallery_card.get("triggers_prefix") or "").strip()
        card_scene_hint = str(gallery_card.get("scene_pose_block") or "")[:360].strip()
        if eff_ref_img is None:
            eff_ref_img = gallery_service._resolve_gallery_card_image(gallery_card)
        if not merged_loras and isinstance(gallery_card.get("loras"), list):
            for gl in gallery_card["loras"]:
                if isinstance(gl, dict):
                    merged_loras.append({
                        "role": "style",
                        "checked": gl.get("installed", True) is not False,
                        "rel_path": gl.get("installed_rel_path") or gl.get("filename") or "",
                        "filename": gl.get("filename") or "",
                        "display_name": gl.get("display_name") or gl.get("filename") or "",
                        "strength_model": float(gl.get("weight", gl.get("strength_model", 0.5)) or 0.5),
                        "triggers": gl.get("triggers") or [],
                    })

    cinfo = character_info if isinstance(character_info, dict) else {}
    char_name = str(cinfo.get("name_zh") or cinfo.get("name_en") or "").strip()
    char_name_en = str(cinfo.get("name_en") or "").strip()
    char_franchise = str(cinfo.get("franchise") or "").strip()
    char_triggers_raw = str(cinfo.get("trigger_words") or "").strip()
    char_invariants = str(cinfo.get("visual_invariants") or cinfo.get("identity_anchor") or "").strip()
    char_hair_eye = str(cinfo.get("hair_eye_lock") or "").strip()
    char_age_body = str(cinfo.get("age_body_lock") or "").strip()
    char_outfit = str(cinfo.get("canonical_outfit") or "").strip()
    char_ooc_taboos = str(cinfo.get("ooc_taboos") or "").strip()
    lore_hint = str(cinfo.get("lore_hint") or "").strip()
    custom_dir_clean = str(custom_direction or "").strip()
    theme_clean = str(theme_tag or "").strip()
    confirmed_canvas_prompt = str(canvas_prompt_ref or "").strip() if bool(use_canvas_prompt_ref) else ""

    if dir_key == "custom" and not custom_dir_clean and not (extra_instruction or "").strip() and not (user_draft or "").strip():
        return None, {
            "ok": False,
            "final_prompt": "",
            "error": "你选择了「自定义发散方向」，请先在上方输入框写下想画的场景、氛围或脑洞！",
        }
    if dir_key == "same_vibe_diverge" and not confirmed_canvas_prompt:
        return None, {
            "ok": False,
            "final_prompt": "",
            "error": "你选择了「🌀 同类型视觉发散」，请先在第 3 步核对并点「✅ 是这套画风的词」确认当前画布提示词（或展开粘贴一段参考提示词）！",
        }
    if (
        eff_ref_img is None
        and not confirmed_canvas_prompt
        and not (user_draft or "").strip()
        and not char_name
        and not (extra_instruction or "").strip()
        and not card_title
        and not custom_dir_clean
        and not merged_loras
    ):
        return None, {
            "ok": False,
            "final_prompt": "",
            "error": "请先在第 1 步确认画风底子或在第 2 步选定角色后再开始发散生成。",
        }

    char_lora_rel = str(cinfo.get("rel_path") or "").strip()
    if not char_lora_rel:
        for raw in merged_loras:
            if isinstance(raw, dict) and raw.get("checked") is not False and raw.get("on") is not False:
                if lora_audit._classify_lora_role(raw) == "character":
                    char_lora_rel = str(raw.get("rel_path") or raw.get("filename") or "").strip()
                    if not char_name:
                        char_name = str(raw.get("display_name") or raw.get("filename") or "").strip()
                    break

    cached_prof = (
        character_service.load_cached_char_profile(rel_path=char_lora_rel, name=char_name)
        if (char_lora_rel or char_name)
        else None
    )
    bc_match = None
    if not cached_prof and (char_name or char_name_en):
        bc_match = character_catalog.match_builtin_character(char_name or char_name_en, char_name_en or char_name)

    if cached_prof:
        if not char_invariants:
            char_invariants = str(cached_prof.get("visual_invariants") or "").strip()
        if not char_age_body:
            char_age_body = str(cached_prof.get("age_body_lock") or "").strip()
        if not char_franchise:
            char_franchise = str(cached_prof.get("franchise") or "").strip()
        if not char_ooc_taboos:
            char_ooc_taboos = str(cached_prof.get("ooc_taboos") or "").strip()
        if cached_prof.get("lore_personality"):
            cp_lore = str(cached_prof.get("lore_personality") or "").strip()
            if cp_lore and cp_lore not in lore_hint:
                lore_hint = f"{cp_lore}; {lore_hint}".strip("; ")
    elif bc_match:
        if not char_invariants:
            char_invariants = str(bc_match.get("identity_anchor") or bc_match.get("hair_eye_lock") or "").strip()
        if not char_franchise:
            char_franchise = str(bc_match.get("franchise_zh") or bc_match.get("franchise_en") or "").strip()
        if not char_outfit:
            char_outfit = str(bc_match.get("canonical_outfit") or "").strip()

    char_vision_imgs: List[Image.Image] = []
    char_vision_source = "none"
    if char_ref_image is not None:
        char_vision_imgs = [char_ref_image]
        char_vision_source = "user_upload"
    elif char_lora_rel and (not char_invariants or not char_age_body):
        char_vision_imgs, char_vision_source = lora_meta.resolve_character_lora_preview_images(
            char_lora_rel, max_images=2, allow_network=True
        )

    if char_lora_rel and not char_invariants and not char_hair_eye and not char_vision_imgs and bc_match is None:
        return None, {
            "ok": False,
            "final_prompt": "",
            "needs_char_ref": True,
            "error": (
                f"未找到角色 LoRA《{char_name or char_lora_rel}》的本地或 C 站预览图；"
                "为防 AI 靠英文文件名瞎编外貌与体型，请在第 2 步「贴一张角色图」或简写一句发色/发型/身高后再生成！"
            ),
        }

    conflict_audit = lora_audit.audit_lora_conflicts(
        merged_loras,
        gen_mode=mode_norm,
        break_outfit=eff_break_outfit,
        direction=dir_key,
        mood_override=mood_norm,
        strip_outfit=bool(eff_break_outfit or strip_outfit or bool((custom_outfit or "").strip())),
        has_custom_outfit=bool((custom_outfit or "").strip()),
        fine_expression=True,
        lore_hint=f"{lore_hint} {custom_dir_clean} {extra_instruction}",
        canvas_prompt_ref=confirmed_canvas_prompt,
    )

    combined_scene_hint = f"{custom_dir_clean} {extra_instruction} {lore_hint}"
    user_wants_dark = bool(
        mood_norm == "cinematic_cool" or lora_audit._DARK_SCENE_HINT_RE.search(f"{custom_dir_clean} {extra_instruction}")
    )

    eff_is_reroll = bool(is_reroll and not is_series_next)
    auto_stage_allowed = (
        not is_series_next
        and dir_key not in ("custom", "same_vibe_diverge", "polish_only")
        and eff_ref_img is None
    )
    sampled_combos: List[Dict[str, str]] = []
    if eff_is_reroll or auto_stage_allowed:
        sampled_combos = creative_sampler._sample_4d_creative_combos(
            3 if eff_variants == 3 else 1,
            used_reroll_axes,
            dir_key=dir_key,
            del_key=del_key,
            mood_norm=mood_norm,
            wants_dark=user_wants_dark,
        )

    if dir_key == "same_vibe_diverge" and mood_norm == "auto":
        is_bright_or_daytime = bool(lora_audit._WHITE_OR_HIGHKEY_CANVAS_RE.search(confirmed_canvas_prompt)) and not bool(
            lora_audit._DARK_SCENE_HINT_RE.search(confirmed_canvas_prompt)
        )
    elif mood_norm in ("bright_energetic", "gentle_healing", "lazy_cozy"):
        is_bright_or_daytime = True
    elif user_wants_dark:
        is_bright_or_daytime = False
    elif sampled_combos:
        bright_cnt = sum(1 for c in sampled_combos if c.get("polarity") == "bright")
        is_bright_or_daytime = bright_cnt > 0
    else:
        is_bright_or_daytime = (
            mood_norm == "auto"
            and not lora_audit._DARK_SCENE_HINT_RE.search(combined_scene_hint)
            and (dir_key in ("daily_candid", "date_warm") or bool(lora_audit._BRIGHT_LORE_HINT_RE.search(combined_scene_hint)))
        )

    (
        char_trigs_list,
        style_trigs_list,
        scrubbed_dark_triggers,
        lora_lines,
        has_active_style_lora,
    ) = _separate_and_scrub_triggers(
        merged_loras,
        char_triggers_raw=char_triggers_raw,
        card_trigs=card_trigs,
        eff_break_outfit=eff_break_outfit,
        is_bright_or_daytime=is_bright_or_daytime,
    )

    return {
        "base_id": base_id,
        "base_disp": base_disp,
        "fmt": fmt,
        "is_zero_neg": is_zero_neg,
        "dir_key": dir_key,
        "dir_spec": dir_spec,
        "del_key": del_key,
        "del_spec": del_spec,
        "crea_key": crea_key,
        "crea_spec": crea_spec,
        "eff_variants": eff_variants,
        "series_prev_clean": series_prev_clean,
        "series_beat_index": series_beat_index,
        "is_series_next": is_series_next,
        "eff_break_outfit": eff_break_outfit,
        "mode_norm": mode_norm,
        "mood_norm": mood_norm,
        "mood_spec": mood_spec,
        "eff_ref_img": eff_ref_img,
        "card_title": card_title,
        "card_scene_hint": card_scene_hint,
        "char_name": char_name,
        "char_name_en": char_name_en,
        "char_franchise": char_franchise,
        "char_invariants": char_invariants,
        "char_hair_eye": char_hair_eye,
        "char_age_body": char_age_body,
        "char_outfit": char_outfit,
        "char_ooc_taboos": char_ooc_taboos,
        "lore_hint": lore_hint,
        "custom_dir_clean": custom_dir_clean,
        "theme_clean": theme_clean,
        "confirmed_canvas_prompt": confirmed_canvas_prompt,
        "char_lora_rel": char_lora_rel,
        "cached_prof": cached_prof,
        "char_vision_imgs": char_vision_imgs,
        "char_vision_source": char_vision_source,
        "conflict_audit": conflict_audit,
        "eff_is_reroll": eff_is_reroll,
        "reroll_nonce": reroll_nonce,
        "previous_prompt_snippet": previous_prompt_snippet,
        "avoid_scenarios": avoid_scenarios,
        "sampled_combos": sampled_combos,
        "is_bright_or_daytime": is_bright_or_daytime,
        "char_trigs_list": char_trigs_list,
        "style_trigs_list": style_trigs_list,
        "scrubbed_dark_triggers": scrubbed_dark_triggers,
        "lora_lines": lora_lines,
        "has_active_style_lora": has_active_style_lora,
        "use_character_lore": use_character_lore,
        "enhance_micro_expression": enhance_micro_expression,
        "lora_first_purify": lora_first_purify,
        "aspect_id": aspect_id,
        "canvas_width": canvas_width,
        "canvas_height": canvas_height,
        "custom_outfit": custom_outfit,
        "user_draft": user_draft,
        "extra_instruction": extra_instruction,
        "provider_override": provider_override,
    }, None


def _build_director_messages(ctx: Dict[str, Any]) -> Tuple[str, List[Image.Image], str, str]:
    char_triggers_str = ", ".join(ctx["char_trigs_list"])
    style_triggers_str = ", ".join(ctx["style_trigs_list"])
    dir_key = ctx["dir_key"]
    dir_spec = ctx["dir_spec"]
    del_key = ctx["del_key"]
    del_spec = ctx["del_spec"]
    mood_norm = ctx["mood_norm"]
    mood_spec = ctx["mood_spec"]
    confirmed_canvas_prompt = ctx["confirmed_canvas_prompt"]
    custom_dir_clean = ctx["custom_dir_clean"]

    char_lines: List[str] = []
    if ctx["char_name"] or ctx["char_name_en"]:
        label = (
            f"{ctx['char_name']} ({ctx['char_name_en']})"
            if (ctx["char_name"] and ctx["char_name_en"] and ctx["char_name"] != ctx["char_name_en"])
            else (ctx["char_name"] or ctx["char_name_en"])
        )
        if ctx["char_franchise"]:
            label += f" — from {ctx['char_franchise']}"
        char_lines.append(f"- Target Character: {label}")
    if char_triggers_str:
        char_lines.append(f"- PRIMARY CHARACTER TRIGGER (MUST PLACE FIRST AT POSITION 0): {char_triggers_str}")
    if ctx["char_age_body"]:
        char_lines.append(f"- LOCKED AGE, HEIGHT & BODY PROPORTIONS (UNBREAKABLE): {ctx['char_age_body']}")
    if ctx["char_invariants"]:
        char_lines.append(f"- LOCKED CONCRETE PHYSICAL APPEARANCE (MUST WRITE EXPLICITLY): {ctx['char_invariants']}")
    elif ctx["char_hair_eye"]:
        char_lines.append(f"- LOCKED HAIR & EYES: {ctx['char_hair_eye']}")
    elif ctx["char_vision_imgs"]:
        char_lines.append(
            "- VISUAL GROUNDING FROM ATTACHED CHARACTER SHOWCASE IMAGE(S): Carefully inspect the attached character preview image(s) "
            "and write EVERY concrete physical detail you actually see: exact hair color & highlights/streaks, exact hairstyle geometry "
            "(e.g. low twin tails, short bob, long straight — DO NOT change it!), bang coverage (e.g. bangs covering one eye), "
            "exact eye color/pupils, exact hairpins/horns/ears/tail shapes, AND her TRUE age & stature (e.g. petite ~140cm young teen girl vs tall adult woman)!"
        )

    if ctx["custom_outfit"].strip():
        char_lines.append(f"- Explicit Custom Outfit (MUST wear this): {ctx['custom_outfit'].strip()}")
    elif ctx["eff_break_outfit"]:
        char_lines.append(
            "- WARDROBE CHOICE = BREAK ORIGINAL COSTUME (打破原皮换新穿搭): Replace ONLY her clothing/shoes/accessories with a fresh outfit. "
            "UNBREAKABLE RED LINE: NEVER change her hair color, hairstyle structure (e.g. keep low twin tails as low twin tails, NEVER retie into a side ponytail!), "
            "bang coverage, signature hairpins/horns/ears, eye color, OR her true age & height/body proportions!"
        )
    else:
        canon_bit = f": {ctx['char_outfit']}" if ctx["char_outfit"] else " (preserve the character's iconic original/canon outfit accurately)"
        char_lines.append(f"- WARDROBE CHOICE = KEEP ORIGINAL CANON OUTFIT (保留角色原皮服装){canon_bit}.")

    if ctx["use_character_lore"]:
        lore_rule_parts = [
            "CHARACTER LORE, AGE & PERSONALITY ALIGNMENT ENABLED (关联角色背景、性格与年龄设定):",
            "1) Before choosing clothing, pose, and props, strictly verify the character's REAL age/height, canon personality, and franchise world.",
            "2) If the character is petite/young/teen (e.g. ~135-150cm), design youthful/playful/cozy age-appropriate clothes and everyday items — STRICTLY FORBID mature adult-woman tropes (NO slip dresses, NO thin leather waist belts, NO reading newspapers, NO wine glasses, NO office heels).",
            "3) Avoid OOC actions that contradict her canon personality.",
        ]
        if ctx["lore_hint"]:
            lore_rule_parts.append(f"4) Known personality/lore context: {ctx['lore_hint']}")
        if ctx["char_ooc_taboos"]:
            lore_rule_parts.append(f"5) Explicit OOC taboos to AVOID: {ctx['char_ooc_taboos']}")
        char_lines.append("\n  ".join(lore_rule_parts))
    else:
        char_lines.append(
            "- FREE DIVERGENCE MODE (未强制绑定背景性格): You may explore bold creative/AU scenarios freely, "
            "while STILL strictly preserving concrete hair color/style/bangs/eyes/accessories and real age/height proportions!"
        )
    char_block = "\n".join(char_lines) if char_lines else "- No fixed character named; design an appealing original subject matching the direction."

    audit_summary = (
        "\n".join(f"- [{w['severity'].upper()}] {w['title']}: {w['detail']}" for w in ctx["conflict_audit"]["warnings"])
        if ctx["conflict_audit"]["warnings"]
        else "- No critical LoRA slider conflicts detected."
    )

    direction_block = f"CHOSEN CREATIVE DIRECTION = {dir_spec['label']}:\n- {dir_spec['en_rule']}"
    if dir_key == "custom" and custom_dir_clean:
        direction_block += f"\n- USER'S EXACT CUSTOM DIRECTION (HIGHEST CREATIVE PRIORITY): {custom_dir_clean}"
    elif dir_key == "theme_shoot" and ctx["theme_clean"]:
        direction_block += f"\n- SELECTED THEME SUB-GENRE: {ctx['theme_clean']}"
    elif dir_key == "delusion":
        direction_block += f"\n- {del_spec['en_rule']}"
        if ctx["use_character_lore"]:
            direction_block += (
                "\n- CHARACTER-NATIVE DELUSION (防 OOC 角色内核狂想): Build this hyperbolic vision directly from what THIS character "
                "would wildly daydream or exaggerate within her true personality & age/stature — bold and unforgettable, never OOC!"
            )

    avoid_clean = [str(x).strip()[:140] for x in (ctx["avoid_scenarios"] or []) if str(x).strip()][-10:]
    prev_snip_clean = str(ctx["previous_prompt_snippet"] or "").strip()[:480]
    sampled_combos = ctx["sampled_combos"]
    reroll_axis_id = sampled_combos[0]["axis_id"] if sampled_combos else ""
    reroll_top_block = ""
    reroll_tail_reminder = ""
    nonce_val = str(ctx["reroll_nonce"] or "").strip() or f"{random.randint(100000, 999999)}"

    if ctx["eff_is_reroll"]:
        reroll_axis_rule = sampled_combos[0]["directive"] if sampled_combos else "Invent a completely different world, lighting, camera angle and mood."
        banned_lines: List[str] = [f"  * {x}" for x in avoid_clean]
        if prev_snip_clean:
            banned_lines.append(f"  * PREVIOUS PROMPT EXCERPT (FORBIDDEN TO REPEAT): {prev_snip_clean}")
        banned_txt = "\n".join(banned_lines) if banned_lines else "  * (Any predictable default scene you just generated)"
        reroll_top_block = (
            f"\n🚨 MANDATORY FRESH REROLL DIRECTIVE [Session Entropy #{nonce_val}] — ZERO SCENE REPETITION ALLOWED! 🚨\n"
            "The user explicitly clicked '🎲 换脑洞 (Reroll)' because they want a COMPLETELY DIFFERENT scene, NOT a minor tweak of the last one!\n"
            "STRICTLY BANNED PREVIOUS SCENES / LOCATIONS / CENTERPIECE PROPS (DO NOT REUSE ANY OF THESE!):\n"
            f"{banned_txt}\n"
            "YOU MUST CHANGE ALL 4 AXES AT ONCE (while strictly obeying the chosen Creative Direction & Cut below, and keeping the character's locked appearance & true age/height intact):\n"
            "  1) BRAND-NEW LOCATION / WORLD REALM\n"
            "  2) BRAND-NEW VISUAL CENTERPIECE / PROPS\n"
            "  3) BRAND-NEW LIGHTING & COLOR POLARITY\n"
            "  4) BRAND-NEW CAMERA COMPOSITION & BODY ACTION\n"
            f"- 4D CREATIVE SPRINGBOARD FOR THIS REROLL (use as an open launching pad — invent freely within this realm & obey your chosen Cut!):\n    {reroll_axis_rule}\n"
        )
        reroll_tail_reminder = (
            f"\nFINAL REROLL CHECK [#{nonce_val}]: Verify your new location, main visual centerpiece, lighting palette, and camera angle "
            "share ZERO overlap with the banned previous scenes above!"
        )
    else:
        if sampled_combos and ctx["eff_variants"] == 1:
            reroll_top_block += (
                f"\n[4D FULL-SPECTRUM CREATIVE SPRINGBOARD #{nonce_val}] Use these 4 orthogonal coordinates as an open launching pad to invent an original, unforgettable concrete scene (NEVER narrow down to one repetitive gloomy alley cliché!):\n"
                f"    {sampled_combos[0]['directive']}\n"
            )
        if avoid_clean and not ctx["is_series_next"]:
            banned_txt = "\n".join(f"  * {x}" for x in avoid_clean)
            reroll_top_block += (
                f"\n[Fresh Creative Seed #{nonce_val}] DO NOT REPEAT THESE RECENT SCENES, OBJECTS, OR MOTIFS FROM EARLIER RUNS:\n"
                f"{banned_txt}\n"
                "Invent a completely fresh scenario strictly faithful to the chosen Direction/Cut below!\n"
            )

    expr_boost_rule = (
        "\n- MICRO-EXPRESSION BOOST ENABLED (微表情加强已开启): Push facial expressiveness even further — add vivid asymmetric charm (playful wink / subtle puffed cheek / sly tilted grin / surprised sparkling widened eyes / lively 3/4 head tilt with candid eye contact) while staying natural and attractive, never distorted."
        if ctx["enhance_micro_expression"]
        else ""
    )

    if ctx["is_zero_neg"]:
        anti_drift_rule = (
            "ANTI-DRIFT RULE FOR ZERO-NEGATIVE NATURAL-LANGUAGE MODELS (Krea 2 / Flux / MOSS / Z-Image):\n"
            "- NEVER use SD-style parenthesized negative clauses like `(ZERO ..., NO ...)` inside the positive prompt.\n"
            "- Lock drift-prone anatomy, hair color & hands using POSITIVE affirmative phrasing.\n"
            "- Leave `negative_prompt_patch` as `[]`."
        )
    else:
        anti_drift_rule = (
            "ANTI-DRIFT RULE FOR NEGATIVE-ENABLED MODELS (Illustrious / NoobAI / Pony / SDXL / SD 1.5 / NAI):\n"
            "- Keep positive blocks affirmative; output 3-7 concise drift-prevention tags into `negative_prompt_patch`."
        )

    lora_purify_rule = ""
    if ctx["lora_first_purify"] and ctx["has_active_style_lora"] and ctx["fmt"] != "nai_artist":
        lora_purify_rule = (
            "\n- LORA-FIRST ZERO-MEDIUM RULE (CRITICAL): Active style LoRAs control brushwork and medium! "
            "DO NOT write generic medium labels ('anime illustration', 'cel shading', 'watercolor', 'impasto', '2D anime style', 'oil painting'). "
            "Describe lighting polarity, camera lens, depth of field, color temperature, surface materials, micro-expression, and story props."
        )

    ar_rule = ""
    if ctx["aspect_id"] or (ctx["canvas_width"] > 0 and ctx["canvas_height"] > 0):
        ar_desc = prompt_templates._ASPECT_FRAMING_GUIDES.get(ctx["aspect_id"], f"{ctx['aspect_id']} frame" if ctx["aspect_id"] else "")
        dim_bit = f" ({ctx['canvas_width']}x{ctx['canvas_height']})" if (ctx["canvas_width"] > 0 and ctx["canvas_height"] > 0) else ""
        ar_rule = f"\n- ACTIVE WORKFLOW CANVAS ASPECT RATIO: {ar_desc}{dim_bit}. Compose naturally for this frame orientation so head and hands fit comfortably."

    images: List[Image.Image] = []
    img_manifest_lines: List[str] = []
    if ctx["char_vision_imgs"]:
        for idx_ci, cim in enumerate(ctx["char_vision_imgs"], start=1):
            images.append(cim)
            img_manifest_lines.append(
                f"- Image {len(images)}: TARGET CHARACTER REFERENCE #{idx_ci} (study exact hair color/streaks, exact hairstyle, bang eye-coverage, eye color, hair ornaments/horns/ears, and true age/height/body proportions!)."
            )
    if ctx["eff_ref_img"] is not None:
        images.append(ctx["eff_ref_img"])
        img_manifest_lines.append(
            f"- Image {len(images)}: VISUAL STYLE REFERENCE ONLY (strip its original character completely; extract ONLY camera feel, lighting mood, and depth of field)."
        )
    img_manifest = (
        "ATTACHED IMAGES:\n" + "\n".join(img_manifest_lines)
        if img_manifest_lines
        else "No reference images attached — rely strictly on the locked character invariants and mounted LoRA roles below."
    )

    corridor_ctx = (
        f"\nOptional Visual Style Base: 「{ctx['card_title']}」" + (f" (cue: {ctx['card_scene_hint']})" if ctx["card_scene_hint"] else "")
        if ctx["card_title"]
        else ""
    )
    draft_block = f"\nExisting prompt draft (if helpful):\n{ctx['user_draft'].strip()[:600]}" if (ctx["user_draft"] or "").strip() else ""
    extra_block = f"\nExtra user idea (MUST weave in): {ctx['extra_instruction'].strip()[:400]}" if (ctx["extra_instruction"] or "").strip() else ""

    canvas_ref_block = ""
    if confirmed_canvas_prompt:
        if dir_key == "same_vibe_diverge":
            canvas_ref_block = (
                f"\nCONFIRMED CANVAS REFERENCE PROMPT (SOURCE OF VISUAL DESIGN GRAMMAR — DO NOT 1:1 COPY POSE/LAYOUT/OLD CHARACTER!):\n"
                f'"""\n{confirmed_canvas_prompt[:2200]}\n"""\n'
                "MANDATORY SAME-VIBE TRANSCREATION CHECKLIST:\n"
                "1) LOCK 100% of its visual design grammar: canvas ground/negative space/cast drop shadows, core graphic/impasto/ink/metallic/foil mediums, restrained color palette & accent color discipline, and atmospheric/lighting polarity.\n"
                "2) LORE-DRIVEN MOTIF TRANSCREATION: Replace EVERY specific cultural architecture, background structure, geometric diagram/emblem, and hand prop from the reference prompt with EQUIVALENT-WEIGHT visual motifs native to the target character's world & lore!\n"
                "3) BREAK 1:1 REPLICATION: Invent a distinctly different composition flow (e.g., bold diagonal slash, sweeping arc, circular vortex, or upright centered presence vs dynamic side turn), different body pose, and different gaze/hand gesture!\n"
                "4) STRIP ALL OLD SUBJECTS: Completely discard the reference prompt's original character, hair, eyes, and clothing; render ONLY the locked target character above!\n"
                "5) KEEP STYLE HARMONY: Integrate the character's outfit (whether keeping canon outfit or breaking into a new outfit) seamlessly into this exact palette/material/brushwork grammar!"
            )
        else:
            canvas_ref_block = (
                f"\nCONFIRMED CANVAS PROMPT CONTEXT (user confirmed this belongs to the current LoRA setup — draw only light aesthetic/world harmony from it while prioritizing the chosen direction below; strip any old character completely):\n"
                f'"""\n{confirmed_canvas_prompt[:1400]}\n"""'
            )

    is_graphic_collage_style = bool(
        confirmed_canvas_prompt and lora_audit._GRAPHIC_POSTER_MEDIUM_RE.search(confirmed_canvas_prompt)
    ) or bool(lora_audit._GRAPHIC_POSTER_MEDIUM_RE.search(custom_dir_clean))
    if dir_key == "same_vibe_diverge" or is_graphic_collage_style:
        props_mandate = (
            "- VISUAL ACCENTS & FOREGROUND ELEMENTS (MEDIUM-ADAPTIVE — CRITICAL): Strictly match the reference prompt's artistic format! "
            "If the visual grammar is minimalist white-canvas / graphic-design collage / impasto-ink ribbon / concept art poster, "
            "use 2-3 cohesive floating graphic/symbolic accents native to the target character's world "
            "(e.g., drifting talismans, ink-and-gold splashes, transformed ink spirit birds, delicate architectural linework, floating foil flecks, crisp cast paper drop-shadows) "
            "and STRICTLY DO NOT insert unrelated tabletop/cafe bokeh objects! "
            "Only if the reference prompt is a grounded environmental scene should you use 2-3 softly blurred environmental foreground props matching that world."
        )
    elif dir_key == "delusion":
        props_mandate = del_spec.get("props_mandate") or "- VISUAL ACCENTS: Strictly obey the chosen Delusion Cut above."
    else:
        props_mandate = (
            "- FOREGROUND PROPS: 2-3 concrete age-appropriate everyday/storytelling props softly blurred in the foreground (ZERO foreign weapons unless asked!)."
        )

    mood_rule_effective = mood_spec["en_rule"]
    if dir_key == "same_vibe_diverge" and mood_norm == "auto" and confirmed_canvas_prompt:
        mood_rule_effective = (
            "Faithfully preserve the confirmed canvas reference prompt's visual lighting polarity, canvas ground brightness/shadows, "
            "and restrained color-palette discipline while keeping the target character's true hair & eye colors crisp and unstained."
        )

    dark_scrub_note = (
        f"\n- BRIGHT/DAYTIME COLOR-CAST PROTECTION: Keep hair colors crisp and true to the character (e.g. keep silver/white hair genuinely bright silver-white, NOT dyed dark teal/blue by heavy dark shadows!). Scrubbed dark triggers: {', '.join(ctx['scrubbed_dark_triggers'])}."
        if ctx["scrubbed_dark_triggers"]
        else ""
    )

    series_block = ""
    series_beat_label = ""
    if ctx["is_series_next"]:
        b_idx = max(1, int(ctx["series_beat_index"] or 1)) % len(prompt_templates.SERIES_BEAT_DIRECTIVES)
        series_beat_label, beat_rule = prompt_templates.SERIES_BEAT_DIRECTIVES[b_idx]
        series_block = (
            f"\nSERIES CONTINUITY SHOOT MODE (🎞️ 续拍同系列下一张 · {series_beat_label}):\n"
            f"PREVIOUS FRAME PROMPT:\n\"\"\"\n{ctx['series_prev_clean'][:1800]}\n\"\"\"\n"
            f"- {beat_rule}\n"
            "- STRICT CONTINUITY LOCK: Keep the EXACT SAME outfit/accessories, color palette, lighting polarity, and visual medium/design grammar from the previous frame, "
            "while staging a distinctly NEW camera distance/angle, fresh body movement, and progressed moment in time!"
        )

    output_schema_block = prompt_templates.build_director_output_schema(ctx["eff_variants"], sampled_combos)

    if dir_key == "delusion" and del_key == "minimal_high_impact":
        crea_line = ""
    else:
        crea_line = f"\n- {ctx['crea_spec']['en_rule']}"

    vlm_prompt = prompt_templates.build_director_vlm_prompt(
        base_disp=ctx["base_disp"],
        reroll_top_block=reroll_top_block,
        img_manifest=img_manifest,
        corridor_ctx=corridor_ctx,
        canvas_ref_block=canvas_ref_block,
        series_block=series_block,
        char_block=char_block,
        lora_lines=ctx["lora_lines"],
        audit_summary=audit_summary,
        char_triggers_str=char_triggers_str,
        style_triggers_str=style_triggers_str,
        dark_scrub_note=dark_scrub_note,
        direction_block=direction_block,
        crea_line=crea_line,
        mood_label=mood_spec["label"],
        mood_rule_effective=mood_rule_effective,
        expr_boost_rule=expr_boost_rule,
        props_mandate=props_mandate,
        anti_drift_rule=anti_drift_rule,
        fmt_rule=prompt_templates._FORMAT_GUIDES[ctx["fmt"]],
        lora_purify_rule=lora_purify_rule,
        ar_rule=ar_rule,
        draft_block=draft_block,
        extra_block=extra_block,
        reroll_tail_reminder=reroll_tail_reminder,
        output_schema_block=output_schema_block,
    )
    return vlm_prompt, images, reroll_axis_id, series_beat_label


def _invoke_and_parse_director(
    ctx: Dict[str, Any],
    vlm_prompt: str,
    images: Sequence[Image.Image],
) -> Tuple[str, Dict[str, Any], str]:
    cfg = config.load_raw_config()
    tm_cfg = str(cfg.get("thinking_mode", "high")).strip().lower()
    tm = tm_cfg if tm_cfg in ("high", "low", "disabled") else "high"
    if ctx["dir_key"] == "delusion" and tm == "low":
        tm = "high"

    temp = 0.88 if ctx["eff_is_reroll"] else (0.72 if ctx["dir_key"] == "delusion" else 0.55)
    raw = vlm_client.call_vlm_with_images(
        vlm_prompt,
        images,
        provider_override=ctx["provider_override"],
        max_tokens=6144 if ctx["eff_variants"] == 3 else 4096,
        timeout=120 if (ctx["eff_variants"] == 3 or tm == "high") else 95,
        thinking_mode=tm,
        temperature=temp,
    )
    parsed = vlm_client.extract_json_from_text(raw)
    if not parsed and tm == "high":
        raw = vlm_client.call_vlm_with_images(
            vlm_prompt,
            images,
            provider_override=ctx["provider_override"],
            max_tokens=6144 if ctx["eff_variants"] == 3 else 4096,
            timeout=95,
            thinking_mode="low",
            temperature=temp,
        )
        parsed = vlm_client.extract_json_from_text(raw)
    return raw, parsed, tm


def _postprocess_director_result(
    ctx: Dict[str, Any],
    raw: str,
    parsed: Dict[str, Any],
    tm: str,
    reroll_axis_id: str,
    series_beat_label: str,
    t0: float,
) -> Dict[str, Any]:
    purified_applied = bool(ctx["lora_first_purify"] and ctx["has_active_style_lora"] and ctx["fmt"] != "nai_artist")
    all_protected_trigs = ", ".join(ctx["char_trigs_list"] + ctx["style_trigs_list"])

    normalized_variants = prompt_postprocess.parse_director_variants_from_response(
        parsed,
        raw,
        is_zero_neg=ctx["is_zero_neg"],
        char_trigs_list=ctx["char_trigs_list"],
        style_trigs_list=ctx["style_trigs_list"],
        is_bright_or_daytime=ctx["is_bright_or_daytime"],
        scrubbed_dark_triggers=ctx["scrubbed_dark_triggers"],
        purified_applied=purified_applied,
        all_protected_trigs=all_protected_trigs,
        fmt=ctx["fmt"],
        fallback_slot_tag=series_beat_label or ctx["dir_spec"]["label"],
    )

    primary = normalized_variants[0]
    saved_profile = ctx["cached_prof"]
    ext_prof = parsed.get("extracted_char_profile")
    if (
        isinstance(ext_prof, dict)
        and (ctx["char_lora_rel"] or ctx["char_name"])
        and (ext_prof.get("visual_invariants") or ext_prof.get("age_body_lock"))
    ):
        save_res = character_service.save_cached_char_profile(
            ext_prof,
            rel_path=ctx["char_lora_rel"],
            name=ctx["char_name"],
            source="vision_auto" if ctx["char_vision_imgs"] else "llm_auto",
        )
        if save_res.get("ok"):
            saved_profile = save_res.get("profile")

    slider_tips = parsed.get("lora_slider_tips") if isinstance(parsed.get("lora_slider_tips"), list) else []
    dir_key = ctx["dir_key"]
    dir_spec = ctx["dir_spec"]
    del_key = ctx["del_key"]
    del_spec = ctx["del_spec"]

    return {
        "ok": True,
        "gen_mode": ctx["mode_norm"],
        "break_outfit": ctx["eff_break_outfit"],
        "use_character_lore": bool(ctx["use_character_lore"]),
        "used_canvas_prompt_ref": bool(ctx["confirmed_canvas_prompt"]),
        "used_mood_ref_image": ctx["eff_ref_img"] is not None and not bool(ctx["card_title"]),
        "creativity_level": ctx["crea_key"],
        "creativity_label": ctx["crea_spec"]["label"],
        "is_series_next": ctx["is_series_next"],
        "series_beat_label": series_beat_label,
        "reroll_axis_used": reroll_axis_id,
        "sampled_worlds_used": [c["axis_id"] for c in ctx["sampled_combos"] if c.get("axis_id")],
        "thinking_mode_used": tm,
        "direction": dir_key,
        "direction_label": f"{dir_spec['label']} · {del_spec['label']}" if dir_key == "delusion" else dir_spec["label"],
        "delusion_flavor": del_key if dir_key == "delusion" else "",
        "delusion_flavor_label": del_spec["label"] if dir_key == "delusion" else "",
        "mood_override": ctx["mood_norm"],
        "mood_label": ctx["mood_spec"]["label"],
        "style_mode": ctx["fmt"],
        "is_zero_neg_model": ctx["is_zero_neg"],
        "source_gallery_title": ctx["card_title"],
        "char_vision_source": ctx["char_vision_source"],
        "scrubbed_dark_triggers": ctx["scrubbed_dark_triggers"],
        "character_profile": saved_profile,
        "final_prompt": primary["final_prompt"],
        "blocks": primary["blocks"],
        "variants": normalized_variants,
        "story_summary_zh": primary["story_summary_zh"],
        "delusion_breakthrough_zh": primary.get("delusion_breakthrough_zh", ""),
        "director_notes_zh": primary["director_notes_zh"],
        "lore_calibration": primary["story_summary_zh"],
        "transcreated_motifs_zh": primary["transcreated_motifs_zh"],
        "micro_expression_zh": primary["micro_expression_zh"],
        "foreground_props_zh": primary["foreground_props_zh"],
        "lora_slider_tips": [str(t).strip() for t in slider_tips if str(t).strip()][:4],
        "conflict_audit": ctx["conflict_audit"],
        "negative_prompt_patch": primary["negative_prompt_patch"],
        "negative_prompt_patch_str": primary["negative_prompt_patch_str"],
        "purified_medium": purified_applied,
        "stripped_medium_hits": primary["stripped_medium_hits"],
        "elapsed_sec": round(time.perf_counter() - t0, 2),
    }


def generate_director_prompt(
    *,
    reference_image: Optional[Image.Image] = None,
    char_ref_image: Optional[Image.Image] = None,
    gallery_card: Optional[Dict[str, Any]] = None,
    gen_mode: str = "diverge",
    break_outfit: Optional[bool] = None,
    direction: str = "daily_candid",
    custom_direction: str = "",
    theme_tag: str = "",
    delusion_flavor: str = "extreme_framing",
    canvas_prompt_ref: str = "",
    use_canvas_prompt_ref: bool = False,
    use_character_lore: bool = True,
    enhance_micro_expression: bool = False,
    creativity_level: str = "cinematic",
    variant_count: int = 1,
    series_prev_prompt: str = "",
    series_beat_index: int = 0,
    is_reroll: bool = False,
    reroll_nonce: str = "",
    previous_prompt_snippet: str = "",
    used_reroll_axes: Sequence[str] = (),
    avoid_scenarios: Sequence[str] = (),
    mood_override: str = "auto",
    character_info: Optional[Dict[str, Any]] = None,
    active_loras: Sequence[Dict[str, Any]] = (),
    style_mode: str = "natural_en",
    base_model: str = "krea2",
    custom_base_model: str = "",
    lora_first_purify: bool = True,
    strip_outfit: bool = False,
    aspect_id: str = "",
    canvas_width: int = 0,
    canvas_height: int = 0,
    framing_hint: str = "",
    custom_outfit: str = "",
    user_draft: str = "",
    extra_instruction: str = "",
    provider_override: Optional[str] = None,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    ctx, early_err = _prepare_director_context(
        reference_image=reference_image,
        char_ref_image=char_ref_image,
        gallery_card=gallery_card,
        gen_mode=gen_mode,
        break_outfit=break_outfit,
        direction=direction,
        custom_direction=custom_direction,
        theme_tag=theme_tag,
        delusion_flavor=delusion_flavor,
        canvas_prompt_ref=canvas_prompt_ref,
        use_canvas_prompt_ref=use_canvas_prompt_ref,
        use_character_lore=use_character_lore,
        enhance_micro_expression=enhance_micro_expression,
        creativity_level=creativity_level,
        variant_count=variant_count,
        series_prev_prompt=series_prev_prompt,
        series_beat_index=series_beat_index,
        is_reroll=is_reroll,
        reroll_nonce=reroll_nonce,
        previous_prompt_snippet=previous_prompt_snippet,
        used_reroll_axes=used_reroll_axes,
        avoid_scenarios=avoid_scenarios,
        mood_override=mood_override,
        character_info=character_info,
        active_loras=active_loras,
        style_mode=style_mode,
        base_model=base_model,
        custom_base_model=custom_base_model,
        lora_first_purify=lora_first_purify,
        strip_outfit=strip_outfit,
        aspect_id=aspect_id,
        canvas_width=canvas_width,
        canvas_height=canvas_height,
        framing_hint=framing_hint,
        custom_outfit=custom_outfit,
        user_draft=user_draft,
        extra_instruction=extra_instruction,
        provider_override=provider_override,
    )
    if early_err is not None:
        return early_err
    assert ctx is not None

    try:
        vlm_prompt, images, reroll_axis_id, series_beat_label = _build_director_messages(ctx)
        raw, parsed, tm = _invoke_and_parse_director(ctx, vlm_prompt, images)
        return _postprocess_director_result(ctx, raw, parsed, tm, reroll_axis_id, series_beat_label, t0)
    except Exception as e:
        return {
            "ok": False,
            "final_prompt": "",
            "conflict_audit": ctx["conflict_audit"],
            "error": vlm_client.sanitize_error_msg(str(e)),
            "elapsed_sec": round(time.perf_counter() - t0, 2),
        }


def reroll_director_block(
    *,
    target_part: str,
    current_prompt: str,
    current_blocks: Optional[Dict[str, str]] = None,
    character_info: Optional[Dict[str, Any]] = None,
    active_loras: Sequence[Dict[str, Any]] = (),
    use_character_lore: bool = True,
    creativity_level: str = "cinematic",
    style_mode: str = "natural_en",
    base_model: str = "krea2",
    custom_base_model: str = "",
    avoid_scenarios: Sequence[str] = (),
    provider_override: Optional[str] = None,
) -> Dict[str, Any]:
    """Module-level targeted re-roll: lock 80% of the prompt and reinvent ONLY outfit / expression_pose / scene_lighting / camera_angle."""
    t0 = time.perf_counter()
    part_key = str(target_part or "outfit").strip().lower()
    if part_key not in prompt_templates.REROLL_PART_GUIDES:
        part_key = "outfit"
    part_spec = prompt_templates.REROLL_PART_GUIDES[part_key]
    cur_p = str(current_prompt or "").strip()
    if not cur_p:
        return {"ok": False, "error": "当前提示词为空，请先生成一段提示词再进行局部重骰。"}

    base_spec = config.resolve_base_model_spec(base_model, custom_base_model)
    base_id = str(base_spec.get("id") or "krea2")
    base_disp = str(base_spec.get("display_name") or "Krea 2")
    fmt = style_mode if style_mode in prompt_templates._FORMAT_GUIDES else str(base_spec.get("default_prompt_mode") or "natural_en")
    is_zero_neg = base_id in ("krea2", "flux", "moss", "zimage")
    crea_spec = prompt_templates.DIRECTOR_CREATIVITY_LEVELS.get(
        str(creativity_level or "cinematic").lower(), prompt_templates.DIRECTOR_CREATIVITY_LEVELS["cinematic"]
    )

    blk = current_blocks if isinstance(current_blocks, dict) else {}
    blk_json = json.dumps(
        {
            "global_guard": str(blk.get("global_guard") or "").strip(),
            "subject_expression": str(blk.get("subject_expression") or "").strip(),
            "environment_props": str(blk.get("environment_props") or "").strip(),
        },
        ensure_ascii=False,
        indent=2,
    )
    cinfo = character_info if isinstance(character_info, dict) else {}
    char_note = " | ".join(
        x
        for x in (
            str(cinfo.get("name_zh") or cinfo.get("name_en") or "").strip(),
            str(cinfo.get("age_body_lock") or "").strip(),
            str(cinfo.get("visual_invariants") or cinfo.get("identity_anchor") or "").strip(),
        )
        if x
    )
    avoid_txt = "; ".join(str(x).strip()[:90] for x in list(avoid_scenarios or [])[-5:] if str(x).strip())

    has_style_lora = any(
        isinstance(x, dict) and x.get("checked") is not False and lora_audit._classify_lora_role(x) in ("style", "dark_contrast")
        for x in (active_loras or [])
    )
    all_trigs: List[str] = []
    for raw in active_loras or []:
        if not isinstance(raw, dict):
            continue
        ts = raw.get("triggers") if isinstance(raw.get("triggers"), list) else []
        for t in ts[:3]:
            st = str(t or "").strip()
            if st and len(st) <= 44:
                all_trigs.append(st)

    vlm_prompt = prompt_templates.build_reroll_part_vlm_prompt(
        base_disp=base_disp,
        part_spec=part_spec,
        crea_spec=crea_spec,
        char_note=char_note,
        use_character_lore=use_character_lore,
        avoid_txt=avoid_txt,
        fmt=fmt,
        cur_p=cur_p,
        blk_json=blk_json,
    )

    try:
        raw = vlm_client.call_vlm_with_images(
            vlm_prompt,
            [],
            provider_override=provider_override,
            max_tokens=3072,
            timeout=70,
            thinking_mode="low",
            temperature=0.84,
        )
        parsed = vlm_client.extract_json_from_text(raw)
        blocks_raw = parsed.get("blocks") if isinstance(parsed.get("blocks"), dict) else {}
        purify_on = bool(has_style_lora and fmt != "nai_artist")
        fp, f_blocks, hits = prompt_postprocess._finalize_prompt_blocks(
            blocks_raw,
            fallback_text=str(parsed.get("final_prompt") or raw),
            is_zero_neg=is_zero_neg,
            purify_enabled=purify_on,
            all_protected_trigs=", ".join(all_trigs),
            fmt=fmt,
        )
        if not fp:
            raise ValueError("局部重骰未返回有效提示词，请重试。")
        return {
            "ok": True,
            "target_part": part_key,
            "target_label": part_spec["label"],
            "final_prompt": fp,
            "blocks": f_blocks,
            "story_summary_zh": str(parsed.get("story_summary_zh") or "").strip(),
            "director_notes_zh": str(parsed.get("director_notes_zh") or "").strip(),
            "micro_expression_zh": str(parsed.get("micro_expression_zh") or "").strip(),
            "foreground_props_zh": [str(p).strip() for p in (parsed.get("foreground_props_zh") or []) if str(p).strip()][:4],
            "stripped_medium_hits": hits,
            "elapsed_sec": round(time.perf_counter() - t0, 2),
        }
    except Exception as e:
        return {"ok": False, "error": vlm_client.sanitize_error_msg(str(e)), "elapsed_sec": round(time.perf_counter() - t0, 2)}


def refine_director_prompt(
    *,
    current_prompt: str,
    instruction: str,
    current_blocks: Optional[Dict[str, str]] = None,
    output_image: Optional[Image.Image] = None,
    character_info: Optional[Dict[str, Any]] = None,
    active_loras: Sequence[Dict[str, Any]] = (),
    style_mode: str = "natural_en",
    base_model: str = "krea2",
    custom_base_model: str = "",
    provider_override: Optional[str] = None,
) -> Dict[str, Any]:
    """Post-gen 1-sentence surgical prompt refiner (optionally inspects the freshly generated ComfyUI output image!)."""
    t0 = time.perf_counter()
    cur_p = str(current_prompt or "").strip()
    inst = str(instruction or "").strip()
    if not cur_p:
        return {"ok": False, "error": "当前提示词为空，无法精修。"}
    if not inst:
        return {"ok": False, "error": "请输入一句想微调的内容（如：头发风吹感更大、眼神看镜头、背景改暗一点）。"}

    base_spec = config.resolve_base_model_spec(base_model, custom_base_model)
    base_id = str(base_spec.get("id") or "krea2")
    base_disp = str(base_spec.get("display_name") or "Krea 2")
    fmt = style_mode if style_mode in prompt_templates._FORMAT_GUIDES else str(base_spec.get("default_prompt_mode") or "natural_en")
    is_zero_neg = base_id in ("krea2", "flux", "moss", "zimage")

    blk = current_blocks if isinstance(current_blocks, dict) else {}
    has_style_lora = any(
        isinstance(x, dict) and x.get("checked") is not False and lora_audit._classify_lora_role(x) in ("style", "dark_contrast")
        for x in (active_loras or [])
    )
    all_trigs: List[str] = []
    for raw in active_loras or []:
        if isinstance(raw, dict):
            for t in (raw.get("triggers") or [])[:3]:
                st = str(t or "").strip()
                if st and len(st) <= 44:
                    all_trigs.append(st)

    vlm_prompt = prompt_templates.build_refine_vlm_prompt(
        base_disp=base_disp,
        has_output_image=output_image is not None,
        inst=inst,
        fmt=fmt,
        cur_p=cur_p,
        blk=blk,
    )

    try:
        raw = vlm_client.call_vlm_with_images(
            vlm_prompt,
            [output_image] if output_image is not None else [],
            provider_override=provider_override,
            max_tokens=3072,
            timeout=75,
            thinking_mode="low",
        )
        parsed = vlm_client.extract_json_from_text(raw)
        blocks_raw = parsed.get("blocks") if isinstance(parsed.get("blocks"), dict) else {}
        fp, f_blocks, hits = prompt_postprocess._finalize_prompt_blocks(
            blocks_raw,
            fallback_text=str(parsed.get("final_prompt") or raw),
            is_zero_neg=is_zero_neg,
            purify_enabled=bool(has_style_lora and fmt != "nai_artist"),
            all_protected_trigs=", ".join(all_trigs),
            fmt=fmt,
        )
        if not fp:
            raise ValueError("精修未返回有效提示词，请重试。")
        return {
            "ok": True,
            "used_output_image": output_image is not None,
            "final_prompt": fp,
            "blocks": f_blocks,
            "diff_summary_zh": str(parsed.get("diff_summary_zh") or "已按你的要求完成局部精修。").strip(),
            "stripped_medium_hits": hits,
            "elapsed_sec": round(time.perf_counter() - t0, 2),
        }
    except Exception as e:
        return {"ok": False, "error": vlm_client.sanitize_error_msg(str(e)), "elapsed_sec": round(time.perf_counter() - t0, 2)}
