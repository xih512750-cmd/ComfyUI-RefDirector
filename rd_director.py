"""
Visual Director 4-Step Architect & Zero-Token LoRA Conflict Auditor for ComfyUI-RefDirector (v1.0.0).

Core Capabilities:
  1. Zero-Token 5-Rule LoRA Conflict Auditor (`audit_lora_conflicts`):
     - Multi-character face-bleed detection
     - Break-anchor / outfit-swap high character LoRA (>0.78 -> 0.72)
     - Bright/gentle/cozy mood vs dark/Chiaroscuro LoRA clash (>0.35 -> 0.22/0.26)
     - Fine micro-expression vs expression LoRA overdrive (>0.85 -> 0.78)
     - Total style LoRA weight safety cap (>3.50 -> proportional scale-down)
  2. Visual Director 4-Step Architect (`generate_director_prompt`):
     - Accepts a Style Corridor card (loads its thumbnail + recipe automatically!), an uploaded
       reference image, OR pure text draft + target character + outfit!
     - Mode switch: `diverge` (Break-Anchor Anti-OOC Slice-of-Life!) vs `replicate` (1:1 Polish)
     - 5-Part Micro-Expression Mandate (brow, gaze focus, cheek state, lip micro-motion, hand gesture)
     - Adaptive 0-3 blurred foreground storytelling props (strictly ZERO foreign weapons!)
     - Positive-Only Anti-Drift Anchoring for zero-negative natural-language models (Krea 2 / Flux /
       MOSS / Z-Image — eliminates Pink Elephant '(ZERO/NO)' traps!) + `negative_prompt_patch`
       for Illustrious / NoobAI / Pony / SDXL / SD 1.5 / NAI
     - Seamless bracket-free prompt assembly + LoRA-First Zero-Medium Purification
"""

from __future__ import annotations

import json
import random
import re
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

from PIL import Image

try:
    from . import rd_characters, rd_config, rd_gallery, rd_vlm
except ImportError:
    import rd_characters  # type: ignore
    import rd_config  # type: ignore
    import rd_gallery  # type: ignore
    import rd_vlm  # type: ignore

_BUILD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ="
_BUILD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3"

_FORMAT_GUIDES: Dict[str, str] = {
    "natural_en": (
        "Output ONE cohesive, vivid natural-language English prompt optimized for modern diffusion models "
        "(Krea 2 / Flux / Qwen / Z-Image / MOSS-Image). Describe subject, micro-expression, pose, clothing "
        "materials, camera angle/composition, lighting/shadows, color palette, and atmosphere smoothly in natural prose."
    ),
    "natural_zh": (
        "输出一段连贯、画面感极强的中文自然语言提示词（适配 Krea 2 / Qwen / MOSS-Image 等支持中文的底模）。"
        "自然融合主体微表情与动作、服装材质、镜头构图、前景道具、光影阴影与氛围。"
    ),
    "moss_tags": (
        "Output a prompt optimized for OpenMOSS MOSS-Image: combine concise structured tags "
        "(`Quality -> Character -> Series -> General`) with vivid natural-language sentences describing spatial layout, "
        "lighting, materials, micro-expression, and foreground depth."
    ),
    "nai_artist": (
        "Output a ready-to-paste NovelAI V4 / V4.5 (NAI) positive prompt using authentic NAI syntax: "
        "artist blend tags if provided, quality tags (`very aesthetic, masterpiece, no text`), then structured Danbooru tags "
        "for character, outfit, micro-expression, pose, foreground props, background, and lighting separated by `, `."
    ),
    "danbooru_tags": (
        "Output a clean comma-separated list of standard Danbooru/Booru English tags optimized for SDXL / Illustrious / NoobAI / Pony "
        "(`masterpiece, best quality, ...`), grouped logically from subject/appearance -> micro-expression/pose -> outfit -> "
        "foreground props/background -> lighting/atmosphere."
    ),
}

_MEDIUM_STRIP_PATTERNS: Tuple[re.Pattern, ...] = tuple(
    re.compile(p, flags=re.IGNORECASE)
    for p in (
        r"\b(?:rendered\s+in|in\s+the\s+style\s+of|in\s+a)\s+(?:crisp\s+|clean\s+|vibrant\s+|polished\s+|exquisite\s+|glossy\s+|luminous\s+)?(?:2d\s+|2\.5d\s+)?(?:japanese\s+)?(?:anime|manga|painterly|semi-painterly|cel-shaded|watercolor|oil\s+painting|digital\s+painting)[^.,;]{0,40}",
        r"\b(?:(?:high-detail|ultra-detailed|crisp|clean|modern|vibrant|polished|hand-drawn|flat|2d|2\.5d)\s+){0,3}(?:japanese\s+)?(?:anime|manga)\s+(?:key\s+visual|cg\s+)?(?:illustration|art\s+style|art|style|painting|drawing|key\s+art|film\s+still)\b",
        r"\b(?:semi-realistic|painterly|digital|fantasy|traditional)\s+(?:anime\s+)?(?:oil\s+|watercolor\s+|acrylic\s+|gouache\s+)?(?:painting|illustration|digital\s+art|artwork|cg\s+art|cg)\b",
        r"\b(?:flat\s+)?(?:cel[-\s]?shad(?:ed|ing)|flat\s+color(?:ing)?|impasto\s+brushwork|thick\s+impasto|oil\s+painting\s+style|watercolor\s+style|watercolor\s+wash|gouache\s+style|pencil\s+sketch\s+style|graphite\s+sketch(?:ing)?|charcoal\s+crosshatching|ink\s+lineart|anime\s+lineart|digital\s+painting|digital\s+illustration|digital\s+art|2d\s+illustration|2\.5d\s+render|3d\s+cg\s+render)\b",
        r"(?:精致|高清|极清|唯美|细腻|日系){0,2}(?:二次元|动漫|漫画|轻小说|赛璐璐|平涂|厚涂|水彩|油画|素描|铅笔|半写实|2\.5D)+(?:风格|画风|插画|手绘|上色|线稿|CG|质感插画|渲染风格)?",
    )
)

_ASPECT_FRAMING_GUIDES: Dict[str, str] = {
    "9:16": "vertical 9:16 tall portrait frame (strong vertical flow, clean headroom)",
    "2:3": "vertical 2:3 classic portrait frame",
    "3:4": "vertical 3:4 editorial portrait frame",
    "1:1": "balanced 1:1 square frame",
    "4:3": "horizontal 4:3 classic frame",
    "3:2": "horizontal 3:2 cinematic photographic frame",
    "16:9": "widescreen 16:9 horizontal cinematic frame",
    "21:9": "ultra-wide 21:9 anamorphic cinema frame",
}

_DARK_CONTRAST_LORA_RE = re.compile(
    r"(?:chiaroscuro|drkm4ge|dark[_ -]?mood|dark[_ -]?style|noir|gothic|gloomy|abyss|shadow[_ -]?light|"
    r"high[_ -]?contrast|暗调|明暗对照|暗黑|深渊|黑金暗调)",
    re.IGNORECASE,
)
_EXPRESSION_LORA_RE = re.compile(
    r"(?:better[-_ ]?expression|expression|facial[-_ ]?expr|emotion[-_ ]?slider|表情)",
    re.IGNORECASE,
)
_CHAR_PATH_LORA_RE = re.compile(
    r"(?:^|[/\\])(?:01_角色|characters?|char)(?:[/\\]|$)|(?:_char_|character[-_ ]?lora)",
    re.IGNORECASE,
)
_DIRECTOR_BRACKET_LABEL_RE = re.compile(
    r"(?:^|\n)\s*(?:\d+\.\s*)?\[(?:Global\s*&\s*Guard|Subject[^\]]*|Environment[^\]]*|Foreground[^\]]*|Micro-Expression[^\]]*)\]\s*[:：]?\s*",
    re.IGNORECASE,
)
_ZERO_NO_PAREN_RE = re.compile(
    r"\(\s*(?:strictly\s+[^()]{0,40},\s*)?(?:ZERO|NO)\s+[^()]{2,90}\)",
    re.IGNORECASE,
)
_BRIGHT_LORE_HINT_RE = re.compile(
    r"(?:元气|活泼|开朗|阳光|明朗|搞怪|俏皮|治愈|甜美|灿烂|活力|欢快|可爱|午后|咖啡|日系|晴天|白天|日常|约会|"
    r"cheerful|energetic|sunny|playful|bright|lively|bubbly|warm|afternoon|cafe|daylight|sunlit)",
    re.IGNORECASE,
)
_DARK_SCENE_HINT_RE = re.compile(
    r"(?:深夜|暗黑|哥特|废墟|雨夜|暗调|赛博夜景|恐怖|暗影|卡拉瓦乔|明暗对照|noir|gothic|midnight|horror|abyss|chiaroscuro|tenebrism|nighttime|dark\s+background|moonlit|neon\s+night)",
    re.IGNORECASE,
)
_WHITE_OR_HIGHKEY_CANVAS_RE = re.compile(
    r"(?:off-white|clean\s+white|pure\s+white|white\s+background|white\s+canvas|minimalist\s+(?:light|white|cream)|ivory\s+canvas|high-key|sunlit|daylight|bright\s+morning|极简白底|冷白留白|白色画布)",
    re.IGNORECASE,
)
_GRAPHIC_POSTER_MEDIUM_RE = re.compile(
    r"(?:off-white\s+(?:background|canvas)|white\s+(?:background|canvas)|minimalist\s+(?:canvas|background)|cast\s+(?:drop\s+)?shadow|paper\s+shadow|"
    r"gold\s+leaf|gold\s+foil|impasto\s+(?:ribbon|stroke|slash|brush)|ink\s+(?:splash|ribbon|splatter|wash)|geometric\s+(?:circle|ring|blueprint|linework|diagram)|"
    r"architectural\s+line(?:\s+art|work)|flat\s+graphic|collage|editorial\s+poster|泼墨|金箔|留白|平面构成|几何线框)",
    re.IGNORECASE,
)
_DARK_STYLE_TRIGGER_RE = re.compile(
    r"(?:chiaroscuro|tenebrism|caravaggio|rembrandt|drkm4ge|dark[_ -]?mood|dark[_ -]?style|noir|gothic|gloomy|abyss|baroque)",
    re.IGNORECASE,
)
_ABSTRACT_CHAR_CLICHE_RE = re.compile(
    r"(?:(?:keeping|maintaining|preserving|retaining|with)\s+(?:her|his|their)\s+"
    r"(?:recognizable|signature|iconic|distinctive|familiar|original)\s+"
    r"(?:character\s+)?(?:facial\s+structure|hair\s+silhouette|appearance|look|features|design|proportions)"
    r"(?:\s+and\s+(?:recognizable|signature|iconic|distinctive|familiar|original)?\s*(?:hair\s+silhouette|facial\s+structure|features|appearance|hairstyle))?)",
    re.IGNORECASE,
)

DIRECTOR_MOOD_PRESETS: Dict[str, Dict[str, str]] = {
    "auto": {
        "label": "按人设自动校准（防 OOC）",
        "en_rule": "Automatically calibrate lighting polarity, color temperature, and emotional atmosphere to authentically fit the target character's canon personality (prevent OOC!). If the visual reference is dark/gloomy while the character is canonically bright, energetic, or playful, actively shift lighting to warm daylight / radiant vibrant tones while preserving ONLY the reference's candid framing, lens depth, and brushwork feel.",
    },
    "follow_ref": {
        "label": "忠实随画风参考氛围",
        "en_rule": "Faithfully preserve the visual reference's exact lighting polarity, contrast ratio, color temperature, and emotional atmosphere.",
    },
    "bright_energetic": {
        "label": "明亮元气 · 日光高饱和",
        "en_rule": "Bright, radiant daylight or vibrant warm sunlit atmosphere with airy luminous highlights, crisp saturated colors, and energetic lively warmth.",
    },
    "gentle_healing": {
        "label": "温柔治愈 · 柔光暖调",
        "en_rule": "Soft, comforting afternoon sunlight or gentle pastel golden-hour glow, tender warm airiness, smooth shadow transitions, and intimate healing warmth.",
    },
    "lazy_cozy": {
        "label": "慵懒松弛 · 胶片日常",
        "en_rule": "Relaxed candid slice-of-life natural window light, soft cozy warm-neutral film ambiance, unhurried afternoon stillness and tactile everyday comfort.",
    },
    "cinematic_cool": {
        "label": "冷冽电影感 · 戏剧光影",
        "en_rule": "Atmospheric cinematic lighting with dramatic cool-warm rim light separation, moody depth, rich shadow sculpting, and filmic lens tension.",
    },
}


def _clean_prompt_output(raw: str) -> str:
    txt = (raw or "").strip()
    m = re.search(r"```(?:\w+)?\s*(.*?)\s*```", txt, flags=re.S)
    if m:
        txt = m.group(1).strip()
    txt = re.sub(r"^(?:prompt|positive prompt|提示词|正面提示词)\s*[:：]\s*", "", txt, flags=re.I).strip()
    if len(txt) >= 2 and ((txt[0] == '"' and txt[-1] == '"') or (txt[0] == "'" and txt[-1] == "'")):
        txt = txt[1:-1].strip()
    return txt


def purify_prompt_for_loras(text: str, triggers: str = "", style_mode: str = "natural_en") -> Tuple[str, int]:
    s = str(text or "").strip()
    if not s:
        return s, 0
    trig_tokens = sorted([t.strip() for t in re.split(r"[,;\n]+", str(triggers or "")) if t.strip()], key=len, reverse=True)
    placeholders: List[Tuple[str, str]] = []
    protected = s
    for idx, trig in enumerate(trig_tokens):
        ph = f"__RDTRIG{idx}__"
        pat = re.compile(re.escape(trig), flags=re.IGNORECASE)
        if pat.search(protected):
            protected = pat.sub(ph, protected)
            placeholders.append((ph, trig))
    removed_hits = 0
    for pat in _MEDIUM_STRIP_PATTERNS:
        protected, n = pat.subn("", protected)
        removed_hits += n
    for ph, trig in placeholders:
        protected = protected.replace(ph, trig)
    for _ in range(3):
        protected = re.sub(r"(?:^|[,，;；.]\s*)(?:with|and|in|of|featuring|using)\b(?=\s*(?:[,，;；.]|$|\b(?:with|and|in|of)\b))", "", protected, flags=re.IGNORECASE)
        protected = re.sub(r"\s+\b(?:with|and|in|of|featuring|using)\b\s*([,.;])", r"\1", protected, flags=re.IGNORECASE)
        protected = re.sub(r"\s*,\s*(?:,\s*)+", ", ", protected)
        protected = re.sub(r"\s*，\s*(?:，\s*)+", "，", protected)
    protected = re.sub(r"\s+([,.;:!?])", r"\1", protected)
    protected = re.sub(r"\s{2,}", " ", protected).strip(" ,，;；")
    if len(protected) < 8:
        return s, 0
    return protected, removed_hits


def _classify_lora_role(item: Dict[str, Any]) -> str:
    explicit = str(item.get("role") or item.get("category") or "").strip().lower()
    if explicit in ("character", "char"):
        return "character"
    slot = str(item.get("slot") or "").strip().lower()
    blob = " ".join(str(item.get(k) or "") for k in ("rel_path", "filename", "display_name", "style_note", "vlm_reason"))
    if _CHAR_PATH_LORA_RE.search(blob):
        return "character"
    if _EXPRESSION_LORA_RE.search(blob):
        return "expression"
    if _DARK_CONTRAST_LORA_RE.search(blob):
        return "dark_contrast"
    if slot in ("tool", "utility"):
        return "tool"
    return "style"


def audit_lora_conflicts(
    active_loras: Sequence[Dict[str, Any]],
    *,
    gen_mode: str = "diverge",
    break_outfit: Optional[bool] = None,
    direction: str = "daily_candid",
    mood_override: str = "auto",
    strip_outfit: bool = False,
    has_custom_outfit: bool = False,
    fine_expression: bool = True,
    lore_hint: str = "",
    canvas_prompt_ref: str = "",
    max_total_style_weight: float = 3.50,
) -> Dict[str, Any]:
    enabled: List[Dict[str, Any]] = []
    for idx, raw in enumerate(active_loras or []):
        if not isinstance(raw, dict):
            continue
        if raw.get("checked") is False or raw.get("on") is False:
            continue
        w = float(raw.get("strength_model", raw.get("weight", 0.5)) or 0.0)
        if w <= 0.01:
            continue
        rel = str(raw.get("rel_path") or raw.get("filename") or raw.get("name") or "").strip()
        disp = str(raw.get("display_name") or raw.get("filename") or rel or f"LoRA#{idx + 1}").strip()
        role = _classify_lora_role(raw)
        enabled.append({
            "idx": idx,
            "source": str(raw.get("source") or ("char" if role == "character" else "style")),
            "rel_path": rel,
            "filename": str(raw.get("filename") or (rel.replace("\\", "/").split("/")[-1] if rel else disp)),
            "display_name": disp,
            "weight": round(w, 2),
            "role": role,
        })

    warnings: List[Dict[str, Any]] = []
    mode_norm = "diverge" if str(gen_mode or "").strip().lower() in ("diverge", "break_anchor", "打破锚点发散") else "replicate"
    mood_norm = str(mood_override or "auto").strip().lower()
    if mood_norm not in DIRECTOR_MOOD_PRESETS:
        mood_norm = "auto"

    char_loras = [x for x in enabled if x["role"] == "character"]
    if len(char_loras) > 1:
        sorted_chars = sorted(char_loras, key=lambda x: x["weight"], reverse=True)
        keep_name = sorted_chars[0]["display_name"]
        for extra in sorted_chars[1:]:
            warnings.append({
                "id": f"multi_char:{extra['filename']}",
                "kind": "multi_char",
                "severity": "err",
                "title": f"多角色 LoRA 同时开启易串脸：{extra['display_name']}",
                "detail": f"当前同时开启了 {len(char_loras)} 个角色 LoRA，建议保留主角色《{keep_name}》并关闭《{extra['display_name']}》。",
                "source": extra["source"],
                "lora_key": extra["rel_path"] or extra["filename"],
                "lora_name": extra["display_name"],
                "current_weight": extra["weight"],
                "suggested_weight": 0.0,
                "action": "disable",
            })

    breaking_outfit = bool(break_outfit) if break_outfit is not None else bool(strip_outfit or has_custom_outfit or mode_norm == "diverge")
    if breaking_outfit:
        for ch in char_loras:
            if ch["weight"] > 0.78:
                warnings.append({
                    "id": f"char_weight_high:{ch['filename']}",
                    "kind": "char_weight_high",
                    "severity": "warn",
                    "title": f"打破原皮穿搭时角色 LoRA 权重偏高（{ch['weight']:.2f}）",
                    "detail": f"《{ch['display_name']}》高于 0.78 容易强行拉回原设服装；建议降至 0.68–0.78（一键推荐 0.72）。",
                    "source": ch["source"],
                    "lora_key": ch["rel_path"] or ch["filename"],
                    "lora_name": ch["display_name"],
                    "current_weight": ch["weight"],
                    "suggested_weight": 0.72,
                    "action": "adjust",
                })

    dir_low = str(direction or "").lower()
    cp_ref_str = str(canvas_prompt_ref or "").strip()
    if dir_low == "same_vibe_diverge" and mood_norm == "auto":
        wants_bright = bool(_WHITE_OR_HIGHKEY_CANVAS_RE.search(cp_ref_str)) and not bool(_DARK_SCENE_HINT_RE.search(cp_ref_str))
    else:
        wants_bright = mood_norm in ("bright_energetic", "gentle_healing", "lazy_cozy") or (
            mode_norm == "diverge"
            and mood_norm == "auto"
            and not _DARK_SCENE_HINT_RE.search(lore_hint or "")
            and (dir_low in ("daily_candid", "date_warm") or bool(_BRIGHT_LORE_HINT_RE.search(lore_hint or "")))
        )
    if wants_bright:
        dark_cap = 0.18 if mood_norm in ("bright_energetic", "gentle_healing") else 0.22
        for dk in [x for x in enabled if x["role"] == "dark_contrast"]:
            if dk["weight"] > 0.25:
                warnings.append({
                    "id": f"dark_mood_clash:{dk['filename']}",
                    "kind": "dark_mood_clash",
                    "severity": "warn",
                    "title": f"明亮/日常场景下暗调 LoRA 偏高（{dk['weight']:.2f}）",
                    "detail": f"《{dk['display_name']}》易把浅色/银白发染成青蓝偏暗，建议降至 {dark_cap:.2f}（生成提示词时已自动清洗其暗调触发词）。",
                    "source": dk["source"],
                    "lora_key": dk["rel_path"] or dk["filename"],
                    "lora_name": dk["display_name"],
                    "current_weight": dk["weight"],
                    "suggested_weight": dark_cap,
                    "action": "adjust",
                })

    if fine_expression:
        for ex in [x for x in enabled if x["role"] == "expression"]:
            if ex["weight"] > 0.85:
                warnings.append({
                    "id": f"expr_weight_high:{ex['filename']}",
                    "kind": "expr_weight_high",
                    "severity": "warn",
                    "title": f"细腻微表情下表情 LoRA 权重过高（{ex['weight']:.2f}）",
                    "detail": f"《{ex['display_name']}》超过 0.85 容易出现表情崩坏/鬼脸风险；建议降至 0.70–0.85（推荐 0.78）。",
                    "source": ex["source"],
                    "lora_key": ex["rel_path"] or ex["filename"],
                    "lora_name": ex["display_name"],
                    "current_weight": ex["weight"],
                    "suggested_weight": 0.78,
                    "action": "adjust",
                })

    style_items = [x for x in enabled if x["role"] in ("style", "dark_contrast")]
    style_sum = round(sum(x["weight"] for x in style_items), 2)
    cap_lim = max(1.0, float(max_total_style_weight or 3.5))
    # Patch 4: Style-Overpowering-Character Face Shield!
    if char_loras and style_items:
        primary_char_w = max(x["weight"] for x in char_loras)
        face_cap = round(min(cap_lim, max(1.55, primary_char_w * 2.20)), 2)
        if style_sum > face_cap + 0.08:
            ratio = round(face_cap / style_sum, 3)
            warnings.append({
                "id": "style_overpower_char",
                "kind": "style_overpower_char",
                "severity": "warn",
                "title": f"画风总权重碾压角色（画风 {style_sum:.2f} vs 角色 {primary_char_w:.2f}）",
                "detail": f"当前 {len(style_items)} 款风格 LoRA 总和达角色的 {style_sum / max(0.1, primary_char_w):.1f} 倍，极易把角色洗成路人脸或染偏发色！建议一键按 {int(round(ratio * 100))}% 等比收敛至 {face_cap:.2f} 护脸。",
                "source": "style_all",
                "lora_key": "__ALL_STYLE__",
                "lora_name": "全部画风 LoRA",
                "current_weight": style_sum,
                "suggested_weight": face_cap,
                "scale_ratio": ratio,
                "action": "scale_down",
            })
    elif style_items and style_sum > cap_lim + 0.05:
        ratio = round(cap_lim / style_sum, 3)
        warnings.append({
            "id": "total_weight_high",
            "kind": "total_weight_high",
            "severity": "warn",
            "title": f"画风 LoRA 总权重偏高（{style_sum:.2f} > {cap_lim:.2f}）",
            "detail": f"叠加总权重超过安全上限易导致过拟合或笔触打架，建议整体按 {int(round(ratio * 100))}% 等比收敛。",
            "source": "style_all",
            "lora_key": "__ALL_STYLE__",
            "lora_name": "全部画风 LoRA",
            "current_weight": style_sum,
            "suggested_weight": cap_lim,
            "scale_ratio": ratio,
            "action": "scale_down",
        })

    sev = "err" if any(w["severity"] == "err" for w in warnings) else ("warn" if warnings else "ok")
    return {
        "ok": True,
        "has_conflicts": bool(warnings),
        "severity": sev,
        "checked_count": len(enabled),
        "total_style_weight": style_sum,
        "warnings": warnings,
    }


def _strip_director_dirty_syntax(text: str, *, is_zero_neg: bool = True) -> str:
    s = _clean_prompt_output(text)
    s = _DIRECTOR_BRACKET_LABEL_RE.sub("", s)
    s = _ABSTRACT_CHAR_CLICHE_RE.sub("", s)
    s = re.sub(r"(?:,\s*)?\(\s*none\s*\)\s*$", "", s, flags=re.IGNORECASE)
    s = re.sub(r"\s*\n+\s*", ", ", s)
    if is_zero_neg:
        s = _ZERO_NO_PAREN_RE.sub("", s)
    s = re.sub(r"\s*,\s*(?:,\s*)+", ", ", s)
    s = re.sub(r"\s+([,.;:!?])", r"\1", s)
    s = re.sub(r"\s{2,}", " ", s).strip(" ,，;；")
    return s


def _resolve_gallery_card_image(card: Optional[Dict[str, Any]]) -> Optional[Image.Image]:
    if not isinstance(card, dict):
        return None
    scope = str(card.get("scope") or "builtin").strip()
    thumb = str(card.get("thumb_file") or card.get("thumb") or "").strip()
    if not thumb:
        return None
    p = rd_gallery.resolve_gallery_thumb_path(scope, thumb)
    if p is None or not p.is_file():
        return None
    try:
        return Image.open(p).convert("RGB")
    except Exception:
        return None


DIRECTOR_DIRECTION_GUIDES: Dict[str, Dict[str, str]] = {
    "custom": {
        "label": "自定义发散方向",
        "en_rule": "CUSTOM HIGH-CEILING DIRECTION: Follow the user's custom creative direction with bold, tasteful cinematic imagination — invent rich storytelling details, authentic character reactions, coherent lighting, and 2-3 medium-appropriate foreground/graphic accents that elevate the user's exact concept.",
    },
    "same_vibe_diverge": {
        "label": "同类型视觉发散",
        "en_rule": (
            "SAME-VISUAL-GRAMMAR TRANSCREATION (保视觉构成美学 · 换构图与角色专属符号 · 严禁 1:1 复刻): "
            "Study the confirmed canvas reference prompt to LOCK 100% of its visual design grammar (canvas ground/negative space/cast drop shadows, "
            "core brushwork/ink/gold-leaf/impasto/linework graphic mediums, color palette & accent color discipline, and lighting polarity). "
            "THEN COMPLETELY RE-AUTHOR THE COMPOSITION FOR THE TARGET CHARACTER (NEVER 1:1 COPY!): "
            "(1) STRIP the original character's identity, hair, face, pose, gaze angle, and hand props; "
            "(2) LORE-DRIVEN MOTIF TRANSCREATION — translate every specific cultural building, emblem, geometric ring, or prop in the reference prompt "
            "into an EQUIVALENT-WEIGHT visual motif native to the target character's own franchise & lore "
            "(for example: Roman columns + western astrolabe + folding fan -> for a Chinese mystic character: cliffside Chinese pavilions & pines + Bagua/compass linework + ink spirit birds & floating vermilion talismans); "
            "(3) BRAND-NEW COMPOSITION FLOW — invent a distinctly different graphic flow line (e.g., bold diagonal slash, circular ink-gold vortex, sweeping S-curve, upright iconic front stance vs dynamic side turn), "
            "fresh body gesture, and fresh 5-part micro-expression; "
            "(4) MEDIUM-ADAPTIVE ACCENTS — strictly obey the reference prompt's artistic medium (for minimalist white-canvas/graphic-collage/poster art, use matching floating graphic accents & cast shadows — NEVER force unrelated cafe/tabletop everyday bokeh props!)."
        ),
    },
    "delusion": {
        "label": "妄想风格",
        "en_rule": (
            "DELUSION HYPERBOLIC BREAKTHROUGH MODE (妄想风格 · 极限目标破局 × 删繁就简 × 死守角色底线): "
            "Apply the 'aim radically higher & delete 100 lines of fluff without losing impact' philosophy:\n"
            "  [STAGE 1 — KILL THE SAFE ORDINARY DRAFT]: Reject timid, average standing-still compositions and follow ONLY the EXACT Delusion Cut specified below (do NOT blend other delusion cuts!).\n"
            "  [STAGE 2 — RUTHLESS PRUNING]: Delete bland filler, transitional padding, and safe generic clutter — every kept clause must carry unmistakable visual impact.\n"
            "  [STAGE 3 — UNBREAKABLE GUARDRAILS]: Keep the character trigger at position 0, 100% preserve exact hair/bangs/eyes/hair ornaments/true age & height proportions, and use only concrete paintable visuals (ZERO extra limbs, ZERO vague buzzwords)."
        ),
    },
    "daily_candid": {
        "label": "日常生活抓拍",
        "en_rule": "CANDID SLICE-OF-LIFE SNAPSHOT: Stage a relaxed, authentic everyday moment (sunlit cafe corner, quiet bookstore aisle, cozy bedroom window, convenience store evening, park bench) with natural unposed body language, genuine lore easter eggs, and 2-3 softly blurred foreground everyday props.",
    },
    "date_warm": {
        "label": "温柔约会时刻",
        "en_rule": "INTIMATE WARM DATE MOMENT: Stage a charming, heart-fluttering date snapshot (holding a warm drink, turning back with a playful glance across a table, twilight riverside stroll, dessert shop window) with gentle glowing lighting, sweet eye contact, and 2-3 blurred foreground cozy props.",
    },
    "theme_shoot": {
        "label": "换个主题拍大片",
        "en_rule": "EDITORIAL THEMED SHOOT: Place the character into an evocative themed editorial scene (matching the selected theme tag) with cohesive wardrobe/environment storytelling, cinematic composition depth, and 2-3 blurred thematic foreground props.",
    },
    "polish_only": {
        "label": "保留原味只提神态",
        "en_rule": "FAITHFUL ATMOSPHERE + EXPRESSIVE POLISH: Preserve the core aesthetic/reference mood without radical theme shifts; elevate stiff poses into vivid 5-part micro-expressions and subtle foreground bokeh depth.",
    },
}


DELUSION_FLAVOR_GUIDES: Dict[str, Dict[str, str]] = {
    "extreme_framing": {
        "label": "极限构图破局",
        "en_rule": (
            "EXCLUSIVE DELUSION CUT #1 = EXTREME CAMERA GEOMETRY & PERSPECTIVE ACROSS ANY WORLD (极限构图破局 · 正常物理比例 × 全题材极限镜头张力):\n"
            "- MUST DO: Keep the physical world at normal realistic scale across WHATEVER world, season, weather, and lighting polarity is assigned below "
            "(whether sunny beach, snowy slope, sunlit bedroom floor, flower garden, coastal tram, ancient pavilion, bright rooftop, neon street, or theatrical stage — ALL genres are welcome!). "
            "Achieve jaw-dropping poster punch PURELY through bold cinema-camera geometry: radical ultra-wide fisheye, dramatic worm's-eye low angle or vertical top-down overhead, "
            "foreshortened hand/foot/prop thrust toward the lens, striking foreground peek-through or mirror reflection, leading architectural/natural lines, and dynamic hair/fabric motion!\n"
            "- STRICTLY FORBIDDEN IN THIS CUT: ZERO giant surreal megastructures, ZERO floating magic objects, ZERO absurd comedy gags — AND NEVER lazily fall back into a single cliché like a dingy cracked concrete stairwell with an AC unit!"
        ),
        "props_mandate": (
            "- FOREGROUND & SPATIAL FRAMING (MATCH THE ASSIGNED WORLD & LIGHTING): Use 1-2 crisp, real-world-scale foreground framing elements native to the assigned scene "
            "(e.g., sea spray, snowflakes, sunlit flower stems, fluttering sheer curtains, warm sunlight beams, window frame, raindrops on glass, neon reflections, or fluttering coat/ribbons) — ZERO surreal giants!"
        ),
    },
    "megastructure_spectacle": {
        "label": "巨物奇观狂想",
        "en_rule": (
            "EXCLUSIVE DELUSION CUT #2 = COLOSSAL SURREAL MEGASTRUCTURE & BROKEN SCALE (巨物奇观狂想 · 专属百倍巨物超现实流派):\n"
            "- MUST DO: Shatter real-world physics and scale — dwarf the character against a breathtaking, awe-inspiring 100x-scale surreal architectural or cosmic monument "
            "(e.g., inverted folding skyline, colossal flooded mirror cathedral, shattered suspended crystalline monoliths, giant sunlit cloud-stairs, towering celestial rings or glass aqueducts).\n"
            "- STRICTLY FORBIDDEN: Do NOT fall back on cramped indoor rooms or repetitive harbor-gramophone/piano clichés; invent a fresh monumental structure with vivid scale contrast."
        ),
        "props_mandate": (
            "- MONUMENTAL SCALE ANCHORS: Include 1-2 dramatic scale-contrast accents (floating stone/glass shards, cascading water curtains, colossal distant megastructure silhouette) "
            "that emphasize the breathtaking size ratio between the character and the surreal world."
        ),
    },
    "absurd_contrast": {
        "label": "荒诞反差剧场",
        "en_rule": (
            "EXCLUSIVE DELUSION CUT #3 = INTIMATE DEADPAN ABSURD COMEDY THEATER (荒诞反差剧场 · 近距离接地气搞笑反差):\n"
            "- MUST DO: Stage an INTIMATE, relatable everyday space (cramped convenience store aisle, messy kitchen, crowded subway seat, sunlit park bench, cozy living room, street corner) "
            "where something HILARIOUSLY OUTRAGEOUS and comically impossible is happening right next to or behind her "
            "(e.g., a dead-serious line of tuxedo cats holding a board meeting behind her, a ridiculously towering 12-layer dessert/parcel stack defying gravity in her arms, "
            "everyone else's umbrellas blowing inside-out in a gale while she calmly sips a drink unbothered, a room comically buried to the waist in plushies/rubber ducks), "
            "paired with her utterly deadpan, smug, side-eying, or comically exasperated micro-expression!\n"
            "- STRICTLY FORBIDDEN IN THIS CUT: ZERO epic cosmic/harbor megastructures, ZERO solemn poetic grandeur — keep it close-up, witty, grounded, and instantly funny!"
        ),
        "props_mandate": (
            "- COMEDIC VISUAL PUNCHLINE PROPS (CLOSE-UP GROUNDED SCALE): 2-3 crisp, humorous everyday-turned-absurd props directly telling the visual joke at arm's reach — NO giant landscapes!"
        ),
    },
    "minimal_high_impact": {
        "label": "极简高压暴击",
        "en_rule": (
            "EXCLUSIVE DELUSION CUT #4 = ULTRA-CONCISE STARK MINIMALISM ('DELETE 100 LINES, KEEP 100% POWER' / 极简高压暴击 · 少词留白美学):\n"
            "- HARD LENGTH & MINIMALISM RULE: Keep the ENTIRE combined prompt across all 3 blocks ruthlessly short and razor-sharp (~65 to 110 English words TOTAL — cut >50% of usual filler!).\n"
            "- MUST DO: Place the character against a HUGE, clean, uncluttered minimalist backdrop (stark sunlit white/ivory wall, seamless deep crimson/cobalt void, crisp architectural plane, or pure mist) "
            "with ONE razor-sharp directional light & hard cast shadow, ONE electric graphic silhouette/pose + piercing micro-expression, and AT MOST ONE high-contrast symbolic object.\n"
            "- STRICTLY FORBIDDEN IN THIS CUT: ZERO busy cities, ZERO giant megastructures, ZERO crowded multi-prop backgrounds, ZERO verbose paragraph-length descriptions!"
        ),
        "props_mandate": (
            "- EXTREME MINIMALISM RULE: Use AT MOST ONE single high-contrast accent (or ZERO props — pure hard shadow & negative space!). STRICTLY NO cluttered foreground or background scenery!"
        ),
    },
}

DIRECTOR_CREATIVITY_LEVELS: Dict[str, Dict[str, str]] = {
    "grounded": {
        "label": "稳健日常",
        "en_rule": (
            "CREATIVITY DIAL = GROUNDED EVERYDAY: Keep staging natural, believable, and understated — "
            "authentic everyday posture, gentle natural lighting, realistic clothing textures, zero theatrical exaggeration."
        ),
    },
    "cinematic": {
        "label": "电影反差",
        "en_rule": (
            "CREATIVITY DIAL = VIVID CINEMATIC STORYTELLING (鲜活电影感 · 拒绝死板站桩): Stage a radiant, alive 'split-second in-progress' "
            "film still with rich spatial depth, expressive natural movement, sparkling atmospheric light (sunbeams, sea-spray, snow glint, floating petals, "
            "or glowing window dust motes), and genuine emotional warmth or charm — NEVER stiff lifeless standing poses, and NEVER gloomy dingy gloom unless asked!"
        ),
    },
    "wild": {
        "label": "天马行空",
        "en_rule": (
            "CREATIVITY DIAL = BOLD EDITORIAL / HIGH-CONCEPT IMAGINATION: Push framing, perspective tension, motion dynamics, "
            "surreal/poetic spatial storytelling, and striking light-shadow drama to magazine-cover or key-visual peak, "
            "while STILL strictly locking the character's exact hair/eyes/age/height invariants!"
        ),
    },
}

SERIES_BEAT_DIRECTIVES: Tuple[Tuple[str, str], ...] = (
    ("定场远中景", "SERIES BEAT #1 (ESTABLISHING WIDE-MEDIUM): Show generous environment storytelling and full silhouette rhythm in this exact visual world & outfit."),
    ("中景动作瞬间", "SERIES BEAT #2 (DYNAMIC MEDIUM ACTION): Step closer to waist-up / thigh-up with a brand-new mid-action gesture, opposite body angle, and kinetic fabric/hair motion while keeping the EXACT same outfit, palette, and visual grammar."),
    ("近景神态特写", "SERIES BEAT #3 (INTIMATE CLOSE-UP MICRO-EXPRESSION): Push into a dramatic chest-up / face-and-hands close-up capturing a vivid subtle micro-expression and tactile foreground accents while keeping the EXACT same outfit collar/hair/lighting world."),
    ("余韵回眸切片", "SERIES BEAT #4 (ATMOSPHERIC AFTERMATH / OVER-SHOULDER TURN): Stage a poetic over-the-shoulder glance or wind-swept turning beat with rich negative space and lingering visual motifs in the EXACT same outfit & visual world."),
)

REROLL_PART_GUIDES: Dict[str, Dict[str, str]] = {
    "outfit": {
        "label": "只换穿搭",
        "rule": (
            "TARGETED SURGICAL RE-ROLL = OUTFIT ONLY: Keep the character's locked appearance, pose, micro-expression, camera angle, "
            "background setting, lighting, and visual accents INTACT. Completely replace ONLY her clothing/footwear/wearable accessories "
            "with a fresh, distinct, age-appropriate outfit that harmonizes with the scene's palette and lighting."
        ),
    },
    "expression_pose": {
        "label": "只换表情动作",
        "rule": (
            "TARGETED SURGICAL RE-ROLL = MICRO-EXPRESSION & POSE ONLY: Keep the character's locked appearance, exact outfit, "
            "background setting, lighting polarity, and visual style INTACT. Completely reinvent ONLY her body posture, head tilt, "
            "hand action, and all 5 micro-expression details (eyebrows, eye gaze/sparkle, cheek blush/tension, lip micro-motion, in-progress hand gesture)."
        ),
    },
    "scene_lighting": {
        "label": "只换场景光影",
        "rule": (
            "TARGETED SURGICAL RE-ROLL = SCENE, PROPS & LIGHTING ONLY: Keep the character's locked appearance, exact outfit, "
            "and core personality vibe INTACT. Completely reinvent ONLY the environment/location, time of day, lighting setup, "
            "color temperature, and 2-3 medium-appropriate foreground props/visual accents."
        ),
    },
    "camera_angle": {
        "label": "只换镜头视角",
        "rule": (
            "TARGETED SURGICAL RE-ROLL = CAMERA ANGLE & COMPOSITION FLOW ONLY: Keep the character's locked appearance, exact outfit, "
            "and world/location INTACT. Dramatically shift ONLY the camera angle, focal length, framing distance, and composition flow "
            "(e.g. from eye-level medium to dramatic low-angle wide, playful high-angle tilt, Dutch diagonal tension, or intimate through-foreground-framing shot)."
        ),
    },
}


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


# ============================================================================
# 4-Dimensional Orthogonal Full-Spectrum Creative Divergence Matrix (v1.5.1)
# Additive (ZERO genre deletion!): 10 Realms × 8 Lighting Polarities × 10 Compositions × 8 Tones = 6,400+ springboards!
# Each entry is an OPEN springboard (not a rigid cage) encouraging limitless original invention.
# ============================================================================

# Axis 1: 10 Broad Creative Worlds (covers bright nature, cozy lifestyle, urban/rain/alley, fantasy, eastern, sci-fi, studio, transit, surreal!)
SPECTRUM_WORLDS: Tuple[Tuple[str, str], ...] = (
    ("ocean_water", "WORLD REALM = OCEAN, COAST & WATER: freely invent a vivid aquatic/coastal setting (e.g. sparkling summer beach surf, sunlit turquoise pool caustics, breezy coastal lighthouse cliff, glass aquarium corridor, rain-mirror harbor pier, or seaside boardwalk)."),
    ("nature_climate", "WORLD REALM = WILD NATURE, SEASONS & LANDFORMS: freely invent a breathtaking natural/seasonal landscape (e.g. sunlit powdery winter snowfield, breezy blossom/dandelion meadow, golden autumn ginkgo trail, misty emerald pine forest, desert starlight dunes, alpine snow peak above clouds, or wildflower hillside)."),
    ("cozy_interior", "WORLD REALM = INTIMATE INDOOR & EVERYDAY LIFE: freely invent a rich lived-in interior or cozy window moment (e.g. sunlit pastel bedroom rug with open blue-sky window, warm golden-hour venetian-blind cafe/table, airy glass flower conservatory, sunlit art loft, cozy snowy window nook, vintage bookshop, bakery corner, or midnight convenience store)."),
    ("urban_architecture", "WORLD REALM = CITY STREETS & ARCHITECTURAL GEOMETRY: freely invent a striking urban/architectural scene (e.g. clean open sky observation terrace, bustling crosswalk, vintage European cobblestone lane, sunset overpass, subway platform, rainbow-after-rain shopping street, or moody rain-slick neon alley/stairway — vary widely!)."),
    ("fantasy_wonder", "WORLD REALM = WHIMSICAL FANTASY & DREAMSCAPE: freely invent a magical or storybook setting (e.g. sunlit floating botanical garden, celestial observatory dome, glowing jellyfish night sky, ancient treehouse terrace, crystal cavern, drifting hot-air balloon sea, or soaring magical library)."),
    ("eastern_festival", "WORLD REALM = EASTERN AESTHETICS & FESTIVE CULTURE: freely invent an atmospheric East-Asian or festive setting (e.g. cliffside misty pavilion & bamboo grove, vermilion temple wall in crisp falling snow, Jiangnan rain-water canal, summer festival lantern waterfront & fireworks, sakura railway crossing, or glowing night market)."),
    ("scifi_cyber", "WORLD REALM = FUTURISTIC SCI-FI, CYBER & INDUSTRIAL: freely invent a sleek futuristic or tech-aesthetic world (e.g. holographic neon metropolis, clean silver-white orbital station window overlooking Earth, sunlit retro-futuristic monorail, overgrown mecha ruins, or glowing cyber arcade)."),
    ("stage_editorial", "WORLD REALM = FASHION STUDIO, STAGE & ART SPACE: freely invent a curated editorial or artistic space (e.g. grand theater spotlight & velvet drapes, sunlit modern art gallery with sharp shadows, vibrant pastel amusement park & ferris wheel, colorful skate/graffiti plaza, or minimalist color-block studio)."),
    ("transit_journey", "WORLD REALM = MOTION, VEHICLES & JOURNEY MOMENTS: freely invent a captivating travel/motion moment (e.g. airy coastal train car cruising beside the glittering sea, vintage bicycle coasting down a sunny flower road, alpine cable car over clouds, snow-country steam train, or twilight ferry deck)."),
    ("surreal_graphic", "WORLD REALM = POETIC SURREAL & GRAPHIC SPACE: freely invent a bold visual-metaphor space (e.g. endless shallow sky-mirror horizon, floating doorways in sunlit clouds, drifting giant origami/paper ribbons, refractive prism hall, or poetic inverted reflections)."),
)

# Axis 2: 8 Full-Spectrum Lighting & Color Polarities ("bright" vs "dramatic" — ALL preserved, balanced dynamically!)
SPECTRUM_LIGHTING: Tuple[Tuple[str, str, str], ...] = (
    ("radiant_daylight", "bright", "LIGHTING & COLOR = RADIANT CLEAR DAYLIGHT: crisp brilliant sunshine, vivid sky-blue & white bounce light, translucent luminous hair rim highlights, clean vibrant colors and joyful breathable airiness."),
    ("golden_sunbeams", "bright", "LIGHTING & COLOR = WARM GOLDEN-HOUR SUNBEAMS: rich amber-honey sunlight streaming diagonally through windows/leaves with glowing floating dust motes, warm peach-gold rim light and velvety cozy depth."),
    ("pastel_prism", "bright", "LIGHTING & COLOR = AIRY PASTEL & PRISM REFRACTION: luminous translucent pastel palette (sky cyan, soft lemon, rose pink, mint) with rainbow lens glint, shimmering caustics or dewy light bloom."),
    ("morning_godrays", "bright", "LIGHTING & COLOR = CRISP MORNING MIST & GOD-RAYS: fresh cool-gold sunrise shafts piercing light mist/foliage/snow with sparkling highlights and clean sky-tinted shadows."),
    ("highkey_crisp", "bright", "LIGHTING & COLOR = HIGH-KEY CLEAN BRIGHTNESS: bright luminous open-air or clean architectural bounce light with crisp graphic cast shadows and punchy jewel-like accent colors."),
    ("pastel_twilight", "dramatic", "LIGHTING & COLOR = ROSE-GOLD & LAVENDER TWILIGHT DUSK: breathtaking sunset-to-blue-hour transition with glowing magenta-amber horizon flare against deep cool periwinkle twilight."),
    ("cool_rainy_film", "dramatic", "LIGHTING & COLOR = POETIC COOL OVERCAST / RAINY FILM: atmospheric cyan-slate cool natural light, glistening wet reflections, crisp skin & hair illumination cutting through refined moody depth (clean filmic clarity, never muddy!)."),
    ("neon_dramatic", "dramatic", "LIGHTING & COLOR = VIVID NEON / MOONLIT / SPOTLIGHT DRAMA: high-contrast cinematic dual-tone rim lighting (electric cyan/magenta neon, silver moonlight, or warm stage spotlight against deep sapphire night)."),
)

# Axis 3: 10 Diverse Camera & Composition Geometries (true multi-composition divergence!)
SPECTRUM_COMPOSITIONS: Tuple[Tuple[str, str], ...] = (
    ("fisheye_wide", "COMPOSITION = EXHILARATING ULTRA-WIDE FISHEYE: playful curved wide-angle distortion with dramatic foreground-to-background depth and soaring open space."),
    ("low_angle_sky", "COMPOSITION = HEROIC LOW-ANGLE WORM'S-EYE: camera placed near ground/water level tilting upward, letting hair, outfit and vast sky/architecture sweep overhead."),
    ("topdown_overhead", "COMPOSITION = PLAYFUL TOP-DOWN OVERHEAD: crisp bird's-eye angle looking down at the character sprawling, turning, or looking up with striking radial floor/ground geometry."),
    ("foreground_peek", "COMPOSITION = INTIMATE FOREGROUND FRAME-WITHIN-FRAME: shot through softly blurred natural foreground framing (blooming branches, open window sash, sheer curtain, sparkling droplets, or glass edge)."),
    ("mirror_reflection", "COMPOSITION = POETIC MIRROR / WATER REFLECTION: crisp symmetrical or tilted reflection across shallow clear water, a glass pane, wet pavement, or handheld mirror."),
    ("over_shoulder_turn", "COMPOSITION = CANDID OVER-THE-SHOULDER TURN: caught mid-turn looking back toward the camera with dynamic hair sweep and deep environmental perspective ahead."),
    ("diagonal_motion", "COMPOSITION = KINETIC DIAGONAL ACTION TRACKING: bold Dutch-tilt diagonal lines, wind-whipped movement, and foreshortened hand/stride bursting toward the lens."),
    ("centered_poster", "COMPOSITION = ICONIC SYMMETRICAL POSTER FRAMING: commanding balanced editorial composition with sweeping visual symmetry and clean breathing space around the silhouette."),
    ("wide_scenic_story", "COMPOSITION = CINEMATIC WIDE ENVIRONMENTAL VISTA: generous wide shot harmonizing the character's expressive pose with an expansive, breathtaking world around her."),
    ("hands_eyes_closeup", "COMPOSITION = TACTILE CLOSE-UP HANDS & EYES: intimate chest-up / face-and-hands framing where micro-expression, sparkling eyes, and an expressive hand action fill the frame with warmth."),
)

# Axis 4: 8 Visual & Narrative Tones (true multi-style / multi-mood divergence!)
SPECTRUM_TONES: Tuple[Tuple[str, str], ...] = (
    ("healing_warm", "NARRATIVE TONE = WARM HEALING & TENDER: comforting, sunlit, emotionally resonant slice of beauty."),
    ("energetic_playful", "NARRATIVE TONE = LIVELY PLAYFUL & RADIANT: infectious joyful energy, mischievous charm, or buoyant motion."),
    ("fashion_editorial", "NARRATIVE TONE = HIGH-FASHION EDITORIAL COVER: crisp stylish poise, bold graphic color discipline, and magazine-cover polish."),
    ("poetic_film", "NARRATIVE TONE = POETIC ARTHOUSE FILM STILL: quiet cinematic storytelling, nostalgic breathability, and lingering emotional subtext."),
    ("storybook_wonder", "NARRATIVE TONE = WHIMSICAL STORYBOOK WONDER: enchanting dreamlike curiosity, sparkling light particles, and magical discovery."),
    ("kinetic_impact", "NARRATIVE TONE = BOLD KINETIC VISUAL IMPACT: exhilarating speed, wind-blown dynamism, and unforgettable visual punch."),
    ("relaxed_candid", "NARRATIVE TONE = RELAXED UNPOSED SNAPSHOT: effortlessly natural, intimate, off-guard everyday authenticity."),
    ("charismatic_drama", "NARRATIVE TONE = CHARISMATIC THEATRICAL DRAMA: magnetic presence, striking light-shadow interplay, and bold emotional tension."),
)

REROLL_PIVOT_AXES: Tuple[Tuple[str, str], ...] = SPECTRUM_WORLDS

_MINIMAL_PIVOT_AXES: Tuple[Tuple[str, str, str], ...] = (
    ("min_ivory_slash", "bright", "MINIMALIST STAGE: Clean sunlit ivory/chalk architectural wall with one sharp diagonal sunbeam and crisp cast shadow."),
    ("min_sky_blue_void", "bright", "MINIMALIST STAGE: Vast cloudless radiant azure-to-white sky backdrop with dazzling backlit hair rim light."),
    ("min_peach_studio", "bright", "MINIMALIST STAGE: Luminous warm peach-gold editorial backdrop with clean translucent highlights and one vivid accent color."),
    ("min_crimson_noir", "dramatic", "MINIMALIST STAGE: Seamless deep midnight/crimson studio void with one razor-sharp cold-white overhead spotlight."),
)

_ABSURD_PIVOT_AXES: Tuple[Tuple[str, str, str], ...] = (
    ("abs_sunny_beach_chaos", "bright", "ABSURD COMEDY STAGE: Bright sunny summer beach where something hilariously impossible unfolds beside her umbrella/towel while she stays deadpan."),
    ("abs_bright_kitchen", "bright", "ABSURD COMEDY STAGE: Sun-drenched cozy home kitchen where a hilariously over-the-top dessert or pet catastrophe unfolds while she stays smug or unfazed."),
    ("abs_transit_parade", "bright", "ABSURD COMEDY STAGE: Brightly lit train car or crosswalk where an outrageous parade of animals or gravity-defying luggage surrounds her."),
    ("abs_midnight_konbini", "dramatic", "ABSURD COMEDY STAGE: Glowing midnight convenience store aisle with a hilariously bizarre everyday mishap happening right behind her."),
)


def _sample_4d_creative_combos(
    count: int = 1,
    used_axes: Sequence[str] = (),
    *,
    dir_key: str = "",
    del_key: str = "",
    mood_norm: str = "auto",
    wants_dark: bool = False,
) -> List[Dict[str, str]]:
    """Sample `count` orthogonal (World × Lighting × Composition × Tone) creative springboards with zero genre deletion & balanced bright/dramatic diversity."""
    used_set = {str(x).strip() for x in (used_axes or []) if str(x).strip()}
    comps = list(SPECTRUM_COMPOSITIONS)
    tones = list(SPECTRUM_TONES)
    random.shuffle(comps)
    random.shuffle(tones)

    # Special tightly scoped delusion cuts (minimalist / absurd comedy) still vary both bright & dramatic lighting + camera + tone!
    if dir_key == "delusion" and del_key in ("minimal_high_impact", "absurd_contrast"):
        src = list(_MINIMAL_PIVOT_AXES if del_key == "minimal_high_impact" else _ABSURD_PIVOT_AXES)
        if mood_norm in ("bright_energetic", "gentle_healing", "lazy_cozy"):
            src = [x for x in src if x[1] == "bright"] or src
        elif wants_dark or mood_norm == "cinematic_cool":
            src = [x for x in src if x[1] == "dramatic"] or src
        avail = [x for x in src if x[0] not in used_set] or src
        random.shuffle(avail)
        out: List[Dict[str, str]] = []
        for i in range(count):
            w_id, pol, w_rule = avail[i % len(avail)]
            c_id, c_rule = comps[i % len(comps)]
            t_id, t_rule = tones[i % len(tones)]
            out.append({
                "axis_id": w_id,
                "polarity": pol,
                "directive": f"{w_rule} | {c_rule} | {t_rule}",
            })
        return out

    # Full 10-World spectrum! Filter out surreal/fantasy worlds ONLY for grounded extreme_framing cut
    worlds_all = list(SPECTRUM_WORLDS)
    if dir_key == "delusion" and del_key == "extreme_framing":
        worlds_all = [w for w in worlds_all if w[0] not in ("fantasy_wonder", "surreal_graphic")]
    avail_worlds = [w for w in worlds_all if w[0] not in used_set]
    if len(avail_worlds) < count:
        avail_worlds = worlds_all
    random.shuffle(avail_worlds)
    picked_worlds = avail_worlds[:count]

    bright_lights = [l for l in SPECTRUM_LIGHTING if l[1] == "bright"]
    dramatic_lights = [l for l in SPECTRUM_LIGHTING if l[1] == "dramatic"]
    random.shuffle(bright_lights)
    random.shuffle(dramatic_lights)

    picked_lights: List[Tuple[str, str, str]] = []
    if wants_dark or mood_norm == "cinematic_cool":
        pool_l = dramatic_lights + bright_lights
        picked_lights = [pool_l[i % len(pool_l)] for i in range(count)]
    elif mood_norm in ("bright_energetic", "gentle_healing", "lazy_cozy"):
        pool_l = bright_lights + [l for l in dramatic_lights if l[0] == "pastel_twilight"]
        picked_lights = [pool_l[i % len(pool_l)] for i in range(count)]
    elif count >= 3:
        # Auto mood 3x Storyboard: guarantee 2 luminous/bright/warm + 1 dusk/cool/dramatic (shuffled!) -> full spectrum, never 3 pitch-black clones!
        mix = [bright_lights[0], bright_lights[1 % len(bright_lights)], dramatic_lights[0]]
        random.shuffle(mix)
        picked_lights = mix[:count]
    else:
        # Auto mood 1x: natural 70% bright/luminous + 30% dusk/cool/dramatic (full spectrum preserved!)
        pool_l = bright_lights if random.random() < 0.72 else dramatic_lights
        picked_lights = [pool_l[0]]

    combos: List[Dict[str, str]] = []
    for i in range(count):
        w_id, w_rule = picked_worlds[i % len(picked_worlds)]
        l_id, l_pol, l_rule = picked_lights[i % len(picked_lights)]
        c_id, c_rule = comps[i % len(comps)]
        t_id, t_rule = tones[i % len(tones)]
        combos.append({
            "axis_id": w_id,
            "lighting_id": l_id,
            "polarity": l_pol,
            "directive": f"{w_rule}\n    {l_rule}\n    {c_rule}\n    {t_rule}",
        })
    return combos


def _pick_reroll_pivot_axis(used_axes: Sequence[str] = (), *, dir_key: str = "", del_key: str = "", mood_norm: str = "auto", wants_dark: bool = False) -> Tuple[str, str]:
    c = _sample_4d_creative_combos(1, used_axes, dir_key=dir_key, del_key=del_key, mood_norm=mood_norm, wants_dark=wants_dark)[0]
    return c["axis_id"], c["directive"]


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
    base_spec = rd_config.resolve_base_model_spec(base_model, custom_base_model)
    base_id = str(base_spec.get("id") or "krea2")
    base_disp = str(base_spec.get("display_name") or "Krea 2")
    fmt = style_mode if style_mode in _FORMAT_GUIDES else str(base_spec.get("default_prompt_mode") or "natural_en")
    fmt_rule = _FORMAT_GUIDES[fmt]
    is_zero_neg = base_id in ("krea2", "flux", "moss", "zimage")

    dir_raw = str(direction or "").strip().lower()
    if dir_raw and dir_raw not in DIRECTOR_DIRECTION_GUIDES:
        return {
            "ok": False,
            "final_prompt": "",
            "error": f"当前 ComfyUI 后台尚未加载发散方向「{dir_raw}」（前端已刷新但后端未重启），请彻底重启 ComfyUI 后再试！",
        }
    dir_key = dir_raw or "daily_candid"
    dir_spec = DIRECTOR_DIRECTION_GUIDES[dir_key]
    del_key = str(delusion_flavor or "extreme_framing").strip().lower()
    if del_key not in DELUSION_FLAVOR_GUIDES:
        del_key = "extreme_framing"
    del_spec = DELUSION_FLAVOR_GUIDES[del_key]
    crea_key = str(creativity_level or "cinematic").strip().lower()
    if crea_key not in DIRECTOR_CREATIVITY_LEVELS:
        crea_key = "cinematic"
    crea_spec = DIRECTOR_CREATIVITY_LEVELS[crea_key]
    eff_variants = 3 if int(variant_count or 1) >= 3 else 1
    series_prev_clean = str(series_prev_prompt or "").strip()
    is_series_next = bool(series_prev_clean)
    if is_series_next:
        eff_variants = 1
    eff_break_outfit = bool(break_outfit) if break_outfit is not None else (
        False if dir_key == "polish_only" else (str(gen_mode or "").strip().lower() != "replicate")
    )
    mode_norm = "replicate" if (dir_key == "polish_only" and not eff_break_outfit) else "diverge"
    mood_norm = str(mood_override or "auto").strip().lower()
    if mood_norm not in DIRECTOR_MOOD_PRESETS:
        mood_norm = "auto"
    mood_spec = DIRECTOR_MOOD_PRESETS[mood_norm]

    # Auto-load Style Corridor card thumbnail & triggers if provided!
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
            eff_ref_img = _resolve_gallery_card_image(gallery_card)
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
        return {
            "ok": False,
            "final_prompt": "",
            "error": "你选择了「自定义发散方向」，请先在上方输入框写下想画的场景、氛围或脑洞！",
        }

    if dir_key == "same_vibe_diverge" and not confirmed_canvas_prompt:
        return {
            "ok": False,
            "final_prompt": "",
            "error": "你选择了「🌀 同类型视觉发散」，请先在第 3 步核对并点「✅ 是这套画风的词」确认当前画布提示词（或展开粘贴一段参考提示词）！",
        }

    if eff_ref_img is None and not confirmed_canvas_prompt and not (user_draft or "").strip() and not char_name and not (extra_instruction or "").strip() and not card_title and not custom_dir_clean and not merged_loras:
        return {
            "ok": False,
            "final_prompt": "",
            "error": "请先在第 1 步确认画风底子或在第 2 步选定角色后再开始发散生成。",
        }

    # Locate active character LoRA rel_path for automatic 4-tier visual grounding!
    char_lora_rel = str(cinfo.get("rel_path") or "").strip()
    if not char_lora_rel:
        for raw in merged_loras:
            if isinstance(raw, dict) and raw.get("checked") is not False and raw.get("on") is not False:
                if _classify_lora_role(raw) == "character":
                    char_lora_rel = str(raw.get("rel_path") or raw.get("filename") or "").strip()
                    if not char_name:
                        char_name = str(raw.get("display_name") or raw.get("filename") or "").strip()
                    break

    # Patch 1: Load cached / built-in profile OR auto-fetch character preview image(s) on first run!
    cached_prof = rd_characters.load_cached_char_profile(rel_path=char_lora_rel, name=char_name) if (char_lora_rel or char_name) else None
    bc_match = None
    if not cached_prof and (char_name or char_name_en):
        bc_match = rd_characters.match_builtin_character(char_name or char_name_en, char_name_en or char_name)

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
        # Zero-friction first-run grounding: grab 1-2 real preview images of this character LoRA directly!
        char_vision_imgs, char_vision_source = rd_characters.resolve_character_lora_preview_images(
            char_lora_rel, max_images=2, allow_network=True
        )

    # Zero-Hallucination Safety Gate: if user mounted an unknown character LoRA with NO profile AND NO image anywhere
    if char_lora_rel and not char_invariants and not char_hair_eye and not char_vision_imgs and bc_match is None:
        return {
            "ok": False,
            "final_prompt": "",
            "needs_char_ref": True,
            "error": (
                f"未找到角色 LoRA《{char_name or char_lora_rel}》的本地或 C 站预览图；"
                "为防 AI 靠英文文件名瞎编外貌与体型，请在第 2 步「贴一张角色图」或简写一句发色/发型/身高后再生成！"
            ),
        }

    conflict_audit = audit_lora_conflicts(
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

    # Patch 2: Strictly separate CHARACTER triggers (go FIRST!) from STYLE triggers (go LAST + dark scrubbing!)
    _SKIP_GENERIC_TRIGS = {
        "comical_expression", "masterpiece", "best quality", "very aesthetic",
        "style", "lighting", "contrast", "shadows", "highlights", "dramatic",
        "dark", "illuminated", "evocative", "volumetric", "oil painting", "brushstroke",
    }
    _OUTFIT_ANCHOR_TRIGS = {
        "default_outfit", "canon_outfit", "original_outfit", "default_costume",
        "base_outfit", "alt_skin", "default_dress", "default_uniform",
    }

    combined_scene_hint = f"{custom_dir_clean} {extra_instruction} {lore_hint}"
    user_wants_dark = bool(mood_norm == "cinematic_cool" or _DARK_SCENE_HINT_RE.search(f"{custom_dir_clean} {extra_instruction}"))

    # Sample 4D orthogonal creative springboard(s) upfront so lighting polarity can also govern dark-LoRA trigger scrubbing accurately!
    eff_is_reroll = bool(is_reroll and not is_series_next)
    auto_stage_allowed = (
        not is_series_next
        and dir_key not in ("custom", "same_vibe_diverge", "polish_only")
        and eff_ref_img is None
    )
    sampled_combos: List[Dict[str, str]] = []
    if eff_is_reroll or auto_stage_allowed:
        sampled_combos = _sample_4d_creative_combos(
            3 if eff_variants == 3 else 1,
            used_reroll_axes,
            dir_key=dir_key,
            del_key=del_key,
            mood_norm=mood_norm,
            wants_dark=user_wants_dark,
        )

    if dir_key == "same_vibe_diverge" and mood_norm == "auto":
        # Follow confirmed canvas prompt polarity: scrub dark triggers ONLY if reference prompt is bright/white-canvas and not dark/nocturnal!
        is_bright_or_daytime = bool(_WHITE_OR_HIGHKEY_CANVAS_RE.search(confirmed_canvas_prompt)) and not bool(_DARK_SCENE_HINT_RE.search(confirmed_canvas_prompt))
    elif mood_norm in ("bright_energetic", "gentle_healing", "lazy_cozy"):
        is_bright_or_daytime = True
    elif user_wants_dark:
        is_bright_or_daytime = False
    elif sampled_combos:
        # Dynamic polarity-aware scrubbing: scrub dark triggers whenever majority/current sampled frame is bright; KEEP them when dramatic/nocturnal is sampled!
        bright_cnt = sum(1 for c in sampled_combos if c.get("polarity") == "bright")
        is_bright_or_daytime = bright_cnt > 0
    else:
        is_bright_or_daytime = mood_norm == "auto" and not _DARK_SCENE_HINT_RE.search(combined_scene_hint) and (
            dir_key in ("daily_candid", "date_warm") or bool(_BRIGHT_LORE_HINT_RE.search(combined_scene_hint))
        )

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
        low = s.lower()
        # Patch 2: Never inject Caravaggio / tenebrism / chiaroscuro into bright/daytime/cafe scenes!
        if is_bright_or_daytime and (is_dark_lora or _DARK_STYLE_TRIGGER_RE.search(s)):
            if s not in scrubbed_dark_triggers:
                scrubbed_dark_triggers.append(s)
            return
        norm_low = re.sub(r"[()\[\]]+", "", low)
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
        role = _classify_lora_role(raw)
        if role in ("style", "dark_contrast"):
            has_active_style_lora = True
        disp = str(raw.get("display_name") or raw.get("filename") or raw.get("rel_path") or "").strip()
        lora_lines.append(f"- [{role}] {disp} (weight={w:.2f})")
        t_raw = raw.get("triggers") if isinstance(raw.get("triggers"), list) else re.split(r"[,;\n]+", str(raw.get("trigger_words") or raw.get("triggers") or ""))
        for t in t_raw:
            if role == "character":
                _add_char_trig(t)
            elif role in ("style", "dark_contrast"):
                _add_style_trig(t, is_dark_lora=(role == "dark_contrast"))
    for t in re.split(r"[,;\n]+", char_triggers_raw):
        _add_char_trig(t)
    for t in re.split(r"[,;\n]+", card_trigs):
        _add_style_trig(t, is_dark_lora=False)

    char_triggers_str = ", ".join(char_trigs_list)
    style_triggers_str = ", ".join(style_trigs_list)
    all_protected_trigs = ", ".join(char_trigs_list + style_trigs_list)

    # Build character & lore instructions (Patch 1 + Patch 3 + use_character_lore toggle!)
    char_lines: List[str] = []
    if char_name or char_name_en:
        label = f"{char_name} ({char_name_en})" if (char_name and char_name_en and char_name != char_name_en) else (char_name or char_name_en)
        if char_franchise:
            label += f" — from {char_franchise}"
        char_lines.append(f"- Target Character: {label}")
    if char_triggers_str:
        char_lines.append(f"- PRIMARY CHARACTER TRIGGER (MUST PLACE FIRST AT POSITION 0): {char_triggers_str}")
    if char_age_body:
        char_lines.append(f"- LOCKED AGE, HEIGHT & BODY PROPORTIONS (UNBREAKABLE): {char_age_body}")
    if char_invariants:
        char_lines.append(f"- LOCKED CONCRETE PHYSICAL APPEARANCE (MUST WRITE EXPLICITLY): {char_invariants}")
    elif char_hair_eye:
        char_lines.append(f"- LOCKED HAIR & EYES: {char_hair_eye}")
    elif char_vision_imgs:
        char_lines.append(
            "- VISUAL GROUNDING FROM ATTACHED CHARACTER SHOWCASE IMAGE(S): Carefully inspect the attached character preview image(s) "
            "and write EVERY concrete physical detail you actually see: exact hair color & highlights/streaks, exact hairstyle geometry "
            "(e.g. low twin tails, short bob, long straight — DO NOT change it!), bang coverage (e.g. bangs covering one eye), "
            "exact eye color/pupils, exact hairpins/horns/ears/tail shapes, AND her TRUE age & stature (e.g. petite ~140cm young teen girl vs tall adult woman)!"
        )

    if custom_outfit.strip():
        char_lines.append(f"- Explicit Custom Outfit (MUST wear this): {custom_outfit.strip()}")
    elif eff_break_outfit:
        char_lines.append(
            "- WARDROBE CHOICE = BREAK ORIGINAL COSTUME (打破原皮换新穿搭): Replace ONLY her clothing/shoes/accessories with a fresh outfit. "
            "UNBREAKABLE RED LINE: NEVER change her hair color, hairstyle structure (e.g. keep low twin tails as low twin tails, NEVER retie into a side ponytail!), "
            "bang coverage, signature hairpins/horns/ears, eye color, OR her true age & height/body proportions!"
        )
    else:
        canon_bit = f": {char_outfit}" if char_outfit else " (preserve the character's iconic original/canon outfit accurately)"
        char_lines.append(f"- WARDROBE CHOICE = KEEP ORIGINAL CANON OUTFIT (保留角色原皮服装){canon_bit}.")

    if use_character_lore:
        lore_rule_parts = [
            "CHARACTER LORE, AGE & PERSONALITY ALIGNMENT ENABLED (关联角色背景、性格与年龄设定):",
            "1) Before choosing clothing, pose, and props, strictly verify the character's REAL age/height, canon personality, and franchise world.",
            "2) If the character is petite/young/teen (e.g. ~135-150cm), design youthful/playful/cozy age-appropriate clothes and everyday items — STRICTLY FORBID mature adult-woman tropes (NO slip dresses, NO thin leather waist belts, NO reading newspapers, NO wine glasses, NO office heels).",
            "3) Avoid OOC actions that contradict her canon personality.",
        ]
        if lore_hint:
            lore_rule_parts.append(f"4) Known personality/lore context: {lore_hint}")
        if char_ooc_taboos:
            lore_rule_parts.append(f"5) Explicit OOC taboos to AVOID: {char_ooc_taboos}")
        char_lines.append("\n  ".join(lore_rule_parts))
    else:
        char_lines.append(
            "- FREE DIVERGENCE MODE (未强制绑定背景性格): You may explore bold creative/AU scenarios freely, "
            "while STILL strictly preserving concrete hair color/style/bangs/eyes/accessories and real age/height proportions!"
        )
    char_block = "\n".join(char_lines) if char_lines else "- No fixed character named; design an appealing original subject matching the direction."

    audit_summary = (
        "\n".join(f"- [{w['severity'].upper()}] {w['title']}: {w['detail']}" for w in conflict_audit["warnings"])
        if conflict_audit["warnings"]
        else "- No critical LoRA slider conflicts detected."
    )

    direction_block = f"CHOSEN CREATIVE DIRECTION = {dir_spec['label']}:\n- {dir_spec['en_rule']}"
    if dir_key == "custom" and custom_dir_clean:
        direction_block += f"\n- USER'S EXACT CUSTOM DIRECTION (HIGHEST CREATIVE PRIORITY): {custom_dir_clean}"
    elif dir_key == "theme_shoot" and theme_clean:
        direction_block += f"\n- SELECTED THEME SUB-GENRE: {theme_clean}"
    elif dir_key == "delusion":
        direction_block += f"\n- {del_spec['en_rule']}"
        if use_character_lore:
            direction_block += (
                "\n- CHARACTER-NATIVE DELUSION (防 OOC 角色内核狂想): Build this hyperbolic vision directly from what THIS character "
                "would wildly daydream or exaggerate within her true personality & age/stature — bold and unforgettable, never OOC!"
            )

    avoid_clean = [str(x).strip()[:140] for x in (avoid_scenarios or []) if str(x).strip()][-10:]
    prev_snip_clean = str(previous_prompt_snippet or "").strip()[:480]
    reroll_axis_id = sampled_combos[0]["axis_id"] if sampled_combos else ""
    reroll_top_block = ""
    reroll_tail_reminder = ""
    nonce_val = str(reroll_nonce or "").strip() or f"{random.randint(100000, 999999)}"

    if eff_is_reroll:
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
        if sampled_combos and eff_variants == 1:
            reroll_top_block += (
                f"\n[4D FULL-SPECTRUM CREATIVE SPRINGBOARD #{nonce_val}] Use these 4 orthogonal coordinates as an open launching pad to invent an original, unforgettable concrete scene (NEVER narrow down to one repetitive gloomy alley cliché!):\n"
                f"    {sampled_combos[0]['directive']}\n"
            )
        if avoid_clean and not is_series_next:
            banned_txt = "\n".join(f"  * {x}" for x in avoid_clean)
            reroll_top_block += (
                f"\n[Fresh Creative Seed #{nonce_val}] DO NOT REPEAT THESE RECENT SCENES, OBJECTS, OR MOTIFS FROM EARLIER RUNS:\n"
                f"{banned_txt}\n"
                "Invent a completely fresh scenario strictly faithful to the chosen Direction/Cut below!\n"
            )
    avoid_block = ""

    expr_boost_rule = (
        "\n- MICRO-EXPRESSION BOOST ENABLED (微表情加强已开启): Push facial expressiveness even further — add vivid asymmetric charm (playful wink / subtle puffed cheek / sly tilted grin / surprised sparkling widened eyes / lively 3/4 head tilt with candid eye contact) while staying natural and attractive, never distorted."
        if enhance_micro_expression
        else ""
    )

    if is_zero_neg:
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
    if lora_first_purify and has_active_style_lora and fmt != "nai_artist":
        lora_purify_rule = (
            "\n- LORA-FIRST ZERO-MEDIUM RULE (CRITICAL): Active style LoRAs control brushwork and medium! "
            "DO NOT write generic medium labels ('anime illustration', 'cel shading', 'watercolor', 'impasto', '2D anime style', 'oil painting'). "
            "Describe lighting polarity, camera lens, depth of field, color temperature, surface materials, micro-expression, and story props."
        )

    ar_rule = ""
    if aspect_id or (canvas_width > 0 and canvas_height > 0):
        ar_desc = _ASPECT_FRAMING_GUIDES.get(aspect_id, f"{aspect_id} frame" if aspect_id else "")
        dim_bit = f" ({canvas_width}x{canvas_height})" if (canvas_width > 0 and canvas_height > 0) else ""
        ar_rule = f"\n- ACTIVE WORKFLOW CANVAS ASPECT RATIO: {ar_desc}{dim_bit}. Compose naturally for this frame orientation so head and hands fit comfortably."

    # Build explicit multi-image manifest so VLM never confuses character reference images vs style reference image!
    images: List[Image.Image] = []
    img_manifest_lines: List[str] = []
    if char_vision_imgs:
        for idx_ci, cim in enumerate(char_vision_imgs, start=1):
            images.append(cim)
            img_manifest_lines.append(
                f"- Image {len(images)}: TARGET CHARACTER REFERENCE #{idx_ci} (study exact hair color/streaks, exact hairstyle, bang eye-coverage, eye color, hair ornaments/horns/ears, and true age/height/body proportions!)."
            )
    if eff_ref_img is not None:
        images.append(eff_ref_img)
        img_manifest_lines.append(
            f"- Image {len(images)}: VISUAL STYLE REFERENCE ONLY (strip its original character completely; extract ONLY camera feel, lighting mood, and depth of field)."
        )
    img_manifest = (
        "ATTACHED IMAGES:\n" + "\n".join(img_manifest_lines)
        if img_manifest_lines
        else "No reference images attached — rely strictly on the locked character invariants and mounted LoRA roles below."
    )

    corridor_ctx = f"\nOptional Visual Style Base: 「{card_title}」" + (f" (cue: {card_scene_hint})" if card_scene_hint else "") if card_title else ""
    draft_block = f"\nExisting prompt draft (if helpful):\n{user_draft.strip()[:600]}" if (user_draft or "").strip() else ""
    extra_block = f"\nExtra user idea (MUST weave in): {extra_instruction.strip()[:400]}" if (extra_instruction or "").strip() else ""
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
        confirmed_canvas_prompt and _GRAPHIC_POSTER_MEDIUM_RE.search(confirmed_canvas_prompt)
    ) or bool(_GRAPHIC_POSTER_MEDIUM_RE.search(custom_dir_clean))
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
        props_mandate = del_spec.get("props_mandate") or (
            "- VISUAL ACCENTS: Strictly obey the chosen Delusion Cut above."
        )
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
        f"\n- BRIGHT/DAYTIME COLOR-CAST PROTECTION: Keep hair colors crisp and true to the character (e.g. keep silver/white hair genuinely bright silver-white, NOT dyed dark teal/blue by heavy dark shadows!). Scrubbed dark triggers: {', '.join(scrubbed_dark_triggers)}."
        if scrubbed_dark_triggers
        else ""
    )

    anti_gloom_rule = (
        "\n- FULL-SPECTRUM VISUAL CRAFT DISCIPLINE (ALL GENRES WELCOME · ZERO MUDDY MONOTONY):\n"
        "  * Respect each scene's assigned lighting polarity with peak color craft: bright/warm/pastel scenes MUST stay clean, airy, luminous, and transparent with colored ambient bounce in shadows; "
        "twilight/cool-rain/neon/dramatic scenes MUST stay jewel-toned, razor-crisp, and atmospherically alive with clean rim-light separation (NEVER lifeless muddy grey grime!).\n"
        "  * NEVER collapse different runs into one repetitive cramped concrete stairwell/AC-unit cliché — explore the full richness of the assigned realm, composition, and tone!"
    )

    series_block = ""
    series_beat_label = ""
    if is_series_next:
        b_idx = max(1, int(series_beat_index or 1)) % len(SERIES_BEAT_DIRECTIVES)
        series_beat_label, beat_rule = SERIES_BEAT_DIRECTIVES[b_idx]
        series_block = (
            f"\nSERIES CONTINUITY SHOOT MODE (🎞️ 续拍同系列下一张 · {series_beat_label}):\n"
            f"PREVIOUS FRAME PROMPT:\n\"\"\"\n{series_prev_clean[:1800]}\n\"\"\"\n"
            f"- {beat_rule}\n"
            "- STRICT CONTINUITY LOCK: Keep the EXACT SAME outfit/accessories, color palette, lighting polarity, and visual medium/design grammar from the previous frame, "
            "while staging a distinctly NEW camera distance/angle, fresh body movement, and progressed moment in time!"
        )

    if eff_variants == 3:
        st_a = f"\n  4D SPRINGBOARD A:\n    {sampled_combos[0]['directive']}" if len(sampled_combos) >= 1 else ""
        st_b = f"\n  4D SPRINGBOARD B:\n    {sampled_combos[1]['directive']}" if len(sampled_combos) >= 2 else ""
        st_c = f"\n  4D SPRINGBOARD C:\n    {sampled_combos[2]['directive']}" if len(sampled_combos) >= 3 else ""
        output_schema_block = f"""MULTI-STORYBOARD PARALLEL DIVERGENCE (🎬 一次输出 3 组真正跨世界 × 跨光影 × 跨构图 × 跨风格的强差异分镜！):
Generate 3 RADICALLY DISTINCT storyboard variants in ONE response — NEVER put A, B, and C in the same place, weather, camera angle, or lighting mood!
- Variant A (`slot_id`: "A", `slot_tag`: "叙事近景"): Intimate narrative framing with vivid 5-part micro-expression and tactile accents.{st_a}
- Variant B (`slot_id`: "B", `slot_tag`: "动态构图"): Bold kinetic composition with strong perspective sweep and spatial rhythm.{st_b}
- Variant C (`slot_id`: "C", `slot_tag`: "氛围切片"): Distinct atmospheric/stylistic contrast slice with memorable color harmony and mood.{st_c}

Return STRICT JSON ONLY (no markdown outside JSON):
{{
  "extracted_char_profile": {{
    "franchise": "所属作品中文名（如 绝区零，不确定留空）",
    "age_body_lock": "Concrete English age, stature & body proportion phrase",
    "visual_invariants": "Concrete English hair color/streaks, exact hairstyle geometry, bangs, eye color, hairpins/horns/ears/tail",
    "lore_personality": "简短中文性格与设定要点（<=60字）",
    "ooc_taboos": "简短中文违和雷区（<=45字）",
    "summary_zh": "一句话中文外貌+身高+性格档案速览（<=60字）"
  }},
  "lora_slider_tips": ["如有值得微调的权重给 1 条大白话建议，否则空数组"],
  "variants": [
    {{
      "slot_id": "A",
      "slot_tag": "叙事近景",
      "story_summary_zh": "用一句接地气的大白话描述分镜 A 的世界、光影、构图与瞬间（<=55字）",
      "delusion_breakthrough_zh": "若为妄想风格，一句话说明枪毙了什么平庸想法、把目标夸张拉高了什么、删掉了哪些冗余铺垫（<=65字），否则留空",
      "director_notes_zh": "导演构思笔记：一句话说明光位、镜头与微表情为何契合角色（<=65字）",
      "transcreated_motifs_zh": ["若做了同类型转译列 1-3 条对照，否则空数组"],
      "micro_expression_zh": "微表情与手部小动作速览（<=45字）",
      "foreground_props_zh": ["前景/视觉元素1", "元素2", "元素3"],
      "blocks": {{
        "global_guard": "Character trigger + 1girl, solo + exact age/height + concrete physical invariants + camera framing",
        "subject_expression": "Age-appropriate outfit + pose + vivid 5-part micro-expression & hand gesture",
        "environment_props": "Medium-adaptive accents/props + background + lighting/atmosphere + tail style triggers"
      }},
      "negative_prompt_patch": []
    }}
  ]
}}"""
    else:
        output_schema_block = """Return STRICT JSON ONLY (no markdown outside JSON):
{
  "story_summary_zh": "用一句接地气的大白话描述这次画面构图、风格意象与瞬间（<=60字）",
  "delusion_breakthrough_zh": "若为妄想风格，一句话说明枪毙了什么平庸想法、把目标夸张拉高了什么、删掉了哪些冗余铺垫（<=70字），否则留空",
  "director_notes_zh": "导演构思笔记：简短说明为什么选这个镜头视角、光位、道具与微表情来契合角色（<=75字）",
  "transcreated_motifs_zh": ["若做了同类型视觉转译，列出 1-3 条『原元素 -> 新角色专属元素』对照，否则空数组"],
  "micro_expression_zh": "微表情与手部小动作速览（眉/眼/颊/唇/手，<=48字）",
  "foreground_props_zh": ["视觉点缀/前景元素1", "视觉点缀/前景元素2", "视觉点缀/前景元素3"],
  "lora_slider_tips": ["如有值得微调的权重给 1 条大白话建议，否则空数组"],
  "extracted_char_profile": {
    "franchise": "所属作品中文名（如 绝区零，不确定留空）",
    "age_body_lock": "Concrete English age, stature & body proportion phrase (e.g. 'petite young teen girl around 140cm, small youthful slender frame')",
    "visual_invariants": "Concrete English hair color/streaks, exact hairstyle geometry, bangs, eye color, hairpins/horns/ears/tail seen on the character",
    "lore_personality": "简短中文性格与设定要点（<=60字）",
    "ooc_taboos": "简短中文违和雷区（如幼态角色禁穿成人吊带裙/看报纸，<=45字）",
    "summary_zh": "一句话中文外貌+身高+性格档案速览（<=60字）"
  },
  "blocks": {
    "global_guard": "Character trigger + 1girl, solo + exact age/height/body proportions + concrete hair/bangs/eyes/accessories invariants + camera framing",
    "subject_expression": "Age-appropriate outfit + pose + vivid 5-part micro-expression & hand gesture",
    "environment_props": "Softly blurred foreground storytelling props + background setting + clean lighting/atmosphere + style triggers at the tail"
  },
  "negative_prompt_patch": []
}"""

    if dir_key == "delusion":
        if del_key == "minimal_high_impact":
            crea_line = ""  # Do not let creativity verbosity contradict ultra-concise minimalism!
        else:
            crea_line = f"\n- {crea_spec['en_rule']}"
    else:
        crea_line = f"\n- {crea_spec['en_rule']}"

    vlm_prompt = f"""You are an elite Visual Director & Prompt Architect for {base_disp}.
{reroll_top_block}{img_manifest}{corridor_ctx}{canvas_ref_block}{series_block}

Target Character, Physical Locks & Wardrobe Policy:
{char_block}

Active Mounted LoRAs (Style Base + Character + Tools):
{chr(10).join(lora_lines) if lora_lines else "(None mounted)"}

Pre-Flight LoRA Conflict Audit:
{audit_summary}

STRICT TOKEN ORDERING POLICY (CRITICAL — NEVER PUT STYLE TRIGGERS BEFORE CHARACTER!):
1) `global_guard` MUST start with: `{char_triggers_str or '1girl, solo'}` -> `1girl, solo` (or exact subject count) -> EXACT age/height/body proportions -> CONCRETE physical appearance (exact hair color & highlights, exact hairstyle geometry, bang eye coverage, eye color, signature hairpins/horns/ears) -> framing & camera angle.
2) `subject_expression` MUST describe: outfit (breaking/keeping as chosen, strictly age-appropriate if lore alignment is enabled) + pose + vivid 5-part micro-expression & hand gesture.
3) `environment_props` MUST describe: medium-adaptive visual accents / foreground props + background motifs/setting + clean lighting, shadows & atmosphere{f", ending cleanly with these mood-safe style triggers ONLY at the tail: `{style_triggers_str}`" if style_triggers_str else " (do NOT append '(none)' or any placeholder text at the end)"}.

HARD ANTI-HALLUCINATION & ANTI-CLICHE RULES (ZERO TOLERANCE):
- NEVER write abstract useless filler phrases like "keeping her recognizable facial structure", "signature hair silhouette", "iconic appearance", or "distinctive features"! ALWAYS describe concrete colors and geometric shapes instead.
- NEVER invent jewelry, embroidery, or doodles by literally translating an English filename/trigger word (for example, do NOT invent dragon pendants or sun embroidery just because a filename contains "dracaene" or "sunbringer"!).
- When breaking the original outfit, NEVER alter hair color, hairstyle structure (low twin tails MUST stay low twin tails!), bangs, eye color, hair ornaments/horns/ears, or age/height proportions.{dark_scrub_note}

{direction_block}{crea_line}{avoid_block}

Mood & Lighting Directive ({mood_spec['label']}):
- {mood_rule_effective}{anti_gloom_rule}

MICRO-EXPRESSION 5-PART MANDATE:
- NEVER write lazy bare words like "happy", "sad", "cute", or "smiling".
- Specify ALL 5 micro-details naturally in `subject_expression`:
  (1) eyebrow angle/curve, (2) eye gaze focus & pupil sparkle, (3) cheek blush/tension, (4) subtle lip micro-motion, (5) in-progress/interrupted hand gesture.{expr_boost_rule}
{props_mandate}

{anti_drift_rule}

Output Format Rule for the 3 prompt blocks:
- {fmt_rule}{lora_purify_rule}{ar_rule}
- NEVER put bracket headers like `[Global & Guard]:` inside the block strings — pure prompt text only!{draft_block}{extra_block}{reroll_tail_reminder}

{output_schema_block}"""

    cfg = rd_config.load_raw_config()
    tm_cfg = str(cfg.get("thinking_mode", "high")).strip().lower()
    tm = tm_cfg if tm_cfg in ("high", "low", "disabled") else "high"
    if dir_key == "delusion" and tm == "low":
        tm = "high"
    purified_applied = bool(lora_first_purify and has_active_style_lora and fmt != "nai_artist")
    try:
        raw = rd_vlm.call_vlm_with_images(
            vlm_prompt,
            images,
            provider_override=provider_override,
            max_tokens=6144 if eff_variants == 3 else 4096,
            timeout=120 if (eff_variants == 3 or tm == "high") else 95,
            thinking_mode=tm,
            temperature=0.88 if eff_is_reroll else (0.72 if dir_key == "delusion" else 0.55),
        )
        parsed = rd_vlm.extract_json_from_text(raw)
        if not parsed and tm == "high":
            # Safety net: if deep thinking truncated JSON mid-stream, cleanly retry once with thinking=low!
            raw = rd_vlm.call_vlm_with_images(
                vlm_prompt,
                images,
                provider_override=provider_override,
                max_tokens=6144 if eff_variants == 3 else 4096,
                timeout=95,
                thinking_mode="low",
                temperature=0.88 if eff_is_reroll else (0.72 if dir_key == "delusion" else 0.55),
            )
            parsed = rd_vlm.extract_json_from_text(raw)

        # Parse either 3-variant storyboard list OR single response into normalized variant list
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
                "slot_tag": series_beat_label or dir_spec["label"],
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

        primary = normalized_variants[0]
        final_prompt = primary["final_prompt"]
        b_global = primary["blocks"]["global_guard"]
        b_subj = primary["blocks"]["subject_expression"]
        b_env = primary["blocks"]["environment_props"]
        stripped_hits = primary["stripped_medium_hits"]

        # Auto-cache vision-extracted character profile so future runs are instant & user-editable!
        saved_profile = cached_prof
        ext_prof = parsed.get("extracted_char_profile")
        if isinstance(ext_prof, dict) and (char_lora_rel or char_name) and (ext_prof.get("visual_invariants") or ext_prof.get("age_body_lock")):
            save_res = rd_characters.save_cached_char_profile(
                ext_prof,
                rel_path=char_lora_rel,
                name=char_name,
                source="vision_auto" if char_vision_imgs else "llm_auto",
            )
            if save_res.get("ok"):
                saved_profile = save_res.get("profile")

        slider_tips = parsed.get("lora_slider_tips") if isinstance(parsed.get("lora_slider_tips"), list) else []

        return {
            "ok": True,
            "gen_mode": mode_norm,
            "break_outfit": eff_break_outfit,
            "use_character_lore": bool(use_character_lore),
            "used_canvas_prompt_ref": bool(confirmed_canvas_prompt),
            "used_mood_ref_image": eff_ref_img is not None and not bool(card_title),
            "creativity_level": crea_key,
            "creativity_label": crea_spec["label"],
            "is_series_next": is_series_next,
            "series_beat_label": series_beat_label,
            "reroll_axis_used": reroll_axis_id,
            "sampled_worlds_used": [c["axis_id"] for c in sampled_combos if c.get("axis_id")],
            "thinking_mode_used": tm,
            "direction": dir_key,
            "direction_label": f"{dir_spec['label']} · {del_spec['label']}" if dir_key == "delusion" else dir_spec["label"],
            "delusion_flavor": del_key if dir_key == "delusion" else "",
            "delusion_flavor_label": del_spec["label"] if dir_key == "delusion" else "",
            "mood_override": mood_norm,
            "mood_label": mood_spec["label"],
            "style_mode": fmt,
            "is_zero_neg_model": is_zero_neg,
            "source_gallery_title": card_title,
            "char_vision_source": char_vision_source,
            "scrubbed_dark_triggers": scrubbed_dark_triggers,
            "character_profile": saved_profile,
            "final_prompt": final_prompt,
            "blocks": {"global_guard": b_global, "subject_expression": b_subj, "environment_props": b_env},
            "variants": normalized_variants,
            "story_summary_zh": primary["story_summary_zh"],
            "delusion_breakthrough_zh": primary.get("delusion_breakthrough_zh", ""),
            "director_notes_zh": primary["director_notes_zh"],
            "lore_calibration": primary["story_summary_zh"],
            "transcreated_motifs_zh": primary["transcreated_motifs_zh"],
            "micro_expression_zh": primary["micro_expression_zh"],
            "foreground_props_zh": primary["foreground_props_zh"],
            "lora_slider_tips": [str(t).strip() for t in slider_tips if str(t).strip()][:4],
            "conflict_audit": conflict_audit,
            "negative_prompt_patch": primary["negative_prompt_patch"],
            "negative_prompt_patch_str": primary["negative_prompt_patch_str"],
            "purified_medium": purified_applied,
            "stripped_medium_hits": stripped_hits,
            "elapsed_sec": round(time.perf_counter() - t0, 2),
        }
    except Exception as e:
        return {
            "ok": False,
            "final_prompt": "",
            "conflict_audit": conflict_audit,
            "error": rd_vlm.sanitize_error_msg(str(e)),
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
    if part_key not in REROLL_PART_GUIDES:
        part_key = "outfit"
    part_spec = REROLL_PART_GUIDES[part_key]
    cur_p = str(current_prompt or "").strip()
    if not cur_p:
        return {"ok": False, "error": "当前提示词为空，请先生成一段提示词再进行局部重骰。"}

    base_spec = rd_config.resolve_base_model_spec(base_model, custom_base_model)
    base_id = str(base_spec.get("id") or "krea2")
    base_disp = str(base_spec.get("display_name") or "Krea 2")
    fmt = style_mode if style_mode in _FORMAT_GUIDES else str(base_spec.get("default_prompt_mode") or "natural_en")
    is_zero_neg = base_id in ("krea2", "flux", "moss", "zimage")
    crea_spec = DIRECTOR_CREATIVITY_LEVELS.get(str(creativity_level or "cinematic").lower(), DIRECTOR_CREATIVITY_LEVELS["cinematic"])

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
        x for x in (
            str(cinfo.get("name_zh") or cinfo.get("name_en") or "").strip(),
            str(cinfo.get("age_body_lock") or "").strip(),
            str(cinfo.get("visual_invariants") or cinfo.get("identity_anchor") or "").strip(),
        ) if x
    )
    avoid_txt = "; ".join(str(x).strip()[:90] for x in list(avoid_scenarios or [])[-5:] if str(x).strip())

    has_style_lora = any(
        isinstance(x, dict) and x.get("checked") is not False and _classify_lora_role(x) in ("style", "dark_contrast")
        for x in (active_loras or [])
    )
    all_trigs: List[str] = []
    for raw in (active_loras or []):
        if not isinstance(raw, dict):
            continue
        ts = raw.get("triggers") if isinstance(raw.get("triggers"), list) else []
        for t in ts[:3]:
            st = str(t or "").strip()
            if st and len(st) <= 44:
                all_trigs.append(st)

    vlm_prompt = f"""You are a precision Visual Director for {base_disp} [Variation Seed #{random.randint(100000, 999999)}].
{part_spec['rule']}
- {crea_spec['en_rule']}
- MUST produce a visibly fresh, unmistakably different variation of the target module — NEVER copy the current wording!
- NEVER alter the character's trigger words, hair color/style, bang eye-coverage, eye color, hair ornaments/horns/ears, or age/height proportions!
{f"- Character Locks: {char_note}" if char_note else ""}
{f"- Anti-OOC Lore Alignment is ON: keep new choices age-appropriate and in-character." if use_character_lore else ""}
{f"- Avoid repeating: {avoid_txt}" if avoid_txt else ""}
- Format rule: {_FORMAT_GUIDES[fmt]}
- NEVER include bracket labels like `[Global & Guard]:` or parenthesized `(ZERO/NO)` clauses for zero-negative models.

CURRENT FULL PROMPT:
\"\"\"\n{cur_p[:2400]}\n\"\"\"

CURRENT 3 BLOCKS:
{blk_json}

Return STRICT JSON ONLY:
{{
  "story_summary_zh": "一句话说明局部重骰后的新画面变化（<=55字）",
  "director_notes_zh": "一句话解释本次「{part_spec['label']}」的调整思路（<=65字）",
  "micro_expression_zh": "当前神态与小动作速览（<=45字）",
  "foreground_props_zh": ["元素1", "元素2", "元素3"],
  "blocks": {{
    "global_guard": "...",
    "subject_expression": "...",
    "environment_props": "..."
  }}
}}"""

    try:
        raw = rd_vlm.call_vlm_with_images(
            vlm_prompt,
            [],
            provider_override=provider_override,
            max_tokens=3072,
            timeout=70,
            thinking_mode="low",
            temperature=0.84,
        )
        parsed = rd_vlm.extract_json_from_text(raw)
        blocks_raw = parsed.get("blocks") if isinstance(parsed.get("blocks"), dict) else {}
        purify_on = bool(has_style_lora and fmt != "nai_artist")
        fp, f_blocks, hits = _finalize_prompt_blocks(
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
        return {"ok": False, "error": rd_vlm.sanitize_error_msg(str(e)), "elapsed_sec": round(time.perf_counter() - t0, 2)}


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

    base_spec = rd_config.resolve_base_model_spec(base_model, custom_base_model)
    base_id = str(base_spec.get("id") or "krea2")
    base_disp = str(base_spec.get("display_name") or "Krea 2")
    fmt = style_mode if style_mode in _FORMAT_GUIDES else str(base_spec.get("default_prompt_mode") or "natural_en")
    is_zero_neg = base_id in ("krea2", "flux", "moss", "zimage")

    blk = current_blocks if isinstance(current_blocks, dict) else {}
    has_style_lora = any(
        isinstance(x, dict) and x.get("checked") is not False and _classify_lora_role(x) in ("style", "dark_contrast")
        for x in (active_loras or [])
    )
    all_trigs: List[str] = []
    for raw in (active_loras or []):
        if isinstance(raw, dict):
            for t in (raw.get("triggers") or [])[:3]:
                st = str(t or "").strip()
                if st and len(st) <= 44:
                    all_trigs.append(st)

    img_note = (
        "An image of the LATEST GENERATED RESULT is attached. Inspect what went slightly off or weak in that output image, "
        "and surgically adjust the prompt to fulfill the user's tweak while keeping everything that already worked!"
        if output_image is not None
        else "No output image attached — apply the user's surgical edit cleanly to the existing prompt."
    )
    vlm_prompt = f"""You are a precision Post-Generation Prompt Surgeon for {base_disp}.
{img_note}

USER'S TWEAK REQUEST (APPLY ACCURATELY):
{inst[:500]}

RULES:
- Preserve ALL character triggers at position 0, locked hair/eyes/age/height invariants, and style triggers at the tail.
- Make ONLY the targeted adjustments needed for the user's request — do NOT randomly rewrite unrelated parts.
- Format rule: {_FORMAT_GUIDES[fmt]}
- NEVER write bracket headers or `(ZERO/NO)` negative tags for zero-negative models.

CURRENT PROMPT:
\"\"\"\n{cur_p[:2400]}\n\"\"\"

CURRENT BLOCKS (if available):
{json.dumps({"global_guard": blk.get("global_guard", ""), "subject_expression": blk.get("subject_expression", ""), "environment_props": blk.get("environment_props", "")}, ensure_ascii=False)}

Return STRICT JSON ONLY:
{{
  "diff_summary_zh": "一句话说明刚才改了哪些具体细节（<=65字）",
  "blocks": {{
    "global_guard": "...",
    "subject_expression": "...",
    "environment_props": "..."
  }}
}}"""

    try:
        raw = rd_vlm.call_vlm_with_images(
            vlm_prompt,
            [output_image] if output_image is not None else [],
            provider_override=provider_override,
            max_tokens=3072,
            timeout=75,
            thinking_mode="low",
        )
        parsed = rd_vlm.extract_json_from_text(raw)
        blocks_raw = parsed.get("blocks") if isinstance(parsed.get("blocks"), dict) else {}
        fp, f_blocks, hits = _finalize_prompt_blocks(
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
        return {"ok": False, "error": rd_vlm.sanitize_error_msg(str(e)), "elapsed_sec": round(time.perf_counter() - t0, 2)}
