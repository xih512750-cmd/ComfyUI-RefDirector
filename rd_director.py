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
    canvas_prompt_ref: str = "",
    use_canvas_prompt_ref: bool = False,
    use_character_lore: bool = True,
    enhance_micro_expression: bool = False,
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

    dir_key = str(direction or "daily_candid").strip().lower()
    if dir_key not in DIRECTOR_DIRECTION_GUIDES:
        dir_key = "daily_candid"
    dir_spec = DIRECTOR_DIRECTION_GUIDES[dir_key]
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
    if dir_key == "same_vibe_diverge" and mood_norm == "auto":
        # Follow confirmed canvas prompt polarity: scrub dark triggers ONLY if reference prompt is bright/white-canvas and not dark/nocturnal!
        is_bright_or_daytime = bool(_WHITE_OR_HIGHKEY_CANVAS_RE.search(confirmed_canvas_prompt)) and not bool(_DARK_SCENE_HINT_RE.search(confirmed_canvas_prompt))
    else:
        is_bright_or_daytime = (
            mood_norm in ("bright_energetic", "gentle_healing", "lazy_cozy")
            or (
                mood_norm == "auto"
                and not _DARK_SCENE_HINT_RE.search(combined_scene_hint)
                and (dir_key in ("daily_candid", "date_warm") or bool(_BRIGHT_LORE_HINT_RE.search(combined_scene_hint)))
            )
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

    avoid_clean = [str(x).strip()[:100] for x in (avoid_scenarios or []) if str(x).strip()][-8:]
    avoid_block = (
        "\n- MUST INVENT A COMPLETELY FRESH SCENARIO/OUTFIT DIFFERENT FROM THESE PREVIOUS IDEAS:\n  * "
        + "\n  * ".join(avoid_clean)
        if avoid_clean
        else ""
    )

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

    vlm_prompt = f"""You are an elite Visual Director & Prompt Architect for {base_disp}.
{img_manifest}{corridor_ctx}{canvas_ref_block}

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

{direction_block}{avoid_block}

Mood & Lighting Directive ({mood_spec['label']}):
- {mood_rule_effective}

MICRO-EXPRESSION 5-PART MANDATE:
- NEVER write lazy bare words like "happy", "sad", "cute", or "smiling".
- Specify ALL 5 micro-details naturally in `subject_expression`:
  (1) eyebrow angle/curve, (2) eye gaze focus & pupil sparkle, (3) cheek blush/tension, (4) subtle lip micro-motion, (5) in-progress/interrupted hand gesture.{expr_boost_rule}
{props_mandate}

{anti_drift_rule}

Output Format Rule for the 3 prompt blocks:
- {fmt_rule}{lora_purify_rule}{ar_rule}
- NEVER put bracket headers like `[Global & Guard]:` inside the block strings — pure prompt text only!{draft_block}{extra_block}

Return STRICT JSON ONLY (no markdown outside JSON):
{{
  "story_summary_zh": "用一句接地气的大白话描述这次画面构图、风格意象与瞬间（<=60字）",
  "transcreated_motifs_zh": ["若做了同类型视觉转译，列出 1-3 条『原元素 -> 新角色专属元素』对照，否则空数组"],
  "micro_expression_zh": "微表情与手部小动作速览（眉/眼/颊/唇/手，<=48字）",
  "foreground_props_zh": ["视觉点缀/前景元素1", "视觉点缀/前景元素2", "视觉点缀/前景元素3"],
  "lora_slider_tips": ["如有值得微调的权重给 1 条大白话建议，否则空数组"],
  "extracted_char_profile": {{
    "franchise": "所属作品中文名（如 绝区零，不确定留空）",
    "age_body_lock": "Concrete English age, stature & body proportion phrase (e.g. 'petite young teen girl around 140cm, small youthful slender frame')",
    "visual_invariants": "Concrete English hair color/streaks, exact hairstyle geometry, bangs, eye color, hairpins/horns/ears/tail seen on the character",
    "lore_personality": "简短中文性格与设定要点（<=60字）",
    "ooc_taboos": "简短中文违和雷区（如幼态角色禁穿成人吊带裙/看报纸，<=45字）",
    "summary_zh": "一句话中文外貌+身高+性格档案速览（<=60字）"
  }},
  "blocks": {{
    "global_guard": "Character trigger + 1girl, solo + exact age/height/body proportions + concrete hair/bangs/eyes/accessories invariants + camera framing",
    "subject_expression": "Age-appropriate outfit + pose + vivid 5-part micro-expression & hand gesture",
    "environment_props": "Softly blurred foreground storytelling props + background setting + clean lighting/atmosphere + style triggers at the tail"
  }},
  "negative_prompt_patch": []
}}"""

    cfg = rd_config.load_raw_config()
    tm = "disabled" if str(cfg.get("thinking_mode", "high")).lower() == "disabled" else "low"
    try:
        raw = rd_vlm.call_vlm_with_images(
            vlm_prompt,
            images,
            provider_override=provider_override,
            max_tokens=4096,
            timeout=95,
            thinking_mode=tm,
        )
        parsed = rd_vlm.extract_json_from_text(raw)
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

        b_global = _strip_director_dirty_syntax(str(blocks_raw.get("global_guard") or ""), is_zero_neg=is_zero_neg)
        b_subj = _strip_director_dirty_syntax(str(blocks_raw.get("subject_expression") or ""), is_zero_neg=is_zero_neg)
        b_env = _strip_director_dirty_syntax(str(blocks_raw.get("environment_props") or ""), is_zero_neg=is_zero_neg)

        pieces = [p for p in (b_global, b_subj, b_env) if p]
        if pieces:
            final_prompt = ", ".join(pieces)
        else:
            fallback_flat = str(parsed.get("final_prompt") or parsed.get("prompt") or "").strip()
            final_prompt = _strip_director_dirty_syntax(fallback_flat or raw, is_zero_neg=is_zero_neg)
        if not final_prompt:
            raise ValueError("视觉导演未能生成有效提示词，请重试。")

        # Patch 2: Enforce CHARACTER trigger FIRST (position 0) and mood-safe STYLE triggers LAST (tail)!
        if char_trigs_list:
            missing_c = [t for t in char_trigs_list if t.lower() not in final_prompt.lower()]
            if missing_c:
                final_prompt = f"{', '.join(missing_c)}, {final_prompt}"
        if style_trigs_list:
            missing_s = [t for t in style_trigs_list if t.lower() not in final_prompt.lower()]
            if missing_s:
                final_prompt = f"{final_prompt}, {', '.join(missing_s)}"

        # Scrub any leaked dark style triggers in bright/daytime scenes
        if is_bright_or_daytime and scrubbed_dark_triggers:
            for dt in scrubbed_dark_triggers:
                final_prompt = re.sub(rf"(?:^|,\s*){re.escape(dt)}(?=\s*,|$)", "", final_prompt, flags=re.IGNORECASE)
            final_prompt = re.sub(r"\s*,\s*(?:,\s*)+", ", ", final_prompt).strip(" ,")

        stripped_hits = 0
        purified_applied = bool(lora_first_purify and has_active_style_lora and fmt != "nai_artist")
        if purified_applied:
            final_prompt, stripped_hits = purify_prompt_for_loras(final_prompt, triggers=all_protected_trigs, style_mode=fmt)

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

        raw_neg = parsed.get("negative_prompt_patch")
        neg_list: List[str] = []
        if not is_zero_neg and isinstance(raw_neg, list):
            neg_list = [str(x).strip() for x in raw_neg if str(x).strip()][:10]

        fg_props = parsed.get("foreground_props_zh") if isinstance(parsed.get("foreground_props_zh"), list) else []
        trans_motifs = parsed.get("transcreated_motifs_zh") if isinstance(parsed.get("transcreated_motifs_zh"), list) else []
        slider_tips = parsed.get("lora_slider_tips") if isinstance(parsed.get("lora_slider_tips"), list) else []
        story_zh = str(parsed.get("story_summary_zh") or parsed.get("lore_calibration") or "").strip()

        return {
            "ok": True,
            "gen_mode": mode_norm,
            "break_outfit": eff_break_outfit,
            "use_character_lore": bool(use_character_lore),
            "used_canvas_prompt_ref": bool(confirmed_canvas_prompt),
            "direction": dir_key,
            "direction_label": dir_spec["label"],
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
            "story_summary_zh": story_zh,
            "lore_calibration": story_zh,
            "transcreated_motifs_zh": [str(m).strip() for m in trans_motifs if str(m).strip()][:4],
            "micro_expression_zh": str(parsed.get("micro_expression_zh") or "").strip(),
            "foreground_props_zh": [str(p).strip() for p in fg_props if str(p).strip()][:4],
            "lora_slider_tips": [str(t).strip() for t in slider_tips if str(t).strip()][:4],
            "conflict_audit": conflict_audit,
            "negative_prompt_patch": neg_list,
            "negative_prompt_patch_str": ", ".join(neg_list),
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
