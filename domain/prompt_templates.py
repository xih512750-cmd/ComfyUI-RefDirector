"""
Director Prompt Templates, Delusion Styles, Same-Vibe Transcreation & Guard Rules
for ComfyUI-RefDirector (domain layer — pure templates, ZERO internal imports).
"""

from __future__ import annotations

import json
import random
from typing import Any, Dict, List, Optional, Sequence, Tuple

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

ANTI_GLOOM_RULE = (
    "\n- FULL-SPECTRUM VISUAL CRAFT DISCIPLINE (ALL GENRES WELCOME · ZERO MUDDY MONOTONY):\n"
    "  * Respect each scene's assigned lighting polarity with peak color craft: bright/warm/pastel scenes MUST stay clean, airy, luminous, and transparent with colored ambient bounce in shadows; "
    "twilight/cool-rain/neon/dramatic scenes MUST stay jewel-toned, razor-crisp, and atmospherically alive with clean rim-light separation (NEVER lifeless muddy grey grime!).\n"
    "  * NEVER collapse different runs into one repetitive cramped concrete stairwell/AC-unit cliché — explore the full richness of the assigned realm, composition, and tone!"
)


def build_director_output_schema(eff_variants: int, sampled_combos: Sequence[Dict[str, str]]) -> str:
    if eff_variants == 3:
        st_a = f"\n  4D SPRINGBOARD A:\n    {sampled_combos[0]['directive']}" if len(sampled_combos) >= 1 else ""
        st_b = f"\n  4D SPRINGBOARD B:\n    {sampled_combos[1]['directive']}" if len(sampled_combos) >= 2 else ""
        st_c = f"\n  4D SPRINGBOARD C:\n    {sampled_combos[2]['directive']}" if len(sampled_combos) >= 3 else ""
        return f"""MULTI-STORYBOARD PARALLEL DIVERGENCE (🎬 一次输出 3 组真正跨世界 × 跨光影 × 跨构图 × 跨风格的强差异分镜！):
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

    return """Return STRICT JSON ONLY (no markdown outside JSON):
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


def build_director_vlm_prompt(
    *,
    base_disp: str,
    reroll_top_block: str,
    img_manifest: str,
    corridor_ctx: str,
    canvas_ref_block: str,
    series_block: str,
    char_block: str,
    lora_lines: Sequence[str],
    audit_summary: str,
    char_triggers_str: str,
    style_triggers_str: str,
    dark_scrub_note: str,
    direction_block: str,
    crea_line: str,
    mood_label: str,
    mood_rule_effective: str,
    expr_boost_rule: str,
    props_mandate: str,
    anti_drift_rule: str,
    fmt_rule: str,
    lora_purify_rule: str,
    ar_rule: str,
    draft_block: str,
    extra_block: str,
    reroll_tail_reminder: str,
    output_schema_block: str,
) -> str:
    lora_sec = "\n".join(lora_lines) if lora_lines else "(None mounted)"
    tail_trigs_clause = (
        f", ending cleanly with these mood-safe style triggers ONLY at the tail: `{style_triggers_str}`"
        if style_triggers_str
        else " (do NOT append '(none)' or any placeholder text at the end)"
    )
    return f"""You are an elite Visual Director & Prompt Architect for {base_disp}.
{reroll_top_block}{img_manifest}{corridor_ctx}{canvas_ref_block}{series_block}

Target Character, Physical Locks & Wardrobe Policy:
{char_block}

Active Mounted LoRAs (Style Base + Character + Tools):
{lora_sec}

Pre-Flight LoRA Conflict Audit:
{audit_summary}

STRICT TOKEN ORDERING POLICY (CRITICAL — NEVER PUT STYLE TRIGGERS BEFORE CHARACTER!):
1) `global_guard` MUST start with: `{char_triggers_str or '1girl, solo'}` -> `1girl, solo` (or exact subject count) -> EXACT age/height/body proportions -> CONCRETE physical appearance (exact hair color & highlights, exact hairstyle geometry, bang eye coverage, eye color, signature hairpins/horns/ears) -> framing & camera angle.
2) `subject_expression` MUST describe: outfit (breaking/keeping as chosen, strictly age-appropriate if lore alignment is enabled) + pose + vivid 5-part micro-expression & hand gesture.
3) `environment_props` MUST describe: medium-adaptive visual accents / foreground props + background motifs/setting + clean lighting, shadows & atmosphere{tail_trigs_clause}.

HARD ANTI-HALLUCINATION & ANTI-CLICHE RULES (ZERO TOLERANCE):
- NEVER write abstract useless filler phrases like "keeping her recognizable facial structure", "signature hair silhouette", "iconic appearance", or "distinctive features"! ALWAYS describe concrete colors and geometric shapes instead.
- NEVER invent jewelry, embroidery, or doodles by literally translating an English filename/trigger word (for example, do NOT invent dragon pendants or sun embroidery just because a filename contains "dracaene" or "sunbringer"!).
- When breaking the original outfit, NEVER alter hair color, hairstyle structure (low twin tails MUST stay low twin tails!), bangs, eye color, hair ornaments/horns/ears, or age/height proportions.{dark_scrub_note}

{direction_block}{crea_line}

Mood & Lighting Directive ({mood_label}):
- {mood_rule_effective}{ANTI_GLOOM_RULE}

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


def build_reroll_part_vlm_prompt(
    *,
    base_disp: str,
    part_spec: Dict[str, str],
    crea_spec: Dict[str, str],
    char_note: str,
    use_character_lore: bool,
    avoid_txt: str,
    fmt: str,
    cur_p: str,
    blk_json: str,
) -> str:
    return f"""You are a precision Visual Director for {base_disp} [Variation Seed #{random.randint(100000, 999999)}].
{part_spec['rule']}
- {crea_spec['en_rule']}
- MUST produce a visibly fresh, unmistakably different variation of the target module — NEVER copy the current wording!
- NEVER alter the character's trigger words, hair color/style, bang eye-coverage, eye color, hair ornaments/horns/ears, or age/height proportions!
{f"- Character Locks: {char_note}" if char_note else ""}
{"- Anti-OOC Lore Alignment is ON: keep new choices age-appropriate and in-character." if use_character_lore else ""}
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


def build_refine_vlm_prompt(
    *,
    base_disp: str,
    has_output_image: bool,
    inst: str,
    fmt: str,
    cur_p: str,
    blk: Dict[str, Any],
) -> str:
    img_note = (
        "An image of the LATEST GENERATED RESULT is attached. Inspect what went slightly off or weak in that output image, "
        "and surgically adjust the prompt to fulfill the user's tweak while keeping everything that already worked!"
        if has_output_image
        else "No output image attached — apply the user's surgical edit cleanly to the existing prompt."
    )
    blk_str = json.dumps(
        {
            "global_guard": blk.get("global_guard", ""),
            "subject_expression": blk.get("subject_expression", ""),
            "environment_props": blk.get("environment_props", ""),
        },
        ensure_ascii=False,
    )
    return f"""You are a precision Post-Generation Prompt Surgeon for {base_disp}.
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
{blk_str}

Return STRICT JSON ONLY:
{{
  "diff_summary_zh": "一句话说明刚才改了哪些具体细节（<=65字）",
  "blocks": {{
    "global_guard": "...",
    "subject_expression": "...",
    "environment_props": "..."
  }}
}}"""
