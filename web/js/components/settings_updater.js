/**
 * ComfyUI-RefDirector — Settings Drawer, API Status & 1-Click Self-Updater (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { apiGet, apiPost, safeHttpUrl } from "../core/api.js";
import { ICO } from "../core/store.js";

export function syncSettingsToggleBtn(ctx) {
  const { $ } = ctx;
  const drawer = $('[data-role="settings-drawer"]');
  const btn = $('[data-role="settings-toggle-btn"]');
  if (!drawer || !btn) return;
  btn.innerHTML = drawer.classList.contains("rd-hidden") ? `${ICO.settings} 设置` : `${ICO.settings} 收起`;
}

export async function refreshStatus(ctx) {
  const { $, state, getSelectedBaseModelInfo } = ctx;
  try {
    const data = await apiGet("/refdirector/status");
    if (!data?.ok) return;
    state.statusData = data;
    const pPill = $('[data-role="provider-pill"]');
    const ps = data.provider_status || {};
    if (pPill) {
      if (ps.ready) {
        pPill.className = "rd-pill rd-pill-ok";
        pPill.textContent = ps.shared_from_refstyle
          ? `🔗 ${ps.model || ps.active_provider}`
          : `● ${ps.model || ps.active_provider}`;
        pPill.title = ps.shared_from_refstyle ? "已自动共享 RefStyleLoRA 的 API Key" : `当前模型：${ps.model}`;
      } else {
        pPill.className = "rd-pill rd-pill-warn";
        pPill.textContent = "🔑 配置 API";
      }
    }
    if (!state.baseModelInitialized) {
      state.baseModelInitialized = true;
      const bmSel = $('[data-in="base_model"]');
      const savedBm = (() => {
        try { return localStorage.getItem("rd_base_model") || ""; } catch { return ""; }
      })();
      const initBm = savedBm || data.defaults?.base_model || "krea2";
      if (bmSel && [...bmSel.options].some((o) => o.value === initBm)) bmSel.value = initBm;
      const bm = getSelectedBaseModelInfo();
      const sm = $('[data-pw="style_mode"]');
      if (sm && bm.default_prompt_mode) sm.value = bm.default_prompt_mode;
    }
  } catch {}
}

export async function checkForUpdates(ctx, force = false) {
  const { $, showToast } = ctx;
  try {
    const res = await apiGet(force ? "/refdirector/check_update?force=1" : "/refdirector/check_update");
    if (!res?.ok) return;
    const banner = $('[data-role="update-banner"]');
    const txt = $('[data-role="update-text"]');
    const lnk = $('[data-role="update-link"]');
    const applyBtn = $('[data-role="apply-update-btn"]');
    if (res.pending_restart_version && !res.has_update) {
      if (txt) txt.textContent = `✅ 已更新至 v${res.pending_restart_version}，请重启 ComfyUI 并强刷网页生效！`;
      if (applyBtn) applyBtn.classList.add("rd-hidden");
      if (banner) {
        banner.style.borderColor = "rgba(52,211,153,0.55)";
        banner.style.background = "rgba(16,185,129,0.16)";
        banner.style.color = "#a7f3d0";
        banner.classList.remove("rd-hidden");
      }
      return;
    }
    if (!res.has_update) {
      if (force) {
        showToast(
          "main-msg",
          res.checked
            ? `✅ 当前已是最新版本 v${res.current_version}（GitHub 最新：v${res.latest_version}）。`
            : "⚠️ 暂时无法连接 GitHub 检查更新，请稍后重试。",
          res.checked ? "ok" : "info"
        );
      }
      return;
    }
    if (txt) {
      txt.textContent = `🆕 发现新版本 v${res.latest_version}（当前 v${res.current_version}）`;
      if (res.release_summary) txt.title = res.release_summary;
    }
    if (lnk) {
      const safeUrl = safeHttpUrl(res.release_url);
      lnk.setAttribute("href", safeUrl === "#" ? "https://github.com/xih512750-cmd/ComfyUI-RefDirector/releases" : safeUrl);
    }
    if (applyBtn) {
      applyBtn.disabled = false;
      applyBtn.textContent = "⬇️ 一键更新";
      applyBtn.classList.remove("rd-hidden");
    }
    banner?.classList.remove("rd-hidden");
  } catch {}
}

export async function applyOneClickUpdate(ctx) {
  const { $, showToast } = ctx;
  const banner = $('[data-role="update-banner"]');
  const txt = $('[data-role="update-text"]');
  const applyBtn = $('[data-role="apply-update-btn"]');
  if (applyBtn) { applyBtn.disabled = true; applyBtn.textContent = "⏳ 更新中..."; }
  showToast("main-msg", "⬇️ 正在从 GitHub 官方 Release 拉取新版并安全覆盖（密钥与收藏完好保留）...", "info");
  try {
    const res = await apiPost("/refdirector/apply_update", {});
    if (res?.ok && res.updated) {
      if (txt) txt.textContent = `✅ 已更新至 v${res.to_version}！请重启 ComfyUI 并按 Ctrl+Shift+R 生效`;
      if (applyBtn) applyBtn.classList.add("rd-hidden");
      if (banner) {
        banner.style.borderColor = "rgba(52,211,153,0.55)";
        banner.style.background = "rgba(16,185,129,0.16)";
        banner.style.color = "#a7f3d0";
      }
      showToast("main-msg", res.message || `✅ 已自动更新至 v${res.to_version}，请重启 ComfyUI 生效！`, "ok");
    } else if (res?.ok && res.already_latest) {
      banner?.classList.add("rd-hidden");
      showToast("main-msg", res.message || "✅ 当前已是最新版本。", "ok");
    } else {
      if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = "⬇️ 重试更新"; }
      showToast("main-msg", res?.error || "自动更新失败，可点右侧「日志 ↗」手动下载覆盖。", "err");
    }
  } catch (e) {
    if (applyBtn) { applyBtn.disabled = false; applyBtn.textContent = "⬇️ 重试更新"; }
    showToast("main-msg", `自动更新异常：${e}`, "err");
  }
}

export function populateProviderForm(ctx, pid) {
  const { $, state } = ctx;
  const cfg = state.cachedConfig;
  if (!cfg?.providers) return;
  const p = cfg.providers[pid] || {};
  $('[data-cfg="protocol"]').value = p.protocol || "openai";
  $('[data-cfg="api_base"]').value = p.api_base || "";
  $('[data-cfg="model"]').value = p.model || "";
  $('[data-cfg="api_key"]').value = "";
  const kState = $('[data-role="vlm-key-state"]');
  const isLocal = /(127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\])/i.test(String(p.api_base || "")) || p.protocol === "ollama";
  kState.textContent =
    p.key_source === "shared_refstyle"
      ? `（🔗 已共享 RefStyle：${p.key_masked}）`
      : p.has_key
        ? `（已保存：${p.key_masked}）`
        : isLocal
          ? "（本机免 Key）"
          : "（未配置）";
}

export async function openSettings(ctx, forceOpen = false) {
  const { $, state } = ctx;
  const drawer = $('[data-role="settings-drawer"]');
  if (!forceOpen && !drawer.classList.contains("rd-hidden")) {
    drawer.classList.add("rd-hidden");
    syncSettingsToggleBtn(ctx);
    return;
  }
  try {
    const res = await apiGet("/refdirector/config");
    if (!res?.ok) return;
    state.cachedConfig = res.config;
    const cfg = res.config;
    const sel = $('[data-cfg="active_provider"]');
    sel.innerHTML = "";
    for (const [pid, p] of Object.entries(cfg.providers || {})) {
      const opt = document.createElement("option");
      opt.value = pid;
      opt.textContent = p.label || pid;
      sel.appendChild(opt);
    }
    sel.value = cfg.active_provider || "deepseek";
    populateProviderForm(ctx, sel.value);
    $('[data-cfg="thinking_mode"]').value = cfg.thinking_mode || "high";
    $('[data-cfg="http_proxy"]').value = cfg.http_proxy || "";
    $('[data-cfg="civitai_api_key"]').value = "";
    $('[data-role="civ-key-state"]').textContent = cfg.civitai_has_key ? `（${cfg.civitai_key_masked}）` : "（可选）";
    drawer.classList.remove("rd-hidden");
    syncSettingsToggleBtn(ctx);
  } catch {}
}

export async function clearVlmKey(ctx) {
  const { $, state } = ctx;
  const pid = $('[data-cfg="active_provider"]').value;
  const res = await apiPost("/refdirector/config", { providers: { [pid]: { api_key: "__CLEAR__" } } });
  if (res?.ok) {
    state.cachedConfig = res.config;
    populateProviderForm(ctx, pid);
    await refreshStatus(ctx);
  }
}

export async function saveSettings(ctx, btn) {
  const { $, state, showToast } = ctx;
  btn.disabled = true;
  try {
    const pid = $('[data-cfg="active_provider"]').value;
    const res = await apiPost("/refdirector/config", {
      active_provider: pid,
      thinking_mode: $('[data-cfg="thinking_mode"]').value,
      http_proxy: $('[data-cfg="http_proxy"]').value.trim(),
      civitai_api_key: $('[data-cfg="civitai_api_key"]').value.trim(),
      providers: {
        [pid]: {
          protocol: $('[data-cfg="protocol"]').value,
          api_base: $('[data-cfg="api_base"]').value.trim(),
          model: $('[data-cfg="model"]').value.trim(),
          api_key: $('[data-cfg="api_key"]').value.trim(),
        },
      },
    });
    if (res?.ok) {
      state.cachedConfig = res.config;
      populateProviderForm(ctx, pid);
      showToast("settings-msg", "✅ 已安全保存！", "ok");
      await refreshStatus(ctx);
    } else {
      showToast("settings-msg", res?.error || "保存失败", "err");
    }
  } finally {
    btn.disabled = false;
  }
}

export async function testApi(ctx, btn) {
  const { $, showToast } = ctx;
  btn.disabled = true;
  showToast("settings-msg", "🔌 正在测试 API 连通性...", "info");
  try {
    const pid = $('[data-cfg="active_provider"]').value;
    const res = await apiPost("/refdirector/test_api", {
      provider: pid,
      override_config: {
        protocol: $('[data-cfg="protocol"]').value,
        api_base: $('[data-cfg="api_base"]').value.trim(),
        model: $('[data-cfg="model"]').value.trim(),
        api_key: $('[data-cfg="api_key"]').value.trim(),
        http_proxy: $('[data-cfg="http_proxy"]').value.trim(),
      },
    });
    showToast("settings-msg", res?.message || "完成", res?.ok ? "ok" : "err");
  } finally {
    btn.disabled = false;
  }
}
