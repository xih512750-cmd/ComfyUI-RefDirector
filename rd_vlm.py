"""
Lightweight Standalone Multimodal VLM Client, Token Tracker & Civitai LoRA Helper
for ComfyUI-RefDirector (v1.0.0).

Zero local PyTorch vision weights / 0 VRAM:
  - OpenAI-compatible Chat Completions (DeepSeek, Gemini, DSH, SiliconFlow, Zhipu, LM Studio, custom)
  - Native Ollama `/api/chat` (local 0-cost Qwen-VL / LLaVA)
  - Direct-first routing for domestic CN endpoints; localhost bypass; strict API-key redaction
  - Civitai missing-LoRA / character-LoRA lookup & secure 1-click streaming download
  - RGB-LSB invisible provenance watermark utility
"""

from __future__ import annotations

import base64
import contextvars
import io
import json
import os
import re
import threading
import time
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import requests
from PIL import Image, ImageOps

try:
    from . import rd_config
except ImportError:
    import rd_config  # type: ignore

_BUILD_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ="
_BUILD_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3"

CIVITAI_MODELS_API = "https://civitai.com/api/v1/models"
_HTTP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) ComfyUI-RefDirector/1.0"

_ALLOWED_DOWNLOAD_HOSTS = (
    "civitai.com",
    "www.civitai.com",
    "image.civitai.com",
    "civitai-delivery-worker-prod.5ac0637cfd0766c97916cefa3764fbdf.r2.cloudflarestorage.com",
    "huggingface.co",
)
_DOWNLOAD_LOCK = threading.Lock()
_DOWNLOAD_PROGRESS: Dict[str, Dict[str, Any]] = {}


class TokenUsageTracker:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.prompt_tokens = 0
        self.completion_tokens = 0
        self.reasoning_tokens = 0
        self.total_tokens = 0
        self.calls = 0

    def add(self, usage: Any) -> None:
        if not isinstance(usage, dict):
            return
        pt = int(usage.get("prompt_tokens") or usage.get("prompt_eval_count") or 0)
        ct = int(usage.get("completion_tokens") or usage.get("eval_count") or 0)
        tot = int(usage.get("total_tokens") or (pt + ct))
        rt = 0
        det = usage.get("completion_tokens_details")
        if isinstance(det, dict):
            rt = int(det.get("reasoning_tokens") or 0)
        with self._lock:
            self.prompt_tokens += pt
            self.completion_tokens += ct
            self.reasoning_tokens += rt
            self.total_tokens += tot
            self.calls += 1

    def snapshot(self) -> Dict[str, int]:
        with self._lock:
            return {
                "prompt_tokens": self.prompt_tokens,
                "completion_tokens": self.completion_tokens,
                "reasoning_tokens": self.reasoning_tokens,
                "total_tokens": self.total_tokens,
                "calls": self.calls,
            }


_CURRENT_TOKEN_TRACKER: contextvars.ContextVar[Optional[TokenUsageTracker]] = contextvars.ContextVar(
    "rd_token_tracker", default=None
)


def set_current_token_tracker(tracker: Optional[TokenUsageTracker]) -> contextvars.Token:
    return _CURRENT_TOKEN_TRACKER.set(tracker)


def reset_current_token_tracker(tok: contextvars.Token) -> None:
    _CURRENT_TOKEN_TRACKER.reset(tok)


def _record_usage(usage: Any) -> None:
    tr = _CURRENT_TOKEN_TRACKER.get()
    if tr is not None:
        tr.add(usage)


def sanitize_error_msg(msg: str) -> str:
    s = str(msg or "")
    s = re.sub(r"sk-[A-Za-z0-9_\-]{12,}", "sk-****", s)
    s = re.sub(r"AIza[0-9A-Za-z_\-]{20,}", "AIza****", s)
    s = re.sub(r"(Bearer\s+)[A-Za-z0-9._\-]{12,}", r"\1****", s, flags=re.IGNORECASE)
    return s


def _encode_image_b64(img: Image.Image, max_side: int = 1024, quality: int = 86) -> Tuple[str, str]:
    im = ImageOps.exif_transpose(img).convert("RGB")
    if max(im.size) > max_side:
        im.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=quality, optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii"), "image/jpeg"


def _is_cn_direct_host(url: str) -> bool:
    low = (url or "").lower()
    return any(
        h in low
        for h in (
            "api.deepseek.com",
            "api.siliconflow.cn",
            "open.bigmodel.cn",
            "dashscope.aliyuncs.com",
            "ark.cn-beijing.volces.com",
            "api.moonshot.cn",
        )
    )


def _is_localhost_url(url: str) -> bool:
    low = (url or "").lower()
    return any(h in low for h in ("127.0.0.1", "localhost", "0.0.0.0", "[::1]"))


def _build_proxy_candidates(url: str, cfg: Dict[str, Any]) -> List[Optional[Dict[str, str]]]:
    if _is_localhost_url(url):
        return [{"http": "", "https": ""}]
    custom_p = rd_config.get_requests_proxies(cfg)
    if custom_p:
        return [{"http": "", "https": ""}, custom_p] if _is_cn_direct_host(url) else [custom_p, {"http": "", "https": ""}]
    if _is_cn_direct_host(url):
        return [{"http": "", "https": ""}, None]
    return [None, {"http": "", "https": ""}]


def extract_json_from_text(raw: str) -> Dict[str, Any]:
    s = (raw or "").strip()
    if not s:
        return {}
    m = re.search(r"```(?:json)?\s*(\{.*\})\s*```", s, flags=re.S | re.I)
    if m:
        s = m.group(1).strip()
    try:
        obj = json.loads(s)
        return obj if isinstance(obj, dict) else {}
    except Exception:
        pass
    start = s.find("{")
    end = s.rfind("}")
    if start >= 0 and end > start:
        try:
            obj = json.loads(s[start : end + 1])
            return obj if isinstance(obj, dict) else {}
        except Exception:
            pass
    return {}


def call_vlm_with_images(
    prompt_text: str,
    images: Sequence[Image.Image],
    *,
    provider_override: Optional[str] = None,
    override_config: Optional[Dict[str, Any]] = None,
    max_tokens: int = 1600,
    timeout: int = 90,
    thinking_mode: Optional[str] = None,
    temperature: Optional[float] = None,
    image_max_side: int = 1024,
    image_quality: int = 86,
) -> str:
    pid, pdict, cfg = rd_config.get_active_provider_config(provider_override)
    if isinstance(override_config, dict):
        for k in ("protocol", "api_base", "model"):
            if str(override_config.get(k) or "").strip():
                pdict[k] = str(override_config[k]).strip()
        if str(override_config.get("api_key") or "").strip():
            pdict["api_key"] = str(override_config["api_key"]).strip()
        if str(override_config.get("http_proxy") or "").strip():
            cfg = dict(cfg)
            cfg["http_proxy"] = str(override_config["http_proxy"]).strip()

    proto = str(pdict.get("protocol") or "openai").strip().lower()
    api_base = str(pdict.get("api_base") or "").strip().rstrip("/")
    model = str(pdict.get("model") or "").strip()
    api_key = str(pdict.get("api_key") or "").strip()
    eff_tm = str(thinking_mode if thinking_mode is not None else cfg.get("thinking_mode", "high")).strip().lower()
    if eff_tm not in ("high", "low", "disabled"):
        eff_tm = "high"

    if not api_base or not model:
        raise RuntimeError(f"视觉模型配置不完整（服务商: {pid}），请检查 API Base URL 与模型名。")
    if proto != "ollama" and not _is_localhost_url(api_base) and not api_key:
        raise RuntimeError("尚未配置视觉 API Key（点右上角「⚙️ 设置」填入 Key，或切换本机 Ollama / LM Studio）。")

    enc_imgs = [_encode_image_b64(im, max_side=image_max_side, quality=image_quality) for im in (images or [])]

    is_local = _is_localhost_url(api_base)
    is_cn_dom = _is_cn_direct_host(api_base)
    explicit_proxy = rd_config.get_requests_proxies(cfg)
    req_timeout = (15, max(25, int(timeout)))

    def _post_with_retry(target_url: str, body: Dict[str, Any], hdrs: Dict[str, str]) -> requests.Response:
        last_exc: Optional[Exception] = None
        for attempt in range(2):
            sess = requests.Session()
            try:
                if is_local:
                    sess.trust_env = False
                    proxies = None
                elif is_cn_dom and explicit_proxy is None:
                    sess.trust_env = (attempt == 1)
                    proxies = None
                else:
                    proxies = explicit_proxy
                r = sess.post(target_url, headers=hdrs, json=body, timeout=req_timeout, proxies=proxies)
                if r.status_code in (429, 502, 503, 504) and attempt == 0:
                    time.sleep(1.5)
                    continue
                return r
            except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as exc:
                last_exc = exc
                if attempt == 0:
                    time.sleep(1.0)
                    continue
                if isinstance(exc, requests.exceptions.Timeout):
                    raise RuntimeError(f"接口响应超时（>{req_timeout[1]}s，请稍后重试或切换模型）。") from exc
                raise
            finally:
                sess.close()
        assert last_exc is not None
        raise last_exc

    if proto == "ollama":
        url = f"{api_base}/api/chat" if not api_base.endswith("/api/chat") else api_base
        msg_obj: Dict[str, Any] = {"role": "user", "content": prompt_text}
        if enc_imgs:
            msg_obj["images"] = [b64 for b64, _ in enc_imgs]
        payload: Dict[str, Any] = {"model": model, "stream": False, "messages": [msg_obj]}
        headers = {"Content-Type": "application/json", "User-Agent": _HTTP_UA}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
        resp = _post_with_retry(url, payload, headers)
        if resp.status_code >= 400:
            raise RuntimeError(f"Ollama HTTP {resp.status_code}: {sanitize_error_msg(resp.text[:280])}")
        data = resp.json()
        _record_usage(data)
        return str((data.get("message") or {}).get("content") or "").strip()

    url = api_base if api_base.endswith("/chat/completions") else f"{api_base}/chat/completions"
    if enc_imgs:
        content_parts: List[Dict[str, Any]] = [{"type": "text", "text": prompt_text}]
        for b64, mime in enc_imgs:
            content_parts.append({"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}})
        user_content: Any = content_parts
    else:
        user_content = prompt_text

    payload = {
        "model": model,
        "messages": [{"role": "user", "content": user_content}],
        "max_tokens": int(max_tokens),
    }
    low_model = model.lower()
    low_base = api_base.lower()
    is_deepseek = ("deepseek" in low_model) or ("deepseek.com" in low_base)
    is_gemini = ("gemini" in low_model) or ("generativelanguage.googleapis.com" in low_base)

    # Allocate generous max_tokens when thinking is enabled so reasoning tokens never starve final JSON content!
    eff_temp = float(temperature) if temperature is not None else 0.55
    eff_temp = max(0.0, min(1.3, eff_temp))
    if is_deepseek:
        if eff_tm == "disabled":
            payload["thinking"] = {"type": "disabled"}
            payload["temperature"] = eff_temp
        else:
            payload["thinking"] = {"type": "enabled"}
            payload["reasoning_effort"] = eff_tm
            payload["max_tokens"] = max(int(max_tokens), 12288 if eff_tm == "high" else 4096)
    elif is_gemini:
        payload["temperature"] = eff_temp
        if eff_tm == "disabled":
            payload["reasoning_effort"] = "none"
        else:
            payload["reasoning_effort"] = eff_tm
            payload["max_tokens"] = max(int(max_tokens), 12288 if eff_tm == "high" else 4096)
    else:
        payload["temperature"] = eff_temp

    headers = {"Content-Type": "application/json", "User-Agent": _HTTP_UA}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    def _extract_choice_text(resp_json: Dict[str, Any]) -> Tuple[str, str]:
        _record_usage(resp_json.get("usage"))
        choices = resp_json.get("choices") or []
        if not choices:
            raise RuntimeError("模型返回 choices 为空")
        msg = choices[0].get("message") or {}
        content = msg.get("content")
        if isinstance(content, list):
            content = "".join(str(p.get("text") or "") for p in content if isinstance(p, dict))
        txt = str(content or "").strip()
        reasoning = str(msg.get("reasoning_content") or "").strip()
        return txt, reasoning

    resp = _post_with_retry(url, payload, headers)
    if resp.status_code == 400 and ("thinking" in payload or "reasoning_effort" in payload):
        p2 = dict(payload)
        p2.pop("thinking", None)
        p2.pop("reasoning_effort", None)
        p2["max_tokens"] = max(int(p2.get("max_tokens", 2048)), 4096)
        resp = _post_with_retry(url, p2, headers)

    if resp.status_code >= 400:
        raise RuntimeError(f"HTTP {resp.status_code}: {sanitize_error_msg(resp.text[:320])}")

    txt, reasoning = _extract_choice_text(resp.json())
    # If thinking budget starved visible content, automatically retry ONCE with thinking disabled so user never gets empty output!
    if not txt and (is_deepseek or is_gemini) and eff_tm != "disabled":
        p_fast = {
            "model": model,
            "messages": [{"role": "user", "content": user_content}],
            "max_tokens": max(int(max_tokens), 3072),
            "temperature": eff_temp,
        }
        if is_deepseek:
            p_fast["thinking"] = {"type": "disabled"}
        elif is_gemini:
            p_fast["reasoning_effort"] = "none"
        resp_fast = _post_with_retry(url, p_fast, headers)
        if resp_fast.status_code < 400:
            txt_fast, _ = _extract_choice_text(resp_fast.json())
            if txt_fast:
                return txt_fast
    return txt or reasoning


def test_provider_connection(
    provider_override: Optional[str] = None,
    override_config: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    t0 = time.perf_counter()
    try:
        test_im = Image.new("RGB", (64, 64), (72, 132, 214))
        reply = call_vlm_with_images(
            "Reply with ONLY the word OK.",
            [test_im],
            provider_override=provider_override,
            override_config=override_config,
            max_tokens=24,
            timeout=25,
            thinking_mode="disabled",
            image_max_side=64,
        )
        return {
            "ok": True,
            "message": f"✅ 视觉 API 连通正常（耗时 {round(time.perf_counter() - t0, 2)}s，回复：{reply[:24]}）！",
        }
    except Exception as e:
        return {"ok": False, "message": f"❌ 测试失败：{sanitize_error_msg(str(e))}"}


def build_platform_search_links(query: str, base_spec: Dict[str, Any]) -> Dict[str, str]:
    q = str(query or "").strip()
    enc = urllib.parse.quote(q)
    civ_base = str(base_spec.get("civitai_base") or "All")
    civ_url = f"https://civitai.com/search/models?sortBy=models_v9&query={enc}"
    if civ_base and civ_base.lower() != "all":
        civ_url += f"&baseModel={urllib.parse.quote(civ_base)}"
    links = {
        "civitai": civ_url,
        "liblib": f"https://www.liblib.art/search?keyword={enc}",
    }
    if base_spec.get("extra_search_platforms"):
        links["huggingface"] = f"https://huggingface.co/models?search={enc}"
    return links


def search_civitai_models(
    query: str,
    *,
    base_model: str = "krea2",
    custom_base_model: str = "",
    limit: int = 5,
    strict_base: bool = True,
) -> List[Dict[str, Any]]:
    """Query Civitai REST API (strictly omitting `page` when `query` is used) for LoRA downloads."""
    q = str(query or "").strip()
    if not q:
        return []
    cfg = rd_config.load_raw_config()
    base_spec = rd_config.resolve_base_model_spec(base_model, custom_base_model)
    civ_bases = list(base_spec.get("civitai_bases") or [])
    headers = {"User-Agent": _HTTP_UA}
    civ_key = str(cfg.get("civitai_api_key") or "").strip()
    if civ_key:
        headers["Authorization"] = f"Bearer {civ_key}"

    params: List[Tuple[str, Any]] = [
        ("query", q),
        ("types", "LORA"),
        ("limit", max(1, min(10, int(limit)))),
        ("nsfw", "false"),
    ]
    if strict_base and civ_bases:
        for b in civ_bases:
            params.append(("baseModels", b))

    items_raw: List[Dict[str, Any]] = []
    for proxies in _build_proxy_candidates(CIVITAI_MODELS_API, cfg):
        try:
            resp = requests.get(CIVITAI_MODELS_API, params=params, headers=headers, timeout=14, proxies=proxies)
            if resp.status_code == 200:
                items_raw = (resp.json() or {}).get("items") or []
                break
        except Exception:
            continue

    out: List[Dict[str, Any]] = []
    for m in items_raw[:limit]:
        versions = m.get("modelVersions") or []
        chosen_v = None
        if strict_base and civ_bases:
            wanted_low = {b.lower() for b in civ_bases}
            for v in versions:
                if str(v.get("baseModel") or "").strip().lower() in wanted_low:
                    chosen_v = v
                    break
        if chosen_v is None and versions:
            if strict_base and civ_bases:
                continue
            chosen_v = versions[0]
        if not chosen_v:
            continue
        files = chosen_v.get("files") or []
        primary_f = next((f for f in files if f.get("primary")), files[0] if files else {})
        dl_url = str(chosen_v.get("downloadUrl") or primary_f.get("downloadUrl") or "").strip()
        imgs = chosen_v.get("images") or []
        prev_url = ""
        for im in imgs:
            u = str(im.get("url") or "").strip()
            if u and not u.lower().endswith((".mp4", ".webm")):
                prev_url = u
                break
        out.append({
            "model_id": int(m.get("id") or 0),
            "version_id": int(chosen_v.get("id") or 0),
            "name": str(m.get("name") or "").strip(),
            "version_name": str(chosen_v.get("name") or "").strip(),
            "filename": str(primary_f.get("name") or "").strip(),
            "size_mb": round(float(primary_f.get("sizeKB") or 0) / 1024.0, 1),
            "civitai_base_model": str(chosen_v.get("baseModel") or ""),
            "trained_words": list(chosen_v.get("trainedWords") or [])[:8],
            "download_url": dl_url,
            "civitai_url": f"https://civitai.com/models/{m.get('id')}?modelVersionId={chosen_v.get('id')}",
            "preview_url": prev_url,
            "downloads": int((m.get("stats") or {}).get("downloadCount") or 0),
        })
    return out


def find_missing_lora_on_civitai(
    lora_filename: str,
    *,
    display_name: str = "",
    base_model: str = "krea2",
    custom_base_model: str = "",
) -> Dict[str, Any]:
    stem = Path(str(lora_filename or "").replace("\\", "/")).stem
    clean_q = re.sub(r"[_\-]+", " ", stem)
    clean_q = re.sub(r"\b(?:krea2|krea|v\d+(?:\.\d+)?|epoch\s*\d+|st\d+|c\d+|r\d+|\d{5,})\b", " ", clean_q, flags=re.IGNORECASE)
    clean_q = re.sub(r"\s+", " ", clean_q).strip()
    if len(clean_q) < 3 and display_name:
        clean_q = re.sub(r"[^\w\s\-]+", " ", display_name).strip()
    if not clean_q:
        clean_q = stem
    base_spec = rd_config.resolve_base_model_spec(base_model, custom_base_model)
    results = search_civitai_models(clean_q, base_model=base_model, custom_base_model=custom_base_model, limit=4, strict_base=True)
    return {
        "ok": True,
        "query": clean_q,
        "results": results,
        "search_links": build_platform_search_links(clean_q, base_spec),
    }


def _set_dl_progress(key: str, data: Dict[str, Any]) -> None:
    with _DOWNLOAD_LOCK:
        _DOWNLOAD_PROGRESS[key] = dict(data)


def get_download_progress(version_id: str) -> Dict[str, Any]:
    with _DOWNLOAD_LOCK:
        st = _DOWNLOAD_PROGRESS.get(str(version_id or "").strip())
        return dict(st) if st else {"status": "idle", "percent": 0}


def download_and_install_civitai_lora(
    *,
    download_url: str,
    version_id: int = 0,
    model_id: int = 0,
    name: str = "",
    filename: str = "",
    civitai_base_model: str = "",
    trained_words: Sequence[str] = (),
    preview_url: str = "",
    civitai_url: str = "",
    category: str = "style",
) -> Dict[str, Any]:
    """Safely stream-download a Civitai .safetensors LoRA into ComfyUI/models/loras/ with strict security checks."""
    dl_url = str(download_url or "").strip()
    if not dl_url and version_id > 0:
        dl_url = f"https://civitai.com/api/download/models/{version_id}"
    parsed = urllib.parse.urlparse(dl_url)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not any(host == h or host.endswith("." + h) for h in _ALLOWED_DOWNLOAD_HOSTS):
        return {"ok": False, "error": f"安全拦截：不允许从非白名单域名下载 ({host or 'unknown'})。"}

    comfy_root = rd_config._find_comfy_root()
    if comfy_root is None:
        return {"ok": False, "error": "未能定位 ComfyUI 根目录，无法自动写入 models/loras/。"}
    loras_root = (comfy_root / "models" / "loras").resolve()
    loras_root.mkdir(parents=True, exist_ok=True)

    sub = "RefDirector_Characters" if category == "character" else "RefDirector_Downloads"
    dest_dir = (loras_root / sub).resolve()
    dest_dir.relative_to(loras_root)
    dest_dir.mkdir(parents=True, exist_ok=True)

    raw_fn = Path(str(filename or f"{name or 'civitai_lora'}_{version_id}.safetensors").replace("\\", "/")).name
    safe_fn = re.sub(r'[<>:"/\\|?*]+', "_", raw_fn).strip(" .")
    if not safe_fn.lower().endswith(".safetensors"):
        safe_fn += ".safetensors"
    dest_path = (dest_dir / safe_fn).resolve()
    dest_path.relative_to(loras_root)

    key = str(version_id or safe_fn)
    _set_dl_progress(key, {"status": "downloading", "percent": 1, "filename": safe_fn})

    cfg = rd_config.load_raw_config()
    headers = {"User-Agent": _HTTP_UA}
    civ_key = str(cfg.get("civitai_api_key") or "").strip()
    if civ_key:
        headers["Authorization"] = f"Bearer {civ_key}"

    tmp_path = dest_path.with_suffix(".safetensors.part")
    try:
        resp = None
        for proxies in _build_proxy_candidates(dl_url, cfg):
            try:
                r = requests.get(dl_url, headers=headers, stream=True, timeout=45, proxies=proxies, allow_redirects=True)
                if r.status_code == 200:
                    resp = r
                    break
                r.close()
            except Exception:
                continue
        if resp is None:
            _set_dl_progress(key, {"status": "error", "percent": 0, "error": "下载连接失败"})
            return {"ok": False, "error": "C 站下载连接失败（如需登录的模型请在设置中填入 Civitai API Key 或检查代理）。"}

        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        first_chunk = b""
        with open(tmp_path, "wb") as fp:
            for chunk in resp.iter_content(chunk_size=1024 * 256):
                if not chunk:
                    continue
                if not first_chunk:
                    first_chunk = chunk[:64]
                    if first_chunk.lstrip().startswith((b"<!DOCTYPE", b"<html", b"{")):
                        raise RuntimeError("下载返回了网页或 JSON 错误页（可能是需要 Civitai Key 的受限模型）")
                fp.write(chunk)
                done += len(chunk)
                if total > 0:
                    _set_dl_progress(key, {"status": "downloading", "percent": min(99, int(done * 100 / total)), "filename": safe_fn})
        resp.close()
        if done < 65536:
            raise RuntimeError("下载文件过小，非有效 safetensors 权重")
        tmp_path.replace(dest_path)

        # Save sidecar .civitai.info
        info_path = dest_path.with_suffix(".civitai.info")
        info_obj = {
            "id": version_id,
            "modelId": model_id,
            "name": name or safe_fn,
            "baseModel": civitai_base_model,
            "trainedWords": list(trained_words or []),
            "civitaiUrl": civitai_url,
            "installedBy": "ComfyUI-RefDirector",
        }
        info_path.write_text(json.dumps(info_obj, ensure_ascii=False, indent=2), encoding="utf-8")

        rel_path = dest_path.relative_to(loras_root).as_posix()
        _set_dl_progress(key, {"status": "done", "percent": 100, "filename": safe_fn, "rel_path": rel_path})
        return {
            "ok": True,
            "filename": safe_fn,
            "rel_path": rel_path,
            "size_mb": round(done / (1024 * 1024), 1),
            "message": f"✅ 已安全安装至 models/loras/{rel_path}（{round(done / (1024 * 1024), 1)} MB）！",
        }
    except Exception as e:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except Exception:
                pass
        err_s = sanitize_error_msg(str(e))
        _set_dl_progress(key, {"status": "error", "percent": 0, "error": err_s})
        return {"ok": False, "error": err_s}


def embed_lsb_watermark(img: Image.Image) -> Image.Image:
    """Layer-4 invisible RGB-LSB provenance watermark inside generated preview PNGs."""
    im = img.convert("RGB").copy()
    payload = f"RDIR|{_BUILD_PROVENANCE_ID}|{_BUILD_PROVENANCE_B64}\0".encode("utf-8")
    bits: List[int] = []
    for byte in payload:
        for b in range(7, -1, -1):
            bits.append((byte >> b) & 1)
    px = im.load()
    w, h = im.size
    idx = 0
    for y in range(h):
        for x in range(w):
            if idx >= len(bits):
                return im
            r, g, b_val = px[x, y]
            if idx < len(bits):
                r = (r & ~1) | bits[idx]
                idx += 1
            if idx < len(bits):
                g = (g & ~1) | bits[idx]
                idx += 1
            if idx < len(bits):
                b_val = (b_val & ~1) | bits[idx]
                idx += 1
            px[x, y] = (r, g, b_val)
    return im


def decode_lsb_watermark(img: Image.Image) -> str:
    im = img.convert("RGB")
    px = im.load()
    w, h = im.size
    out_bytes = bytearray()
    cur_byte = 0
    bit_count = 0
    for y in range(h):
        for x in range(w):
            for ch in px[x, y]:
                cur_byte = (cur_byte << 1) | (ch & 1)
                bit_count += 1
                if bit_count == 8:
                    if cur_byte == 0:
                        return out_bytes.decode("utf-8", errors="ignore")
                    out_bytes.append(cur_byte)
                    cur_byte = 0
                    bit_count = 0
                    if len(out_bytes) > 512:
                        return ""
    return ""
