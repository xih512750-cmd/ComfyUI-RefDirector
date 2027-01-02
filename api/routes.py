"""
ComfyUI PromptServer HTTP Routes for ComfyUI-RefDirector (api layer).
Completely isolated under `/refdirector/*` (zero route overlap with ComfyUI-RefStyleLoRA's `/refstyle/*`).
"""

from __future__ import annotations

import asyncio
import base64
import io
from typing import Any, Dict, Optional

from aiohttp import web
from PIL import Image

from ..domain import character_catalog, lora_audit
from ..infra import config, lora_meta, updater, vlm_client
from ..services import character_service, director_service, gallery_service, outfit_service

_BUILD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ="
_BUILD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3"

_ROUTES_REGISTERED = False


def _json_err(message: str, status: int = 400) -> web.Response:
    return web.json_response({"ok": False, "error": vlm_client.sanitize_error_msg(message)}, status=status)


def _check_loopback(request: web.Request) -> Optional[web.Response]:
    if not config.is_loopback_remote(request.remote):
        return _json_err("安全策略拦截：非本机回环地址禁止写入配置、收藏或下载模型。", status=403)
    return None


def _decode_b64_pil(raw_b64: str) -> Image.Image:
    s = str(raw_b64 or "").strip()
    if "base64," in s:
        s = s.split("base64,", 1)[1]
    return Image.open(io.BytesIO(base64.b64decode(s))).convert("RGB")


async def handle_status(request: web.Request) -> web.Response:
    try:
        cfg_safe = config.get_sanitized_config()
        active_pid = cfg_safe.get("active_provider", "deepseek")
        active_p = (cfg_safe.get("providers") or {}).get(active_pid) or {}
        base_low = str(active_p.get("api_base") or "").strip().lower()
        is_local_ep = any(h in base_low for h in ("127.0.0.1", "localhost", "0.0.0.0", "[::1]"))
        is_ollama = str(active_p.get("protocol") or "openai").lower() == "ollama"
        provider_ready = bool(active_p.get("has_key", False)) or is_ollama or (is_local_ep and bool(active_p.get("model")))
        return web.json_response(
            {
                "ok": True,
                "plugin": "ComfyUI-RefDirector",
                "version": config.PLUGIN_VERSION,
                "features": [
                    "guided_4step_workbench",
                    "one_click_self_update",
                    "multi_storyboard_3x",
                    "delusion_hyperbolic_mode",
                    "block_targeted_reroll",
                    "mood_ref_image_diverge",
                    "series_continuity_shoot",
                    "post_gen_quick_refine",
                    "char_profile_book",
                    "canvas_prompt_verify_same_vibe",
                    "local_char_lora_picker",
                    "auto_char_visual_grounding",
                    "char_lore_personality_toggle",
                    "face_shield_conflict_audit",
                    "micro_expression_lora_helper",
                    "auto_workflow_aspect",
                    "style_gallery_72",
                    "builtin_characters_136",
                    "external_library_bridge",
                    "unlimited_outfit_gacha",
                    "outfit_presets_45",
                    "corridor_pack_share",
                    "lora_conflict_audit",
                    "director_prompt_architect",
                    "shared_refstyle_key_reuse",
                ],
                "gallery_counts": gallery_service.get_gallery_counts(),
                "outfit_count": outfit_service.list_outfits_for_ui().get("total", 45),
                "builtin_character_counts": {
                    "total": len(character_catalog.BUILTIN_NATIVE_CHARACTERS),
                    "high": sum(
                        1 for c in character_catalog.BUILTIN_NATIVE_CHARACTERS if c.get("fidelity", "high") == "high"
                    ),
                    "medium": sum(
                        1 for c in character_catalog.BUILTIN_NATIVE_CHARACTERS if c.get("fidelity") == "medium"
                    ),
                },
                "provider_status": {
                    "active_provider": active_pid,
                    "label": active_p.get("label", active_pid),
                    "model": active_p.get("model", ""),
                    "protocol": active_p.get("protocol", "openai"),
                    "has_key": bool(active_p.get("has_key", False)),
                    "key_source": active_p.get("key_source", "none"),
                    "shared_from_refstyle": active_p.get("key_source") == "shared_refstyle",
                    "ready": provider_ready,
                    "thinking_mode": cfg_safe.get("thinking_mode", "high"),
                },
                "base_model_presets": config.BASE_MODEL_PRESETS,
                "defaults": {
                    "base_model": cfg_safe.get("default_base_model", "krea2"),
                    "custom_base_model": cfg_safe.get("default_custom_base_model", ""),
                },
            },
            headers={"X-RefDirector-Build": _BUILD_PROVENANCE_ID},
        )
    except Exception as e:
        return _json_err(str(e), status=500)


async def handle_get_config(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    return web.json_response({"ok": True, "config": config.get_sanitized_config()})


async def handle_post_config(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
        if not isinstance(body, dict):
            return _json_err("请求体必须是 JSON 对象")
        updated = config.save_user_config_patch(body)
        return web.json_response({"ok": True, "config": updated})
    except ValueError as ve:
        return _json_err(str(ve), status=400)
    except Exception as e:
        return _json_err(str(e), status=500)


async def handle_test_api(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        body = {}
    provider = str((body or {}).get("provider") or "").strip() or None
    override_cfg = (body or {}).get("override_config") if isinstance((body or {}).get("override_config"), dict) else None
    res = await asyncio.to_thread(vlm_client.test_provider_connection, provider, override_cfg)
    return web.json_response(res)


async def handle_gallery_list(request: web.Request) -> web.Response:
    res = await asyncio.to_thread(gallery_service.list_gallery_for_ui)
    return web.json_response(res)


async def handle_gallery_thumb(request: web.Request) -> web.Response:
    scope = str(request.match_info.get("scope") or "").strip()
    filename = str(request.match_info.get("filename") or "").strip()
    target = gallery_service.resolve_gallery_thumb_path(scope, filename)
    if target is None or not target.is_file():
        return web.Response(status=404, text="gallery thumb not found")
    return web.FileResponse(path=target, headers={"Cache-Control": "public, max-age=86400"})


async def handle_gallery_parse_preview(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    img_b64 = str((body or {}).get("image_b64") or "").strip()
    if not img_b64:
        return _json_err("缺少图片数据")
    strip_char = bool((body or {}).get("strip_character_loras", True))
    res = await asyncio.to_thread(gallery_service.parse_uploaded_image_metadata, img_b64, strip_char)
    return web.json_response(res, status=200 if res.get("ok") else 400)


async def handle_gallery_add(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    img_b64 = str((body or {}).get("image_b64") or "").strip()
    if not img_b64:
        return _json_err("缺少图片数据")
    res = await asyncio.to_thread(
        gallery_service.add_user_gallery_card,
        image_b64=img_b64,
        title=str(body.get("title") or "").strip(),
        category=str(body.get("category") or "").strip(),
        summary=str(body.get("summary") or "").strip(),
        strip_character_loras=bool(body.get("strip_character_loras", True)),
        custom_prompt=body.get("custom_prompt") or "",
        custom_loras=body.get("custom_loras") if isinstance(body.get("custom_loras"), list) else None,
        custom_width=body.get("custom_width"),
        custom_height=body.get("custom_height"),
    )
    return web.json_response(res, status=200 if res.get("ok") else 400)


async def handle_gallery_delete_user(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    card_id = str(request.match_info.get("card_id") or "").strip()
    res = await asyncio.to_thread(gallery_service.delete_user_gallery_card, card_id)
    return web.json_response(res, status=200 if res.get("ok") else 404)


async def handle_gallery_find_missing_lora(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    fn = str((body or {}).get("filename") or "").strip()
    if not fn:
        return _json_err("缺少缺失 LoRA 文件名")
    res = await asyncio.to_thread(
        vlm_client.find_missing_lora_on_civitai,
        fn,
        display_name=str(body.get("display_name") or "").strip(),
        base_model=str(body.get("base_model") or "krea2").strip(),
        custom_base_model=str(body.get("custom_base_model") or "").strip(),
    )
    return web.json_response(res)


async def handle_gallery_export_pack(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    ids_raw = str(request.query.get("ids") or "").strip()
    card_ids = [x.strip() for x in ids_raw.split(",") if x.strip()] if ids_raw else None
    pack_name = str(request.query.get("name") or "RefDirector_Pack").strip()
    try:
        data, fname, count = await asyncio.to_thread(gallery_service.export_user_gallery_pack, card_ids, pack_name)
        return web.Response(
            body=data,
            content_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{fname}"',
                "X-RefDirector-Pack-Count": str(count),
            },
        )
    except ValueError as ve:
        return _json_err(str(ve), status=400)
    except Exception as e:
        return _json_err(str(e), status=500)


async def handle_gallery_import_pack(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        ctype = str(request.content_type or "").lower()
        if "json" in ctype:
            body = await request.json()
            raw_b64 = str((body or {}).get("zip_b64") or (body or {}).get("pack_b64") or "").strip()
            if "base64," in raw_b64:
                raw_b64 = raw_b64.split("base64,", 1)[1]
            zip_bytes = base64.b64decode(raw_b64)
        else:
            zip_bytes = await request.read()
    except Exception as e:
        return _json_err(f"无法读取分享包数据：{e}", status=400)
    res = await asyncio.to_thread(gallery_service.import_user_gallery_pack, zip_bytes)
    return web.json_response(res, status=200 if res.get("ok") else 400)


async def handle_download_lora(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    res = await asyncio.to_thread(
        vlm_client.download_and_install_civitai_lora,
        download_url=str(body.get("download_url") or ""),
        version_id=int(body.get("version_id") or 0),
        model_id=int(body.get("model_id") or 0),
        name=str(body.get("name") or ""),
        filename=str(body.get("filename") or ""),
        civitai_base_model=str(body.get("civitai_base_model") or ""),
        trained_words=body.get("trained_words") or [],
        preview_url=str(body.get("preview_url") or ""),
        civitai_url=str(body.get("civitai_url") or ""),
        category=str(body.get("category") or "style"),
    )
    return web.json_response(res, status=200 if res.get("ok") else 400)


async def handle_download_status(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    vid = request.query.get("version_id", "").strip()
    return web.json_response(vlm_client.get_download_progress(vid))


async def handle_builtin_characters(request: web.Request) -> web.Response:
    data = character_service.list_all_characters_for_ui()
    data["ok"] = True
    return web.json_response(data)


async def handle_local_char_loras(request: web.Request) -> web.Response:
    q = str(request.query.get("q") or "").strip()
    inc_all = str(request.query.get("all") or "").strip().lower() in ("1", "true", "yes")
    res = await asyncio.to_thread(lora_meta.list_local_character_loras, q, inc_all)
    return web.json_response(res)


async def handle_inspect_loras(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    paths = body.get("rel_paths") if isinstance(body, dict) and isinstance(body.get("rel_paths"), list) else []
    res = await asyncio.to_thread(lora_meta.inspect_local_loras_metadata, paths)
    return web.json_response(res)


async def handle_expression_lora_status(request: web.Request) -> web.Response:
    res = await asyncio.to_thread(lora_meta.get_expression_lora_status)
    return web.json_response(res)


async def handle_character_lookup(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    q = str((body or {}).get("query") or "").strip()
    if not q:
        return _json_err("请输入角色名。")
    res = await asyncio.to_thread(
        character_service.lookup_character_for_director,
        q,
        base_model=str(body.get("base_model") or "krea2").strip(),
        custom_base_model=str(body.get("custom_base_model") or "").strip(),
        force_civitai=bool(body.get("force_civitai", False)),
        online_lora_only=bool(body.get("online_lora_only", False)),
    )
    return web.json_response(res)


async def handle_external_library_import(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    res = await asyncio.to_thread(
        character_service.import_external_library_content,
        str(body.get("filename") or "custom_library.json"),
        str(body.get("content") or ""),
        str(body.get("lib_type") or "auto"),
    )
    return web.json_response(res, status=200 if res.get("ok") else 400)


async def handle_outfits_list(request: web.Request) -> web.Response:
    return web.json_response(outfit_service.list_outfits_for_ui())


async def handle_outfits_generate(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        body = {}

    def _run_gen() -> Dict[str, Any]:
        tracker = vlm_client.TokenUsageTracker()
        tok = vlm_client.set_current_token_tracker(tracker)
        try:
            r = outfit_service.generate_unlimited_outfit(
                theme_id=str(body.get("theme_id") or "daily").strip(),
                custom_hint=str(body.get("custom_hint") or "").strip(),
                character_hint=str(body.get("character_hint") or "").strip(),
                base_model=str(body.get("base_model") or "krea2").strip(),
                style_mode=str(body.get("style_mode") or "").strip(),
                avoid_recent=body.get("avoid_recent") if isinstance(body.get("avoid_recent"), list) else (),
                use_api=bool(body.get("use_api", True)),
                provider_override=str(body.get("provider_override") or "").strip() or None,
            )
            r["token_usage"] = tracker.snapshot()
            return r
        finally:
            vlm_client.reset_current_token_tracker(tok)

    res = await asyncio.to_thread(_run_gen)
    return web.json_response(res)


async def handle_get_char_profile(request: web.Request) -> web.Response:
    rel_path = str(request.query.get("rel_path") or "").strip()
    name = str(request.query.get("name") or "").strip()
    res = await asyncio.to_thread(character_service.get_character_grounding_info, rel_path, name)
    return web.json_response(res)


async def handle_save_char_profile(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    rel_path = str((body or {}).get("rel_path") or "").strip()
    name = str((body or {}).get("name") or "").strip()
    profile = body.get("profile") if isinstance(body.get("profile"), dict) else body
    res = await asyncio.to_thread(
        character_service.save_cached_char_profile,
        profile,
        rel_path=rel_path,
        name=name,
        source="user_edited",
    )
    return web.json_response(res, status=200 if res.get("ok") else 400)


async def handle_list_char_profiles(request: web.Request) -> web.Response:
    res = await asyncio.to_thread(character_service.list_cached_char_profiles)
    return web.json_response(res)


async def handle_delete_char_profile(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    key = str(request.match_info.get("profile_key") or "").strip()
    res = await asyncio.to_thread(character_service.delete_cached_char_profile, key)
    return web.json_response(res, status=200 if res.get("ok") else 404)


async def handle_lora_thumb(request: web.Request) -> web.Response:
    rel_path = str(request.query.get("rel_path") or "").strip()
    profile_key = str(request.query.get("profile_key") or "").strip()
    target = await asyncio.to_thread(lora_meta.find_local_lora_thumb_path, rel_path, profile_key)
    if target is None or not target.is_file():
        return web.Response(status=404, text="lora thumb not found")
    return web.FileResponse(path=target, headers={"Cache-Control": "public, max-age=3600"})


async def handle_lora_conflict_audit(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")
    res = lora_audit.audit_lora_conflicts(
        body.get("active_loras") if isinstance(body.get("active_loras"), list) else [],
        gen_mode=str(body.get("gen_mode") or "diverge").strip(),
        break_outfit=body.get("break_outfit") if "break_outfit" in body else None,
        direction=str(body.get("direction") or "daily_candid").strip(),
        mood_override=str(body.get("mood_override") or "auto").strip(),
        strip_outfit=bool(body.get("strip_outfit", False)),
        has_custom_outfit=bool(body.get("has_custom_outfit", False)),
        fine_expression=bool(body.get("fine_expression", True)),
        lore_hint=str(body.get("lore_hint") or "").strip(),
        canvas_prompt_ref=str(body.get("canvas_prompt_ref") or "").strip(),
        max_total_style_weight=float(body.get("max_total_style_weight", 3.50) or 3.50),
    )
    return web.json_response(res)


async def handle_director_prompt(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")

    ref_im: Optional[Image.Image] = None
    img_b64 = str(body.get("image_b64") or "").strip()
    if img_b64:
        try:
            ref_im = _decode_b64_pil(img_b64)
        except Exception:
            ref_im = None

    char_ref_im: Optional[Image.Image] = None
    char_img_b64 = str(body.get("char_ref_image_b64") or "").strip()
    if char_img_b64:
        try:
            char_ref_im = _decode_b64_pil(char_img_b64)
        except Exception:
            char_ref_im = None

    def _run_dir() -> Dict[str, Any]:
        tracker = vlm_client.TokenUsageTracker()
        tok = vlm_client.set_current_token_tracker(tracker)
        try:
            r = director_service.generate_director_prompt(
                reference_image=ref_im,
                char_ref_image=char_ref_im,
                gallery_card=body.get("gallery_card") if isinstance(body.get("gallery_card"), dict) else None,
                gen_mode=str(body.get("gen_mode") or "diverge").strip(),
                break_outfit=body.get("break_outfit") if "break_outfit" in body else None,
                direction=str(body.get("direction") or "daily_candid").strip(),
                custom_direction=str(body.get("custom_direction") or "").strip(),
                theme_tag=str(body.get("theme_tag") or "").strip(),
                delusion_flavor=str(body.get("delusion_flavor") or "extreme_framing").strip(),
                canvas_prompt_ref=str(body.get("canvas_prompt_ref") or "").strip(),
                use_canvas_prompt_ref=bool(body.get("use_canvas_prompt_ref", False)),
                use_character_lore=bool(body.get("use_character_lore", True)),
                enhance_micro_expression=bool(body.get("enhance_micro_expression", False)),
                creativity_level=str(body.get("creativity_level") or "cinematic").strip(),
                variant_count=int(body.get("variant_count") or 1),
                series_prev_prompt=str(body.get("series_prev_prompt") or "").strip(),
                series_beat_index=int(body.get("series_beat_index") or 0),
                is_reroll=bool(body.get("is_reroll", False)),
                reroll_nonce=str(body.get("reroll_nonce") or "").strip(),
                previous_prompt_snippet=str(body.get("previous_prompt_snippet") or "").strip(),
                used_reroll_axes=body.get("used_reroll_axes") if isinstance(body.get("used_reroll_axes"), list) else (),
                avoid_scenarios=body.get("avoid_scenarios") if isinstance(body.get("avoid_scenarios"), list) else (),
                mood_override=str(body.get("mood_override") or "auto").strip(),
                character_info=body.get("character_info") if isinstance(body.get("character_info"), dict) else {},
                active_loras=body.get("active_loras") if isinstance(body.get("active_loras"), list) else [],
                style_mode=str(body.get("style_mode") or "natural_en").strip(),
                base_model=str(body.get("base_model") or "krea2").strip(),
                custom_base_model=str(body.get("custom_base_model") or "").strip(),
                lora_first_purify=bool(body.get("lora_first_purify", True)),
                strip_outfit=bool(body.get("strip_outfit", False)),
                aspect_id=str(body.get("aspect_id") or "").strip(),
                canvas_width=int(body.get("canvas_width") or 0),
                canvas_height=int(body.get("canvas_height") or 0),
                framing_hint=str(body.get("framing_hint") or "").strip(),
                custom_outfit=str(body.get("custom_outfit") or "").strip(),
                user_draft=str(body.get("user_draft") or "").strip(),
                extra_instruction=str(body.get("extra_instruction") or "").strip(),
                provider_override=str(body.get("provider_override") or "").strip() or None,
            )
            r["token_usage"] = tracker.snapshot()
            return r
        finally:
            vlm_client.reset_current_token_tracker(tok)

    try:
        res = await asyncio.to_thread(_run_dir)
        return web.json_response(res)
    except Exception as e:
        return _json_err(str(e), status=500)


async def handle_director_reroll_part(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")

    def _run_part() -> Dict[str, Any]:
        tracker = vlm_client.TokenUsageTracker()
        tok = vlm_client.set_current_token_tracker(tracker)
        try:
            r = director_service.reroll_director_block(
                target_part=str(body.get("target_part") or "outfit").strip(),
                current_prompt=str(body.get("current_prompt") or "").strip(),
                current_blocks=body.get("current_blocks") if isinstance(body.get("current_blocks"), dict) else None,
                character_info=body.get("character_info") if isinstance(body.get("character_info"), dict) else {},
                active_loras=body.get("active_loras") if isinstance(body.get("active_loras"), list) else [],
                use_character_lore=bool(body.get("use_character_lore", True)),
                creativity_level=str(body.get("creativity_level") or "cinematic").strip(),
                style_mode=str(body.get("style_mode") or "natural_en").strip(),
                base_model=str(body.get("base_model") or "krea2").strip(),
                custom_base_model=str(body.get("custom_base_model") or "").strip(),
                avoid_scenarios=body.get("avoid_scenarios") if isinstance(body.get("avoid_scenarios"), list) else (),
                provider_override=str(body.get("provider_override") or "").strip() or None,
            )
            r["token_usage"] = tracker.snapshot()
            return r
        finally:
            vlm_client.reset_current_token_tracker(tok)

    try:
        res = await asyncio.to_thread(_run_part)
        return web.json_response(res)
    except Exception as e:
        return _json_err(str(e), status=500)


async def handle_director_refine(request: web.Request) -> web.Response:
    try:
        body = await request.json()
    except Exception:
        return _json_err("无效的 JSON 请求体")

    out_im: Optional[Image.Image] = None
    out_b64 = str(body.get("output_image_b64") or "").strip()
    if out_b64:
        try:
            out_im = _decode_b64_pil(out_b64)
        except Exception:
            out_im = None

    def _run_ref() -> Dict[str, Any]:
        tracker = vlm_client.TokenUsageTracker()
        tok = vlm_client.set_current_token_tracker(tracker)
        try:
            r = director_service.refine_director_prompt(
                current_prompt=str(body.get("current_prompt") or "").strip(),
                instruction=str(body.get("instruction") or "").strip(),
                current_blocks=body.get("current_blocks") if isinstance(body.get("current_blocks"), dict) else None,
                output_image=out_im,
                character_info=body.get("character_info") if isinstance(body.get("character_info"), dict) else {},
                active_loras=body.get("active_loras") if isinstance(body.get("active_loras"), list) else [],
                style_mode=str(body.get("style_mode") or "natural_en").strip(),
                base_model=str(body.get("base_model") or "krea2").strip(),
                custom_base_model=str(body.get("custom_base_model") or "").strip(),
                provider_override=str(body.get("provider_override") or "").strip() or None,
            )
            r["token_usage"] = tracker.snapshot()
            return r
        finally:
            vlm_client.reset_current_token_tracker(tok)

    try:
        res = await asyncio.to_thread(_run_ref)
        return web.json_response(res)
    except Exception as e:
        return _json_err(str(e), status=500)


async def handle_check_update(request: web.Request) -> web.Response:
    force = str(request.query.get("force", "")).strip().lower() in ("1", "true", "yes")
    res = await asyncio.to_thread(updater.check_github_update_sync, force)
    return web.json_response(res)


async def handle_apply_update(request: web.Request) -> web.Response:
    blocked = _check_loopback(request)
    if blocked is not None:
        return blocked
    try:
        body = await request.json()
    except Exception:
        body = {}
    force = bool((body or {}).get("force", False))
    res = await asyncio.to_thread(updater.apply_github_update_sync, force)
    return web.json_response(res, status=200 if res.get("ok") else 400)


def register_routes() -> bool:
    global _ROUTES_REGISTERED
    if _ROUTES_REGISTERED:
        return True
    try:
        from server import PromptServer  # type: ignore

        ps = getattr(PromptServer, "instance", None)
        if ps is None or getattr(ps, "routes", None) is None:
            return False
        routes = ps.routes
        routes.get("/refdirector/status")(handle_status)
        routes.get("/refdirector/config")(handle_get_config)
        routes.post("/refdirector/config")(handle_post_config)
        routes.post("/refdirector/test_api")(handle_test_api)
        routes.get("/refdirector/gallery/list")(handle_gallery_list)
        routes.get("/refdirector/gallery/thumb/{scope}/{filename}")(handle_gallery_thumb)
        routes.post("/refdirector/gallery/parse_preview")(handle_gallery_parse_preview)
        routes.post("/refdirector/gallery/add")(handle_gallery_add)
        routes.delete("/refdirector/gallery/user/{card_id}")(handle_gallery_delete_user)
        routes.post("/refdirector/gallery/find_missing_lora")(handle_gallery_find_missing_lora)
        routes.get("/refdirector/gallery/export_pack")(handle_gallery_export_pack)
        routes.post("/refdirector/gallery/import_pack")(handle_gallery_import_pack)
        routes.post("/refdirector/download_lora")(handle_download_lora)
        routes.get("/refdirector/download_status")(handle_download_status)
        routes.get("/refdirector/builtin_characters")(handle_builtin_characters)
        routes.get("/refdirector/local_char_loras")(handle_local_char_loras)
        routes.post("/refdirector/inspect_loras")(handle_inspect_loras)
        routes.get("/refdirector/expression_lora_status")(handle_expression_lora_status)
        routes.get("/refdirector/char_profile")(handle_get_char_profile)
        routes.post("/refdirector/char_profile")(handle_save_char_profile)
        routes.get("/refdirector/char_profiles")(handle_list_char_profiles)
        routes.delete("/refdirector/char_profiles/{profile_key}")(handle_delete_char_profile)
        routes.get("/refdirector/lora_thumb")(handle_lora_thumb)
        routes.post("/refdirector/character_lookup")(handle_character_lookup)
        routes.post("/refdirector/external_library/import")(handle_external_library_import)
        routes.get("/refdirector/outfits")(handle_outfits_list)
        routes.post("/refdirector/outfits/generate")(handle_outfits_generate)
        routes.post("/refdirector/lora_conflict_audit")(handle_lora_conflict_audit)
        routes.post("/refdirector/director_prompt")(handle_director_prompt)
        routes.post("/refdirector/director_reroll_part")(handle_director_reroll_part)
        routes.post("/refdirector/director_refine")(handle_director_refine)
        routes.get("/refdirector/check_update")(handle_check_update)
        routes.post("/refdirector/apply_update")(handle_apply_update)
        _ROUTES_REGISTERED = True
        return True
    except Exception:
        return False
