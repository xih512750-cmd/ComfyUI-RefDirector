"""
ComfyUI-RefDirector (v1.6.0) — High-Floor Visual Director & 94-Style Corridor Workbench.

Companion plugin to ComfyUI-RefStyleLoRA (zero hard dependency; auto-shares API Key if both installed):
  - 94-Card Fullscreen Visual Style Corridor (0-API offline start, weapon-clean char swap, gacha/batch queue)
  - 136 Dual-Tier Built-In Characters + External JSON/CSV Library Bridge
  - 12-Theme Unlimited Outfit Gacha (AI unlimited + offline combinatorial) + 45 Curated Presets
  - Visual Director 4-Step Architect (1:1 Replicate / Break-Anchor Anti-OOC Divergence · 5-Part Micro-Expression ·
    Adaptive Foreground Props · Positive-Only Anti-Drift)
  - Zero-Token Real-Time 5-Rule LoRA Conflict Auditor & 1-Click Safe Slider Fix
"""

from .api.routes import register_routes

__version__ = "1.6.0"
__author__ = "抖音 · 歳歳念知音"
__copyright__ = "仅供学习交流，转载请注明出处"
__provenance_sig__ = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ="
__provenance_id__ = "f704f6c9c34ac2dd5c7005f3"

NODE_CLASS_MAPPINGS = {}
NODE_DISPLAY_NAME_MAPPINGS = {}
WEB_DIRECTORY = "./web"

register_routes()

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]
