"""
Zero-Token 5-Rule LoRA Conflict Auditor, Face-Shield Guard & Prompt Medium Purification
for ComfyUI-RefDirector (domain layer).
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .prompt_templates import DIRECTOR_MOOD_PRESETS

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
