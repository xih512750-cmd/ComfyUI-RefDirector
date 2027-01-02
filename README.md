<!--
  ComfyUI-RefDirector Provenance Signature
  Author: 抖音 · 歳歳念知音
  Notice: 仅供学习交流，转载请注明出处
  Build-ID: f704f6c9c34ac2dd5c7005f3
  Sig-B64: 5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=
-->

# 🎬 ComfyUI-RefDirector — 高下限视觉导演 & 94 套大屏画廊工作台

> [!CAUTION]
> **⛔ 未经许可禁止商用 · 禁止二次打包与再分发** —— 版权所有 © 2026 **抖音 · 歳歳念知音**，采用 **[PolyForm Strict License 1.0.0](LICENSE)**（详情见 [NOTICE.md](NOTICE.md)）：仅限个人非商业免费学习与自用，严禁商用、严禁二次打包与改名套壳。

> 与 **[`ComfyUI-RefStyleLoRA`](https://github.com/xih512750-cmd/ComfyUI-RefStyleLoRA)（纯在线冲上限 · 四步画风识别配 LoRA）** 互为姐妹独立插件：**零硬依赖可单独安装运行，同时安装时自动免感共享同一份仓外 API Key 无需重复填写！**

[![ComfyUI](https://img.shields.io/badge/ComfyUI-%3E%3D0.3.0-blue)](https://github.com/comfyanonymous/ComfyUI)
[![License: PolyForm Strict 1.0.0](https://img.shields.io/badge/License-PolyForm%20Strict%201.0.0-red.svg)](LICENSE)
[![Zero VRAM](https://img.shields.io/badge/VRAM-0%20VRAM%20%7C%20requests%20only-brightgreen)]()

## ✨ 核心能力（v1.6.0 — 全栈 4 层单向解耦 · 数据 JSON 外置 · 94 套画廊折叠合并 · 四维广谱发散 · 3 组分镜 · ⚡ 妄想破局）
1. **🎬 在线 AI 四步发散工作台（暗夜电影工作台 · 一步步低门槛引导）**：
   - **① 画风底子（全主流 LoRA 加载器兼容 + 缩略图与内嵌权重条）**：自动同步当前 ComfyUI 画布及子图内所有已启用的 LoRA（支持 `LoraManager`、`Power Lora Loader (rgthree)`、`Krea2MultiLoraLoader`、链式原生 `LoraLoader`、`CR LoRA Stack`），自带本地封面缩略图与轻量滑块微调；
   - **② 角色锁外貌 + 🪪 角色外貌档案本**：自动识别画布/本机角色 LoRA，首次生成自动 4 级抓预览图锁死真实发色、发型、刘海、瞳色、发饰与身高年龄并永久存档（仓外 `char_profiles/`），顶部 **「🪪 档案本」** 一键复用与管理；
   - **③ 发散路线 + ⚡ 妄想风格 + 氛围参考图**：画布提示词核对与 **`🌀 同类型视觉发散`**、全新 **`⚡ 妄想风格`（4 切口：极限构图破局 / 巨物奇观狂想 / 荒诞反差剧场 / 极简高压暴击 · 高压破局思维链删水词逼出封神张力）**、**`稳健日常 / 电影反差 / 天马行空`** 反套路自由度、**`🖼️ 氛围/构图参考图`**、紧凑 2 列 Switch 开关（防 OOC + 微表情加强）；
   - **④ 3 组差异分镜 + 定向重骰 + 同系列续拍 + 一句话精修**：
     - 可选 **「🎬 一次出 3 组差异分镜（A 叙事近景 / B 动态构图 / C 氛围切片）」**，卡片秒切或 **「⚡ 3组连跑进队」**；
     - **模块级局部重骰**：锁住 80%，一键只换 **`👗 穿搭` / `😊 表情动作` / `🌤️ 场景光影` / `📐 镜头视角`**；
     - **「🎞️ 续拍同系列」**：锁死穿搭与视觉语法，自动推进景别与时间线连拍系列大片；
     - **三段彩色提示词预览（🟣 角色锁死 / 🌸 穿搭微表情 / 🌤️ 场景光影画风）** + **🧠 导演构思笔记** + **⚡ 写入并出图** + 出图后 **「💬 一句话对照最新成图精修」** + 15 步撤销。
2. **📦 底部单框折叠「离线保底工具箱」（免 API · 明确标注发散有限、上限较低）**：
   - 统一收纳 **94 套去陌生武器大屏风格画廊**（默认按同 LoRA 配方自动折叠合并为清爽合集，支持画廊内嵌展开抽屉与右侧参考图折叠切换，含收藏本地图、`.refstyle.zip` 分享包、送入导演台发散）、**136 位内置免 LoRA 角色库（含外置词库导入）** 与 **离线穿搭抽卡 / 45 套固定换装预设**，完全不干扰上方在线发散主流程。

## 📦 安装与上手
```bash
cd ComfyUI/custom_nodes
git clone https://github.com/xih512750-cmd/ComfyUI-RefDirector.git
cd ComfyUI-RefDirector
pip install -r requirements.txt
```
> 或直接下载 Release 附件 **`ComfyUI-RefDirector-v1.6.0.zip`** 解压到 `ComfyUI/custom_nodes/ComfyUI-RefDirector/`，**彻底重启 ComfyUI** 并按 `Ctrl + Shift + R` 强刷浏览器，左侧栏即出现 **「🎬 视觉导演」**。（v1.4.0 及以上老用户可直接在插件顶部横幅点击 **「⬇️ 一键更新」** 自动升级！）

📋 完整更新日志见：[CHANGELOG.md](CHANGELOG.md) ｜ 🔒 密钥仅保存在插件仓外 `ComfyUI/user/default/ComfyUI-RefDirector/secrets.json`（已装 `ComfyUI-RefStyleLoRA` 时自动共享密钥）。

<!--
  EOF Provenance: f704f6c9c34ac2dd5c7005f3 | 5oqW6Z+zIMK3IOats+ats+W/teefpemfsyB8IENvbWZ5VUktUmVmRGlyZWN0b3IgfCDku4XkvpvlrabkuaDkuqTmtYHvvIzovazovb3or7fms6jmmI7lh7rlpIQ=
-->
