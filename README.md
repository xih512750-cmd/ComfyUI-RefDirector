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

## ✨ 核心能力（v1.2.0 — 自动看图锁外貌身高 · 防 OOC 四步导演台 · 四大护脸防偏色补丁）
1. **🎬 在线 AI 四步发散工作台（核心主舞台 · 大白话一步步引导）**：
   - **① 确认画风底子**：自动扫描当前 ComfyUI 画布权重 LoRA 加载器里开启的 LoRA，智能区分画风/角色/表情，由玩家勾选确认画风基底；
   - **② 选定角色 + 自动看图锁外貌/身高（免手动建卡）**：优先自动识别画布加载器里的角色 LoRA，首次生成自动 4 级抓取该 LoRA 真实预览图（本地封面 / `.rgthree-info.json` 官方图 / SHA256 C 站）直喂视觉模型锁死真实发色、发型、刘海、瞳色、发饰与身高年龄并永久存档（仓外 `char_profiles/`），杜绝盲猜文件名与空话；第 2 步随时可 `✏️ 纠偏/贴图`；
   - **③ 选择发散路线 + 人设背景防 OOC**：亲自选择 **`✨ 打破原皮换新穿搭`**（写死红线：绝不改发型、发饰与身高年龄）或 **`👗 保留原皮服装`**；内置 **`☑ 关联角色故事背景、性格与年龄设定（防 OOC）`** 开关；顶置 **`✍️ 自定义发散方向（自由填写拉高上限）`** + 4 大直白路线 + **「😊 微表情加强（可选）」**（自动检测本机 `better-expression` LoRA 或直出 C 站下载）；
   - **④ 护脸防偏色生成与写入**：强制 **角色词置顶 + 风格词后置 + 日常亮场景自动清洗 `Caravaggio/tenebrism/chiaroscuro` 暗调触发词**；自动识别当前工作流画布比例；新增 **0-Token「画风总权重碾压角色」护脸体检**（一键等比收敛保住角色脸与发色）；支持 **`🎲 换个脑洞`** 避重发散与 15 步一键撤销。
2. **📦 底部单框折叠「离线保底工具箱」（免 API · 明确标注发散有限、上限较低）**：
   - 统一收纳 **72 套去陌生武器大屏风格画廊**（含收藏本地图、`.refstyle.zip` 分享包、送入导演台发散）、**136 位内置免 LoRA 角色库（含外置词库导入）** 与 **离线穿搭抽卡 / 45 套固定换装预设**，完全不干扰上方在线发散主流程。

## 📦 安装与上手
```bash
cd ComfyUI/custom_nodes
git clone https://github.com/xih512750-cmd/ComfyUI-RefDirector.git
cd ComfyUI-RefDirector
pip install -r requirements.txt
```
> 或直接下载 Release 附件 **`ComfyUI-RefDirector-v1.2.0.zip`** 解压到 `ComfyUI/custom_nodes/ComfyUI-RefDirector/`，**彻底重启 ComfyUI** 并按 `Ctrl + Shift + R` 强刷浏览器，左侧栏即出现 **「🎬 视觉导演」**。

📋 完整更新日志见：[CHANGELOG.md](CHANGELOG.md) ｜ 🔒 密钥仅保存在插件仓外 `ComfyUI/user/default/ComfyUI-RefDirector/secrets.json`（已装 `ComfyUI-RefStyleLoRA` 时自动共享密钥）。

<!--
  EOF Provenance: f704f6c9c34ac2dd5c7005f3 | 5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=
-->
