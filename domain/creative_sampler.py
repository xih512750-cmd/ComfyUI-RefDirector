"""
4-Dimensional Orthogonal Full-Spectrum Creative Divergence Matrix (v1.5.3)
for ComfyUI-RefDirector (domain layer — ZERO internal imports).

10 Realms × 8 Lighting Polarities × 10 Compositions × 8 Tones = 6,400+ springboards.
"""

from __future__ import annotations

import random
from typing import Dict, List, Sequence, Tuple

# Axis 1: 10 Broad Creative Worlds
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

# Axis 2: 8 Full-Spectrum Lighting & Color Polarities ("bright" vs "dramatic")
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

# Axis 3: 10 Diverse Camera & Composition Geometries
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

# Axis 4: 8 Visual & Narrative Tones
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
        mix = [bright_lights[0], bright_lights[1 % len(bright_lights)], dramatic_lights[0]]
        random.shuffle(mix)
        picked_lights = mix[:count]
    else:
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


def _pick_reroll_pivot_axis(
    used_axes: Sequence[str] = (),
    *,
    dir_key: str = "",
    del_key: str = "",
    mood_norm: str = "auto",
    wants_dark: bool = False,
) -> Tuple[str, str]:
    c = _sample_4d_creative_combos(1, used_axes, dir_key=dir_key, del_key=del_key, mood_norm=mood_norm, wants_dark=wants_dark)[0]
    return c["axis_id"], c["directive"]
