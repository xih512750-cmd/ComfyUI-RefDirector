"""Backward-compatibility re-export shim for ComfyUI-RefDirector v1.4/v1.5 self-updater & external imports.
Internal layered modules import directly from `.api.routes`; never import this shim internally.
"""
from .api.routes import *  # noqa: F401,F403
