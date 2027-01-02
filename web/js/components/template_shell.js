/**
 * ComfyUI-RefDirector — Sidebar Workbench HTML Shell Template (components layer)
 * Pure native ES Module (zero side effects on import).
 */

import { FRONTEND_VERSION, ICO } from "../core/store.js";

export function buildSidebarShellHtml() {
  return `
    <!-- Compact Cinema Studio Header -->
    <div class="rd-header">
      <div class="rd-title">
        <span class="rd-brand-badge">${ICO.film}</span>
        <span>视觉导演</span>
        <span class="rd-ver-tag" data-role="version-tag" data-act="check-update" title="点击检查 GitHub 最新版本">v${FRONTEND_VERSION}</span>
      </div>
      <div class="rd-btn-row" style="gap:4px;">
        <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-profile-book" title="管理已自动存档的角色外貌与身高档案">${ICO.book} 档案本</button>
        <span class="rd-pill rd-pill-slot" data-role="provider-pill" data-act="open-settings-pill" style="cursor:pointer;">检测 API...</span>
        <button type="button" class="rd-btn rd-btn-sm" data-act="settings" data-role="settings-toggle-btn">${ICO.settings} 设置</button>
      </div>
    </div>

    <!-- Auto Update Notice & 1-Click Self-Update Banner -->
    <div data-role="update-banner" class="rd-toast rd-toast-info rd-hidden" style="display:flex; align-items:center; justify-content:space-between; gap:6px; flex-wrap:wrap; border-color:rgba(139,92,246,0.5); background:rgba(91,33,182,0.18); color:#ede9fe;">
      <span data-role="update-text" style="flex:1; min-width:130px;">🆕 发现新版本</span>
      <div class="rd-btn-row" style="gap:4px; flex-wrap:nowrap;">
        <button type="button" class="rd-btn rd-btn-sm rd-btn-accent" data-act="apply-update" data-role="apply-update-btn" style="padding:2px 8px; white-space:nowrap;">⬇️ 一键更新</button>
        <a data-role="update-link" class="rd-btn rd-btn-sm rd-link" style="color:#c4b5fd; white-space:nowrap;" href="#" target="_blank" rel="noopener noreferrer">日志 ↗</a>
        <button type="button" class="rd-btn rd-btn-sm" data-act="dismiss-update" title="本次隐藏" style="padding:2px 6px;">✕</button>
      </div>
    </div>

    <!-- Character Profile Book Drawer -->
    <div class="rd-profbook-drawer rd-hidden" data-role="profile-book-drawer"></div>

    <!-- Settings Drawer (Auto-shares RefStyleLoRA API Key) -->
    <div class="rd-card rd-hidden" data-role="settings-drawer">
      <div class="rd-card-head">
        <span class="rd-card-title">⚙️ 在线视觉 API 设置</span>
        <button type="button" class="rd-btn rd-btn-sm" data-act="close-settings">收起</button>
      </div>
      <div class="rd-sec-note">
        🔒 密钥保存在仓外 <code>ComfyUI/user/default/ComfyUI-RefDirector/secrets.json</code>；如已装 <code>ComfyUI-RefStyleLoRA</code> 会自动共享同一份密钥。
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>模型服务商</label>
          <select class="rd-select" data-cfg="active_provider"></select>
        </div>
        <div class="rd-field">
          <label>思考强度（导演深度构思）</label>
          <select class="rd-select" data-cfg="thinking_mode">
            <option value="high">高度思考 · 构思最深</option>
            <option value="low">轻度思考 · 速度均衡</option>
            <option value="disabled">关闭思考 · 极速出词</option>
          </select>
        </div>
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>模型名</label>
          <input class="rd-input" data-cfg="model" placeholder="deepseek-flash" />
        </div>
        <div class="rd-field">
          <label>协议</label>
          <select class="rd-select" data-cfg="protocol">
            <option value="openai">OpenAI 兼容</option>
            <option value="ollama">Ollama 原生</option>
          </select>
        </div>
      </div>
      <div class="rd-field">
        <label>API Base URL</label>
        <input class="rd-input" data-cfg="api_base" placeholder="https://api.deepseek.com/v1" />
      </div>
      <div class="rd-field">
        <label>API Key <span data-role="vlm-key-state" style="color:#6ee7b7;"></span></label>
        <div style="display:flex; gap:6px;">
          <input type="password" class="rd-input" data-cfg="api_key" placeholder="留空保持原密钥或继续共享 RefStyle 密钥" autocomplete="new-password" />
          <button type="button" class="rd-btn rd-btn-danger rd-btn-sm" data-act="clear-vlm-key">清除</button>
        </div>
      </div>
      <div class="rd-grid2">
        <div class="rd-field">
          <label>HTTP 代理（可选）</label>
          <input class="rd-input" data-cfg="http_proxy" placeholder="留空走系统代理" />
        </div>
        <div class="rd-field">
          <label>Civitai Key <span data-role="civ-key-state" style="color:#6ee7b7;"></span></label>
          <input type="password" class="rd-input" data-cfg="civitai_api_key" placeholder="可选" autocomplete="new-password" />
        </div>
      </div>
      <div class="rd-btn-row">
        <button type="button" class="rd-btn rd-btn-accent" style="flex:1;" data-act="save-settings">💾 安全保存</button>
        <button type="button" class="rd-btn" data-act="test-api">🔌 测试连通</button>
      </div>
      <div data-role="settings-msg" class="rd-toast rd-toast-info rd-hidden"></div>
    </div>

    <!-- PRIMARY STAGE: CINEMA STUDIO 4-STEP DIVERGENCE WORKBENCH -->
    <div class="rd-workbench" data-role="main-workbench">
      <div class="rd-workbench-head">
        <div>
          <div style="font-size:12.5px; font-weight:700; color:#f8fafc;">在线 AI 发散导演台</div>
          <div style="font-size:10px; color:#94a3b8; margin-top:1px;">画布画风 → 锁外貌角色 → 创意方向 → 多分镜与精修</div>
        </div>
        <select class="rd-select" data-in="base_model" style="width:auto; padding:3px 7px; font-size:11px;" title="当前出图底模">
          <option value="krea2">Krea 2</option>
          <option value="moss">MOSS-Image</option>
          <option value="nai">NAI V4/V4.5</option>
          <option value="illustrious">Illustrious</option>
          <option value="noobai">NoobAI</option>
          <option value="pony">Pony</option>
          <option value="flux">Flux.1 D</option>
          <option value="sdxl">SDXL 1.0</option>
          <option value="zimage">Z-Image/Qwen</option>
          <option value="sd15">SD 1.5</option>
        </select>
      </div>

      <!-- Connected 4-Step Track -->
      <div class="rd-stepper" data-role="stepper">
        <button type="button" class="rd-step-pill active" data-act="goto-step" data-step="1">① 画风</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="2">② 角色</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="3">③ 发散</button>
        <button type="button" class="rd-step-pill" data-act="goto-step" data-step="4">④ 分镜出图</button>
      </div>

      <!-- STEP 1: STYLE BASE FROM CANVAS -->
      <div class="rd-step-block active" data-role="step-card-1">
        <div class="rd-step-summary" data-act="goto-step" data-step="1">
          <span class="rd-step-summary-txt" data-role="step1-summary"><b>① 画风底子</b> · 读取画布 LoRA</span>
          <span class="rd-pill rd-pill-slot" data-role="step1-badge">进行中</span>
        </div>
        <div data-role="step1-body" style="display:flex; flex-direction:column; gap:7px;">
          <div class="rd-sec-label">
            <span>勾选作为画风基底的 LoRA（可直接微调权重）</span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="scan-canvas-loras" style="white-space:nowrap;">🔄 同步画布</button>
          </div>
          <div data-role="canvas-style-list" style="display:flex; flex-direction:column; gap:5px;"></div>
          <div data-role="gallery-card-banner" class="rd-hidden" style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:rgba(14,165,233,0.12); border:1px solid rgba(56,189,248,0.38); border-radius:7px; padding:5px 8px; font-size:11px; color:#bae6fd;">
            <span data-role="gallery-card-banner-text"></span>
            <button type="button" class="rd-btn rd-btn-sm" data-act="clear-gallery-card" style="padding:1px 6px;">✕</button>
          </div>
          <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="padding:7px 10px;" data-act="confirm-step-1">确认画风底子，选角色 →</button>
        </div>
      </div>

      <!-- STEP 2: CHARACTER & AUTO VISUAL GROUNDING -->
      <div class="rd-step-block" data-role="step-card-2">
        <div class="rd-step-summary" data-act="goto-step" data-step="2">
          <span class="rd-step-summary-txt" data-role="step2-summary"><b>② 角色</b> · 自动识别画布或本机角色</span>
          <span class="rd-pill rd-pill-slot" data-role="step2-badge">待选</span>
        </div>
        <div data-role="step2-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:7px;">
          <div data-role="step2-selected-box" class="rd-hidden"></div>

          <div data-role="step2-picker-wrap" style="display:flex; flex-direction:column; gap:6px;">
            <div style="font-size:10.5px; color:#94a3b8;" data-role="step2-picker-hint">画布暂未挂角色 LoRA，请从本机库挑选或搜角色名：</div>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-char-tab" data-ctab="local">📂 本机 LoRA 库</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-char-tab" data-ctab="search">🔍 输入角色名搜索</button>
            </div>

            <div data-role="char-tab-local" style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px;">
                <input class="rd-input" data-in="local_char_filter" placeholder="搜本机角色文件名（如：Robin / Furina / 胡桃）" />
                <button type="button" class="rd-btn rd-btn-sm" data-act="refresh-local-char-loras" title="重新扫描本机 models/loras/">🔄</button>
              </div>
              <label class="rd-check-row" style="font-size:10.5px; color:#94a3b8;">
                <input type="checkbox" data-in="local_char_show_all" />
                <span>显示全部本地 LoRA（角色未放「角色」目录时勾选）</span>
              </label>
              <div class="rd-local-list" data-role="local-char-list">
                <div style="color:#64748b; font-size:11px; padding:6px;">正在读取本机角色 LoRA...</div>
              </div>
            </div>

            <div data-role="char-tab-search" class="rd-hidden" style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px;">
                <input class="rd-input" data-in="char_search_query" placeholder="输入任意角色名（如：胡桃 / 流萤 / 守岸人）" />
                <button type="button" class="rd-btn rd-btn-sm" data-act="run-char-search" style="white-space:nowrap;">🔍 搜角色</button>
              </div>
              <div data-role="char-search-result" style="display:flex; flex-direction:column; gap:5px;"></div>
            </div>
          </div>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="flex:1; padding:7px 10px;" data-act="confirm-step-2">确认角色，定发散方向 →</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="skip-step-2" title="不固定特定角色，由 AI 自由发挥原创人物">不指定角色</button>
          </div>
        </div>
      </div>

      <!-- STEP 3: DIRECTION + CREATIVITY + MOOD REF + SWITCHES -->
      <div class="rd-step-block" data-role="step-card-3">
        <div class="rd-step-summary" data-act="goto-step" data-step="3">
          <span class="rd-step-summary-txt" data-role="step3-summary"><b>③ 发散方向</b> · 穿搭、方向与氛围参考</span>
          <span class="rd-pill rd-pill-slot" data-role="step3-badge">待选</span>
        </div>
        <div data-role="step3-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:8px;">
          <div data-role="canvas-prompt-check-card"></div>

          <div style="display:flex; flex-direction:column; gap:5px;">
            <div class="rd-sec-label"><span>服装策略 & 脑洞跨度</span></div>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-break-outfit" data-break="1">✨ 打破原皮换新穿搭</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-break-outfit" data-break="0">👗 保留原皮服装</button>
            </div>
            <label class="rd-check-row rd-hidden" data-role="auto-lower-char-wrap" style="font-size:10px; color:#fde68a;">
              <input type="checkbox" data-in="auto_lower_char_weight" checked />
              <span>打破原皮时自动将角色权重收敛到 0.72（防拉回原设服装）</span>
            </label>
            <div class="rd-tier-group" style="display:flex;">
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-creativity" data-crea="grounded" title="克制自然，贴近真实日常质感">稳健日常</button>
              <button type="button" class="rd-tier-btn active" style="flex:1; text-align:center;" data-act="set-creativity" data-crea="cinematic" title="强电影反差感 + 自动驱离咖啡馆捧杯等高频套路词">电影反差 · 推荐</button>
              <button type="button" class="rd-tier-btn" style="flex:1; text-align:center;" data-act="set-creativity" data-crea="wild" title="大透视张力、高概念视觉构图与大胆光影">天马行空</button>
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:5px;">
            <div class="rd-sec-label"><span>发散方向</span></div>
            <button type="button" class="rd-dir-btn rd-dir-btn-custom" data-act="set-direction" data-dir="custom">
              <b>${ICO.pen} 自定义发散方向（最高上限）</b>
              <span>不受任何模板束缚，直接写你想拍的脑洞、服装或故事瞬间</span>
            </button>
            <textarea class="rd-textarea rd-hidden" data-in="custom_direction" style="min-height:58px; font-size:11px;" placeholder="例：雨夜便利店屋檐下躲雨，手里捧着刚买的热关东煮，回头朝镜头俏皮一笑..."></textarea>

            <button type="button" class="rd-dir-btn rd-dir-btn-samevibe" data-act="set-direction" data-dir="same_vibe_diverge" data-role="same-vibe-dir-btn">
              <b>${ICO.orbit} 同类型视觉发散（保构成美学 · 非 1:1 复刻）</b>
              <span data-role="same-vibe-dir-sub">沿用上方确认后的画布视觉语法，按角色世界观转译符号并重构新构图</span>
            </button>

            <button type="button" class="rd-dir-btn rd-dir-btn-delusion" data-act="set-direction" data-dir="delusion">
              <b>${ICO.bolt} 妄想风格（极限夸张 · 破局思维链）</b>
              <span>把构图与脑洞目标往大了吹，删掉平庸水词，锁死外貌底线逼出封神级张力</span>
            </button>
            <div data-role="delusion-flavor-wrap" class="rd-chip-bar rd-hidden" style="margin:0;"></div>

            <div class="rd-dir-grid">
              <button type="button" class="rd-dir-btn active" data-act="set-direction" data-dir="daily_candid">
                <b>${ICO.camera} 日常抓拍</b>
                <span>街角/书店/天台自然瞬间</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="date_warm">
                <b>${ICO.heart} 温柔约会</b>
                <span>心动光影与甜美眼神互动</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="theme_shoot">
                <b>${ICO.layers} 主题大片</b>
                <span>古风/校园/甜酷/礼服/赛博</span>
              </button>
              <button type="button" class="rd-dir-btn" data-act="set-direction" data-dir="polish_only">
                <b>${ICO.spark} 保留提神态</b>
                <span>保原氛围，专注升级微表情</span>
              </button>
            </div>

            <div data-role="theme-chips-wrap" class="rd-chip-bar rd-hidden" style="margin:1px 0 0;"></div>
          </div>

          <div style="display:flex; flex-direction:column; gap:4px;">
            <div class="rd-mood-drop" data-role="mood-ref-drop" data-act="pick-mood-ref-img" title="点击选择、拖入或按 Ctrl+V 粘贴任意电影构图/光影/穿搭参考图（自动剥离原人物）">
              <div style="display:flex; align-items:center; gap:7px; min-width:0; flex:1;" data-role="mood-ref-inner">
                <span style="color:#38bdf8;">${ICO.image}</span>
                <div style="min-width:0;">
                  <div style="font-size:11px; color:#e2e8f0; font-weight:600;">氛围 / 构图参考图（选填 · 支持拖入或 Ctrl+V）</div>
                  <div style="font-size:9.8px; color:#94a3b8;">自动剥离原人物，仅吸取光影、镜头构图与情绪氛围来发散当前角色</div>
                </div>
              </div>
              <button type="button" class="rd-btn rd-btn-sm rd-hidden" data-role="mood-ref-clear" data-act="clear-mood-ref-img" style="padding:1px 6px; font-size:10px;">✕</button>
              <input type="file" accept="image/*" data-role="mood-ref-input" class="rd-hidden" />
            </div>
          </div>

          <div style="display:flex; align-items:center; gap:6px;">
            <label style="font-size:10.5px; color:#94a3b8; white-space:nowrap;">光影气氛</label>
            <select class="rd-select" data-in="dir_mood" style="flex:1; padding:4px 6px; font-size:11px;">
              <option value="auto">🧠 跟着角色性格自动配光（防 OOC · 推荐）</option>
              <option value="bright_energetic">☀️ 明亮元气 · 阳光高饱和</option>
              <option value="gentle_healing">🌸 温柔治愈 · 午后暖光</option>
              <option value="lazy_cozy">☕ 慵懒松弛 · 日常胶片</option>
              <option value="cinematic_cool">🎬 电影质感 · 戏剧光影</option>
              <option value="follow_ref">🎨 顺着画风/参考图气氛走</option>
            </select>
          </div>

          <div class="rd-switch-grid">
            <div class="rd-switch-card on" data-role="lore-switch-card" data-act="toggle-lore-switch" title="开启后会先核对角色真实身高年龄与性格，不给幼态角色塞违和成人服饰；关闭可自由跨界 AU（仍死锁外貌与身高）">
              <div class="rd-switch-meta">
                <b>防 OOC 人设校准</b>
                <span>核对身高与性格</span>
              </div>
              <span class="rd-switch-pill"></span>
            </div>
            <div class="rd-switch-card" data-role="expr-switch-card" data-act="toggle-expr-switch" title="增强微表情生动度并可选挂载 Better Expression LoRA">
              <div class="rd-switch-meta">
                <b>微表情加强</b>
                <span>生动眼神与侧面</span>
              </div>
              <span class="rd-switch-pill"></span>
            </div>
          </div>
          <div data-role="expr-lora-status-box" class="rd-hidden" style="background:rgba(9,13,24,0.72); border:1px solid var(--rd-hairline); border-radius:7px; padding:6px 8px; font-size:10.5px; color:#94a3b8; line-height:1.45;"></div>

          <input class="rd-input" data-in="extra_idea" style="font-size:11px;" placeholder="补充细节（选填）：如「手里端着热拿铁」「稍微有点不好意思」" />

          <button type="button" class="rd-btn rd-btn-primary rd-btn-sm" style="padding:8px 10px;" data-act="confirm-step-3">下一步：生成分镜与写入画布 →</button>
        </div>
      </div>

      <!-- STEP 4: STORYBOARD 3X + BLOCK REROLL + SERIES + QUICK REFINE -->
      <div class="rd-step-block" data-role="step-card-4">
        <div class="rd-step-summary" data-act="goto-step" data-step="4">
          <span class="rd-step-summary-txt" data-role="step4-summary"><b>④ 分镜生成 & 出图</b></span>
          <span class="rd-pill rd-pill-slot" data-role="step4-badge">待生成</span>
        </div>
        <div data-role="step4-body" class="rd-hidden" style="display:flex; flex-direction:column; gap:7px;">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px; background:rgba(8,12,22,0.75); border:1px solid var(--rd-hairline); border-radius:7px; padding:5px 7px; font-size:10.5px;">
            <span data-role="workflow-ar-badge" style="color:#a5b4fc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; flex:1;">📐 正在识别画布比例...</span>
            <button type="button" class="rd-btn rd-btn-sm" data-role="storyboard-3x-btn" data-act="toggle-storyboard-3x" style="padding:2px 7px; font-size:10px;" title="一次看图并行输出 A 叙事近景 / B 动态构图 / C 氛围切片 3 组差异分镜，省图 Token">🎬 3组分镜：关</button>
            <button type="button" class="rd-btn rd-btn-sm" style="padding:2px 5px; font-size:10px;" data-act="refresh-workflow-ar" title="重读画布宽高">🔄</button>
          </div>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-primary" style="flex:1.45; padding:8px 10px;" data-act="run-director-generate" data-role="director-run-btn">✨ 生成发散提示词</button>
            <button type="button" class="rd-btn" style="flex:0.75; padding:8px 6px; border-color:rgba(167,139,250,0.45); color:#e9d5ff;" data-act="run-director-reroll" data-role="director-reroll-btn" title="避开刚生成过的场景，换一个全新脑洞">🎲 换脑洞</button>
            <button type="button" class="rd-btn" style="flex:0.8; padding:8px 6px; border-color:rgba(56,189,248,0.45); color:#bae6fd;" data-act="run-series-next" data-role="series-next-btn" disabled title="锁住本次穿搭与视觉语法，续拍同系列下一镜头景别">🎞️ 续拍</button>
          </div>

          <div data-role="progress-stage" class="rd-progress-stage rd-hidden">
            <span class="rd-progress-dot"></span>
            <span data-role="progress-stage-text">正在核对外貌与画风底子...</span>
          </div>

          <div data-role="storyboard-bar" class="rd-hidden" style="display:flex; flex-direction:column; gap:5px;"></div>

          <div data-role="dir-story-brief" class="rd-dir-brief rd-hidden"></div>

          <div data-role="lora-audit-bar" class="rd-audit-bar rd-hidden"></div>

          <div data-role="reroll-part-bar" class="rd-reroll-bar rd-hidden">
            <span style="font-size:10px; color:#94a3b8; font-weight:600;">局部重骰:</span>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="outfit">👗 换穿搭</button>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="expression_pose">😊 换表情动作</button>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="scene_lighting">🌤️ 换场景光影</button>
            <button type="button" class="rd-reroll-chip" data-act="reroll-part" data-part="camera_angle">📐 换镜头</button>
          </div>

          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" data-role="prompt-view-toggle" data-act="toggle-prompt-view" style="padding:2px 7px; font-size:10px;">🎨 结构色块</button>
              <select class="rd-select" data-pw="style_mode" style="width:auto; padding:2px 5px; font-size:10px;">
                <option value="natural_en">自然英文</option>
                <option value="natural_zh">中文描述</option>
                <option value="moss_tags">MOSS 标签</option>
                <option value="nai_artist">NAI 标签</option>
                <option value="danbooru_tags">Danbooru标签</option>
              </select>
            </div>
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" style="padding:2px 6px; font-size:10px;" data-act="pw-read-canvas">📥 读画布</button>
              <button type="button" class="rd-btn rd-btn-sm" style="padding:2px 6px; font-size:10px;" data-act="pw-copy">复制</button>
            </div>
          </div>

          <div data-role="prompt-blocks-view" class="rd-blocks-view rd-hidden"></div>

          <textarea class="rd-textarea" data-pw="editor" placeholder="点上方「✨ 生成发散提示词」后，这里会自动填好纯净、带生动微表情与视觉层次的提示词..."></textarea>

          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-accent" style="flex:1.1;" data-act="apply-all">🚀 写入画布</button>
            <button type="button" class="rd-btn rd-btn-queue" style="flex:1;" data-act="apply-and-queue" title="写入 LoRA 与提示词并立即提交 ComfyUI 出图">⚡ 写入并出图</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="undo-canvas-write" data-role="undo-btn" disabled title="撤销上次写入">↩</button>
            <button type="button" class="rd-btn rd-btn-sm" data-act="toggle-history" data-role="history-btn">📜 历史</button>
          </div>
          <div data-role="history-drawer" class="rd-history-drawer rd-hidden"></div>

          <div class="rd-refine-bar" data-role="quick-refine-box">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
              <span style="font-size:10.5px; font-weight:600; color:#cbd5e1;">💬 出图后一句话精修（不重跑 4 步）</span>
              <label class="rd-check-row" style="font-size:10px; color:#7dd3fc;">
                <input type="checkbox" data-in="refine_with_output" checked />
                <span>📸 看最新成图</span>
              </label>
            </div>
            <div style="display:flex; gap:5px;">
              <input class="rd-input" data-in="quick_refine_input" style="font-size:11px; padding:4px 7px;" placeholder="如：头发飘动感加大、眼神看向镜头、背景再冷暗一点..." />
              <button type="button" class="rd-btn rd-btn-sm" style="white-space:nowrap; border-color:rgba(56,189,248,0.45); color:#bae6fd;" data-act="run-quick-refine" data-role="quick-refine-btn">✨ 精修</button>
            </div>
          </div>
        </div>
      </div>

      <div data-role="main-msg" class="rd-toast rd-toast-info rd-hidden"></div>
      <div data-role="token-bar" class="rd-token-bar rd-hidden"></div>
    </div>

    <!-- BOTTOM COLLAPSED BOX: OFFLINE FLOOR TOOLBOX -->
    <details class="rd-details rd-offline-box" data-role="offline-toolbox">
      <summary style="color:#94a3b8; font-size:11px;">📦 离线保底工具箱（免 API · 94 画廊 / 136 内置角色 / 固定换装 · 备注：发散有限）</summary>
      <div style="display:flex; flex-direction:column; gap:9px; margin-top:8px;">
        <div style="font-size:10.5px; color:#94a3b8; background:rgba(8,11,19,0.72); border:1px solid var(--rd-hairline); border-radius:6px; padding:5px 7px; line-height:1.4;">
          ℹ️ <b>离线版本说明</b>：未接 API 时可用这里保底出图（94 套画廊 + 136 个内置角色 + 离线穿搭），受限于固定词库<b>创意上限较低</b>；高上限原创大片请使用上方在线导演台。
        </div>

        <div style="display:flex; flex-direction:column; gap:5px; padding-bottom:7px; border-bottom:1px solid var(--rd-hairline);">
          <div style="font-size:11.5px; font-weight:700; color:#7dd3fc;">🏛️ 离线 94 套风格画廊（0 API 直接套用）</div>
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-sm" style="flex:1; border-color:rgba(56,189,248,0.4); color:#bae6fd;" data-act="open-gallery" data-role="gallery-btn">🏛️ 打开 94 套大屏画廊</button>
            <button type="button" class="rd-btn rd-btn-sm" style="border-color:rgba(52,211,153,0.4); color:#a7f3d0;" data-act="open-gallery-chars">🎭 大屏挑内置角色</button>
          </div>
        </div>

        <div style="display:flex; flex-direction:column; gap:5px; padding-bottom:7px; border-bottom:1px solid var(--rd-hairline);">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:5px;">
            <span style="font-size:11.5px; font-weight:700; color:#f9a8d4;" data-role="offline-char-title">🎭 离线 136 位内置角色（免 LoRA）</span>
            <div class="rd-btn-row" style="gap:4px;">
              <button type="button" class="rd-btn rd-btn-sm" data-act="extlib-import-btn" style="font-size:10px;">📥 导入词库</button>
              <input type="file" accept=".json,.csv" data-role="extlib-file-input" class="rd-hidden" />
            </div>
          </div>
          <div class="rd-chip-bar" data-role="builtin-fidelity-bar"></div>
          <input class="rd-input" data-in="builtin_char_filter" style="font-size:11px;" placeholder="筛选 136 位内置角色（如：芙宁娜 / 胡桃 / 知更鸟 / 初音）" />
          <div class="rd-chip-bar" data-role="builtin-franchise-bar"></div>
          <div class="rd-char-grid" data-role="builtin-char-grid"></div>
        </div>

        <div style="display:flex; flex-direction:column; gap:5px;">
          <div style="font-size:11.5px; font-weight:700; color:#f472b6;">👗 离线换装预设 & 离线组合抽卡（免 API）</div>
          <div class="rd-chip-bar" data-role="vibe-theme-bar" style="margin:0;"></div>
          <div class="rd-btn-row" style="gap:5px;">
            <button type="button" class="rd-btn rd-btn-sm" style="flex:1; border-color:rgba(244,114,182,0.45); color:#fbcfe8;" data-act="offline-outfit-draw">🎲 离线随机抽一套穿搭</button>
          </div>
          <div data-role="offline-outfit-result" class="rd-hidden" style="background:rgba(23,17,34,0.85); border:1px solid rgba(244,114,182,0.38); border-radius:6px; padding:6px; font-size:10.5px; display:flex; flex-direction:column; gap:4px;"></div>
          <div style="display:flex; align-items:center; gap:5px;">
            <select class="rd-select" data-in="outfit_preset_select" style="flex:1; padding:3px 6px; font-size:11px;">
              <option value="">从 45 套固定换装预设挑选...</option>
            </select>
            <button type="button" class="rd-btn rd-btn-sm" data-act="apply-offline-preset">套用</button>
          </div>
        </div>
      </div>
    </details>
  `;
}
