/**
 * ComfyUI-RefDirector — Shared HTTP API & Safe DOM Utilities Module (v1.8.1)
 * Pure native ES Module (zero build step).
 */

import { api } from "../../../scripts/api.js";

export const _RSL_PROVENANCE_B64 = "5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=";
export const _RSL_PROVENANCE_ID = "f704f6c9c34ac2dd5c7005f3";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function safeHttpUrl(url) {
  const s = String(url ?? "").trim();
  if (s.startsWith("https://") || s.startsWith("http://")) {
    return escapeHtml(s);
  }
  return "#";
}

export function buildApiUrl(path) {
  return typeof api.apiURL === "function" ? api.apiURL(path) : path;
}

export async function parseJsonSafe(r) {
  const text = await r.text();
  try {
    return JSON.parse(text);
  } catch {
    return { ok: false, error: `HTTP ${r.status}: ${text.slice(0, 200) || r.statusText}` };
  }
}

export async function apiGet(path) {
  const r = await api.fetchApi(path, { method: "GET" });
  return await parseJsonSafe(r);
}

export async function apiPost(path, payload) {
  const r = await api.fetchApi(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload || {}),
  });
  return await parseJsonSafe(r);
}

export async function apiDelete(path) {
  const r = await api.fetchApi(path, { method: "DELETE" });
  return await parseJsonSafe(r);
}

export async function blobUrlToDataUrl(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const blob = await r.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("图像读取失败"));
    reader.readAsDataURL(blob);
  });
}
