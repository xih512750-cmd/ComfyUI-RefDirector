<!--
  ComfyUI-RefDirector Provenance Signature
  Author: 抖音 · 歳歳念知音
  Notice: 仅供学习交流，转载请注明出处
  Build-ID: f704f6c9c34ac2dd5c7005f3
  Sig-B64: 5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=
-->

# 🎬 ComfyUI-RefDirector — 高下限视觉导演 & 72 套大屏画廊工作台

> [!CAUTION]
> **⛔ 未经许可禁止商用 · 禁止二次打包与再分发** —— 版权所有 © 2026 **抖音 · 歳歳念知音**，采用 **[PolyForm Strict License 1.0.0](LICENSE)**（详情见 [NOTICE.md](NOTICE.md)）：仅限个人非商业免费学习与自用，严禁商用、严禁二次打包与改名套壳。

> 与 **[`ComfyUI-RefStyleLoRA`](https://github.com/xih512750-cmd/ComfyUI-RefStyleLoRA)（纯在线冲上限 · 四步画风识别配 LoRA）** 互为姐妹独立插件：**零硬依赖可单独安装运行，同时安装时自动免感共享同一份仓外 API Key 无需重复填写！**

[![ComfyUI](https://img.shields.io/badge/ComfyUI-%3E%3D0.3.0-blue)](https://github.com/comfyanonymous/ComfyUI)
[![License: PolyForm Strict 1.0.0](https://img.shields.io/badge/License-PolyForm%20Strict%201.0.0-red.svg)](LICENSE)
[![Zero VRAM](https://img.shields.io/badge/VRAM-0%20VRAM%20%7C%20requests%20only-brightgreen)]()

## ✨ 核心能力（v1.1.0 — Tela 式四步在线发散工作台 + 离线保底折叠箱）
1. **🎬 在线 AI 四步发散工作台（核心主舞台 · 大白话一步步引导）**：
   - **① 确认画风底子**：自动扫描当前 ComfyUI 画布权重 LoRA 加载器里开启的 LoRA，智能区分画风/角色/表情，由玩家勾选确认画风基底；
   - **② 选定角色**：优先自动识别画布加载器里的角色 LoRA；未挂载时提供「📂 从本机 LoRA 库选角色」与「🔍 输入角色名搜 C 站下载 / 直接让 AI 按外貌来画」；
   - **③ 选择发散路线**：亲自选择 **`✨ 打破原皮换新穿搭`** 或 **`👗 保留原皮服装`**；顶置 **`✍️ 自定义发散方向（自由填写拉高上限）`** + 4 大直白路线（日常抓拍 / 温柔约会 / 换主题拍大片 / 保留原味提神态）；内置 **「😊 微表情加强（可选）」**，自动检测本机是否已装 `better-expression` LoRA，未装自动直出 C 站原页（`modelId=3072027`）与一键下载；
   - **④ 生成与写入**：自动识别当前最新打开工作流的画布比例（无需手选、删去无用视角按钮），支持 **`🎲 换个脑洞`** 避重发散、0-Token 冲突安全提醒与一键写入画布（含 15 步历史撤销）。
2. **📦 底部单框折叠「离线保底工具箱」（免 API · 明确标注发散有限、上限较低）**：
   - 统一收纳 **72 套去陌生武器大屏风格画廊**（含收藏本地图、`.refstyle.zip` 分享包、送入导演台发散）、**136 位内置免 LoRA 角色库（含外置词库导入）** 与 **离线穿搭抽卡 / 45 套固定换装预设**，完全不干扰上方在线发散主流程。

## 📦 安装与上手
```bash
cd ComfyUI/custom_nodes
git clone https://github.com/xih512750-cmd/ComfyUI-RefDirector.git
cd ComfyUI-RefDirector
pip install -r requirements.txt
```
> 或直接下载 Release 附件 **`ComfyUI-RefDirector-v1.1.0.zip`** 解压到 `ComfyUI/custom_nodes/ComfyUI-RefDirector/`，**彻底重启 ComfyUI** 并按 `Ctrl + Shift + R` 强刷浏览器，左侧栏即出现 **「🎬 视觉导演」**。

📋 完整更新日志见：[CHANGELOG.md](CHANGELOG.md) ｜ 🔒 密钥仅保存在插件仓外 `ComfyUI/user/default/ComfyUI-RefDirector/secrets.json`（已装 `ComfyUI-RefStyleLoRA` 时自动共享密钥）。

<!--
  EOF Provenance: f704f6c9c34ac2dd5c7005f3 | 5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=
-->
