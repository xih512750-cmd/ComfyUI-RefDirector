"""Backward-compatibility re-export shim for ComfyUI-RefDirector v1.4/v1.5 self-updater & external imports.
Internal layered modules import directly from `.infra.config`; never import this shim internally.
"""
from .infra.config import *  # noqa: F401,F403
