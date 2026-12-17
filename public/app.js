/**
 * Macro Arena · 五维交易员圆桌历史复盘实验室（纯原生 JS + SVG，零外部依赖）
 * 兼容本地 server.js 模式与 GitHub Pages 纯静态模式（window.MACRO_ARENA_STATIC_ENGINE）
 */
(function () {
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const STATIC_ENGINE = window.MACRO_ARENA_STATIC_ENGINE || null;

  const DIR_LABELS = {
    up: '看涨 ▲',
    down: '看跌 ▼',
    chop: '观望 ●'
  };

  const CHART_MODES = [
    { id: 'net', label: 'COT 净多热区' },
    { id: 'split', label: '多空拆解' },
    { id: 'counterparty', label: 'OI & 对手盘' },
    { id: 'tech', label: 'RSI & 波动率' },
    { id: 'macro', label: '跨资产 DXY/VIX' },
    { id: 'plumbing', label: '💧 货币管道 (H.4.1/真实利率)' }
  ];

  const LOGIC_TAGS = [
    'COT 极值 / 洗盘',
    '多空拆解背离',
    'OI 放量 / 去杠杆',
    'CTA 均线 / 通道',
    '美元 / 美债 / VIX 宏观',
    '美联储管道 / 真实利率',
    '交易台反包 / RSI 证伪',
    '矿商 / Swap 暗池异动',
    '直觉盘感'
  ];

  const INVALIDATION_CHIPS = [
    '收盘跌破/站回 13W 均线',
    'DXY 四周反向突破 ±1.5%',
    '10Y TIPS 真实利率反向跳变 20bp',
    'SOFR-IORB 飙破 +10bp',
    'COT 基金净多反向连续减仓'
  ];

  const app = {
    view: 'blind',
    analystId: 'ole-hansen',
    showMaOverlay: true,
    bootstrap: null,
    toastTimer: null,

    blind: {
      assetFilter: 'all',
      regimeFilter: 'all',
      chartMode: 'net',
      hoverIdx: null,
      seenKeys: [],
      currentCase: null,
      spotlightDiag: null,
      spotlightId: null,
      userPick: null,
      logicTags: [],
      invalidation: '',
      note: '',
      revealed: null,
      showPacketPreview: false,
      loading: false
    },

    timeline: {
      assetId: 'copper',
      cache: {},
      anchorIdx: null,
      maskFuture: false,
      chartMode: 'net',
      hoverIdx: null,
      diagnosis: null,
      council: null,
      spotlightId: null,
      momentFilter: 'all',
      playTimer: null,
      reqToken: 0
    },

    live: {
      assetId: 'copper',
      data: null,
      chartMode: 'net',
      hoverIdx: null,
      spotlightDiag: null,
      spotlightId: null,
      pickedOpt: null,
      logicTags: [],
      invalidation: '',
      note: ''
    },

    journal: {
      filter: 'all',
      inspectAnalystId: 'ole-hansen',
      data: null
    }
  };

  // ---------- Utilities ----------
  function fmtNum(n, sign = false) {
    if (n === null || n === undefined || Number.isNaN(n)) return '—';
    const s = Math.abs(Math.round(n)).toLocaleString('en-US');
    if (n > 0) return sign ? `+${s}` : s;
    if (n < 0) return `-${s}`;
    return '0';
  }

  function fmtPrice(p, digits = 2) {
    if (p === null || p === undefined) return '—';
    return `$${Number(p).toFixed(digits)}`;
  }

  function fmtPct(v) {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return '—';
    const n = Number(v);
    return `${n > 0 ? '+' : ''}${n}%`;
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function copyTextSafe(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function downloadTextFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function appendInvalidationChip(currentVal, chipText) {
    const cur = String(currentVal || '').trim();
    if (!cur) return chipText;
    if (cur.includes(chipText)) return cur;
    return `${cur.replace(/[；;，,。.\s]+$/, '')}；${chipText}`;
  }

  function buildLogicPickerHtml(selectedTags, disabled, className) {
    const selSet = new Set(selectedTags || []);
    return `
      <div class="stack" style="gap:6px;">
        <div class="row-between text-xs">
          <span class="text-muted">押注核心逻辑（可选，多选标签，便于复盘统计个人哪类逻辑胜率最高）</span>
          ${selSet.size > 0 ? `<span class="text-primary font-bold">已选 ${selSet.size} 项</span>` : ''}
        </div>
        <div class="logic-chips">
          ${LOGIC_TAGS.map(tag => `
            <button type="button" class="logic-chip ${className} ${selSet.has(tag) ? 'selected' : ''}" data-ltag="${escapeHtml(tag)}" ${disabled ? 'disabled' : ''}>
              ${selSet.has(tag) ? '✓ ' : '+ '}${escapeHtml(tag)}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function buildInvalidationBoxHtml({ boxId, inputId, statusId, hintId, chipClass, value, disabled, lockedHint }) {
    const cleanLen = String(value || '').trim().length;
    const unlocked = cleanLen >= 6;
    return `
      <div id="${boxId}" class="invalidation-box ${unlocked ? 'unlocked' : ''}">
        <div class="row-between text-xs">
          <strong class="${unlocked ? 'text-success' : 'text-warning'}">🚨 改判 / 证伪条件（Anti-Lazy Guard · 必填 ≥ 6 字）</strong>
          <span id="${statusId}" class="font-bold tabular ${unlocked ? 'text-success' : 'text-warning'}">
            ${unlocked ? `✓ 已解锁 (${cleanLen}字)` : `需 ≥6 字 (${cleanLen}/6)`}
          </span>
        </div>
        ${!disabled ? `
          <div class="logic-chips">
            ${INVALIDATION_CHIPS.map(chip => `
              <button type="button" class="invalidation-chip ${chipClass}" data-ichip="${escapeHtml(chip)}">
                + ${escapeHtml(chip)}
              </button>
            `).join('')}
          </div>
        ` : ''}
        <input
          id="${inputId}"
          class="input"
          placeholder="什么信号会推翻我的判断？改判/证伪条件，至少 6 字..."
          value="${escapeHtml(value || '')}"
          ${disabled ? 'disabled' : ''}
        />
        <div id="${hintId}" class="text-xs ${unlocked ? 'text-success' : 'text-warning'}">
          ${unlocked ? '✅ 已满足可观测证伪门槛，可继续操作' : escapeHtml(lockedHint)}
        </div>
      </div>
    `;
  }

  function formatCompactRowsTable(rows, digits) {
    const header = '| 日期 | 收盘价 | 周涨跌 | 净多(52W%) | 多头周变 | 空头周变 | OI周变 | DXY | VIX | 净流动性 | 10Y真实利率 | SOFR-IORB |';
    const sep = '|---|---|---|---|---|---|---|---|---|---|---|---|';
    const body = rows.map(r => {
      const m = r.macro || {};
      const pl = r.plumbing || {};
      return `| ${r.d} | $${Number(r.p).toFixed(digits)} | ${r.dp >= 0 ? '+' : ''}${r.dp}% | ${fmtNum(r.mn)} (${r.pct}%) | ${fmtNum(r.dml, true)} | ${fmtNum(r.dms, true)} | ${fmtNum(r.doi, true)} | ${m.dxy ?? '—'} | ${m.vix ?? '—'} | $${pl.netLiqT ?? '—'}T | ${pl.real10y ?? '—'}% | ${pl.sofrIorbBps !== undefined ? `${pl.sofrIorbBps >= 0 ? '+' : ''}${pl.sofrIorbBps}bp` : '—'} |`;
    });
    return [header, sep, ...body].join('\n');
  }

  function buildReviewPacket({ modeLabel, assetMeta, preRows, postRows = [], council, userPick = null, userPickLabel = null, logicTags = [], invalidation = '', note = '', outcome = null }) {
    const anchor = preRows[preRows.length - 1];
    const m = anchor.macro || {};
    const pl = anchor.plumbing || {};
    const digits = assetMeta.digits ?? 2;
    const preTail = preRows.slice(Math.max(0, preRows.length - 6));

    const lines = [
      `# Macro Arena 复盘包 | ${assetMeta.name} @ ${anchor.d}（${modeLabel}）`,
      '',
      '## 1. 锚点盘面快照',
      `- 价格：$${Number(anchor.p).toFixed(digits)}（当周 ${anchor.dp >= 0 ? '+' : ''}${anchor.dp}%，近4周 ${anchor.dp4 >= 0 ? '+' : ''}${anchor.dp4 ?? 0}%，近13周 ${anchor.dp13 >= 0 ? '+' : ''}${anchor.dp13 ?? 0}%）`,
      `- CFTC COT：基金净多 ${fmtNum(anchor.mn)} 手（52周 ${anchor.pct}% 分位；多 ${fmtNum(anchor.ml)} [${fmtNum(anchor.dml, true)}] / 空 ${fmtNum(anchor.ms)} [${fmtNum(anchor.dms, true)}]）｜总持仓 OI ${fmtNum(anchor.oi)}（周变 ${fmtNum(anchor.doi, true)}）｜矿商净仓 ${fmtNum(anchor.pm)}｜Swap 净仓 ${fmtNum(anchor.sw)}`,
      `- 技术与波动率：4W均线 $${Number(anchor.ma4 ?? anchor.p).toFixed(digits)} / 13W均线 $${Number(anchor.ma13 ?? anchor.p).toFixed(digits)} / 26W均线 $${Number(anchor.ma26 ?? anchor.p).toFixed(digits)}｜14周 RSI ${anchor.rsi14 ?? '—'}｜12周年化波动率 ${anchor.vol12 ?? '—'}%`,
      `- 跨资产宏观：DXY ${m.dxy ?? '—'}（4周 ${m.dxy4w >= 0 ? '+' : ''}${m.dxy4w ?? 0}%）｜10Y 美债 ${m.ust10y ?? '—'}%（4周 ${m.ust10y4wBps >= 0 ? '+' : ''}${m.ust10y4wBps ?? 0}bps）｜SPX 4周 ${m.spx4w >= 0 ? '+' : ''}${m.spx4w ?? 0}%｜VIX ${m.vix ?? '—'}｜铜金比4周 ${m.cuAu4w >= 0 ? '+' : ''}${m.cuAu4w ?? 0}%`,
      `- 联储货币管道 (H.4.1/TIPS/SOFR)：净流动性 $${pl.netLiqT ?? '—'}T（13周 ${pl.netLiq13wB >= 0 ? '+' : ''}${pl.netLiq13wB ?? 0}B）｜银行准备金 $${pl.reservesT ?? '—'}T（4周 ${pl.reserves4wB >= 0 ? '+' : ''}${pl.reserves4wB ?? 0}B）｜TGA $${pl.tgaB ?? '—'}B｜ON RRP $${pl.rrpB ?? '—'}B｜10Y TIPS 真实利率 ${pl.real10y ?? '—'}%（4周 ${pl.real10y4wBps >= 0 ? '+' : ''}${pl.real10y4wBps ?? 0}bps）｜SOFR−IORB ${pl.sofrIorbBps >= 0 ? '+' : ''}${pl.sofrIorbBps ?? 0}bps（近月峰值 ${pl.sofrPeak4wBps >= 0 ? '+' : ''}${pl.sofrPeak4wBps ?? 0}bps）`
    ];

    if (userPick || (logicTags && logicTags.length) || invalidation || note) {
      lines.push('', '## 2. 我的当时押注、逻辑与改判条件');
      if (userPick) lines.push(`- 我的押注：${userPickLabel || DIR_LABELS[userPick] || userPick}`);
      lines.push(`- 我勾选的逻辑标签：${(logicTags && logicTags.length) ? logicTags.join('、') : '未勾选'}`);
      if (invalidation) lines.push(`- 我的改判/证伪条件：${invalidation}`);
      if (note) lines.push(`- 我的补充思考：${note}`);
    }

    if (outcome) {
      const winners = (outcome.councilResults || []).filter(x => x.won).map(x => `${x.analystName}(${DIR_LABELS[x.expectedDir]})`);
      const losers = (outcome.councilResults || []).filter(x => !x.won).map(x => `${x.analystName}(${DIR_LABELS[x.expectedDir]})`);
      lines.push(
        '',
        '## 3. 现实开奖结果与期内路径体检',
        `- 4周后 (${outcome.date4w})：$${Number(outcome.price4w).toFixed(digits)}（${outcome.fwd4Pct >= 0 ? '+' : ''}${outcome.fwd4Pct}%）｜6周累计：${outcome.fwd6Pct >= 0 ? '+' : ''}${outcome.fwd6Pct}%｜实测方向：${DIR_LABELS[outcome.actualDir]}（阈值 ±${outcome.thresholdPct}%）`,
        `- 你的裁决：${outcome.userWon ? '✅ 命中' : '❌ 未中（复盘学习）'}｜后 4 周基金净多头变化：${fmtNum(outcome.netChange4w, true)} 手`
      );
      if (outcome.userMaePct !== undefined) {
        lines.push(`- 期内路径体检 (1–4周)：MAE ${fmtPct(outcome.userMaePct)} / MFE ${fmtPct(outcome.userMfePct)}（1–4周极值区间 ${fmtPct(outcome.min4wPct)} ~ ${fmtPct(outcome.max4wPct)}）`);
      }
      if (outcome.pathWarning) {
        lines.push(`- 路径预警：${outcome.pathWarning}`);
      }
      lines.push(
        `- 圆桌命中：${winners.length ? winners.join(' / ') : '无'}`,
        `- 圆桌被打脸：${losers.length ? losers.join(' / ') : '无'}`
      );
    }

    if (council && council.members) {
      lines.push('', `## ${outcome ? '4' : '3'}. 五位 MacroVoices 高手当时圆桌判词（无前瞻）`);
      lines.push(`- 圆桌共识状态：${council.stateLabel}`);
      for (const cm of council.members) {
        lines.push(`- **${cm.analystName}** [${DIR_LABELS[cm.expectedDir]} · ${cm.regimeLabel}]：${cm.verdict}`);
      }
    }

    lines.push('', '## 锚点前 6 周盘面与筹码演变', formatCompactRowsTable(preTail, digits));

    if (postRows && postRows.length > 0) {
      lines.push('', '## 锚点后 6 周真实走势（开奖明细）', formatCompactRowsTable(postRows, digits));
    }

    lines.push(
      '',
      '---',
      '请结合这一真实历史时期的宏观背景、货币流动性管道与商品供需基本面，按 **Astra 四维错因审计框架** 帮我深度复盘：',
      '1. 现实世界到底发生了什么核心宏观/政策/供需事件主导走势与中途最大回撤（MAE）？',
      '2. 按四类错因拆解我当时的判断与改判条件：**信息不足 / 机制理解错误 / 概率判断错误 / 执行与路径管理问题**？',
      '3. 五位高手里谁赢在了核心约束，谁输在了框架盲区？'
    );

    return lines.join('\n');
  }

  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(app.toastTimer);
    app.toastTimer = setTimeout(() => el.classList.add('hidden'), 2900);
  }

  async function apiGet(url) {
    if (STATIC_ENGINE) return STATIC_ENGINE.handle('GET', url);
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function apiPost(url, body) {
    if (STATIC_ENGINE) return STATIC_ENGINE.handle('POST', url, body || {});
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function apiDelete(url) {
    if (STATIC_ENGINE) return STATIC_ENGINE.handle('DELETE', url);
    const res = await fetch(url, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  function getRegimeOptionsForAnalyst(analystId) {
    const stats = app.bootstrap?.regimeStatsByAnalyst?.[analystId];
    const list = [{ id: 'all', label: '全部经典分型' }];
    if (stats && stats.byRegime) {
      for (const r of stats.byRegime) {
        list.push({ id: r.regimeId, label: `${r.regimeLabel} (${r.count})` });
      }
    }
    return list;
  }

  function defaultChartModeForAnalyst(analystId) {
    if (analystId === 'joseph-wang') return 'plumbing';
    if (analystId === 'darius-dale') return 'macro';
    if (analystId === 'cta-trend' || analystId === 'tony-greer') return 'tech';
    return 'net';
  }

  // ---------- Shared UI Builders ----------
  function buildKpiHtml(a, assetMeta, isMasked) {
    const dpCol = a.dp >= 0 ? 'text-success' : 'text-error';
    const dp4Col = (a.dp4 ?? 0) >= 0 ? 'text-success' : 'text-error';
    const pctCol = a.pct >= 85 ? 'var(--error)' : (a.pct <= 15 ? 'var(--success)' : 'var(--warning)');
    const dmlCol = a.dml >= 0 ? 'text-success' : 'text-error';
    const dmsCol = a.dms > 0 ? 'text-error' : 'text-success';
    const m = a.macro || {};
    const pl = a.plumbing || {};

    return `
      <div class="kpi-grid">
        <div class="card kpi-card">
          <div class="text-xs text-muted">锚点收盘价 (${escapeHtml(assetMeta.unit)})</div>
          <div class="row-between" style="margin-top:4px;">
            <span class="tabular font-bold kpi-val">${fmtPrice(a.p, assetMeta.digits)}</span>
            <span class="text-xs font-bold tabular ${dpCol}">${a.dp >= 0 ? '+' : ''}${a.dp}% 周</span>
          </div>
          <div class="row-between text-xs text-muted" style="margin-top:4px;">
            <span>${isMasked ? 'W0 (已遮蔽)' : a.d}</span>
            <span class="tabular ${dp4Col}">4周 ${a.dp4 >= 0 ? '+' : ''}${a.dp4 ?? 0}%</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="row-between text-xs">
            <span class="text-muted">COT 基金净多头</span>
            <span class="font-bold tabular" style="color:${pctCol}">${a.pct}% 分位</span>
          </div>
          <div class="row-between" style="margin-top:4px;">
            <span class="tabular font-bold kpi-val">${fmtNum(a.mn)}</span>
            <span class="text-xs text-muted tabular">${fmtNum(a.dmn, true)} 周</span>
          </div>
          <div class="bar-track" style="margin:6px 0 4px;">
            <div class="bar-fill" style="width:${Math.max(4, a.pct)}%; background:${pctCol};"></div>
          </div>
          <div class="row-between text-xs text-muted tabular">
            <span>多 <strong class="${dmlCol}">${fmtNum(a.dml, true)}</strong></span>
            <span>空 <strong class="${dmsCol}">${fmtNum(a.dms, true)}</strong></span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="text-xs text-muted">量价趋势 &amp; 波动率</div>
          <div class="row-between text-xs tabular" style="margin-top:6px;">
            <span class="text-muted">4W/13W</span>
            <span class="font-bold">${fmtPrice(a.ma4 ?? a.p, assetMeta.digits)}/${fmtPrice(a.ma13 ?? a.p, assetMeta.digits)}</span>
          </div>
          <div class="row-between text-xs tabular" style="margin-top:4px;">
            <span class="text-muted">14周 RSI</span>
            <span class="font-bold ${(a.rsi14 ?? 50) >= 68 ? 'text-error' : ((a.rsi14 ?? 50) <= 36 ? 'text-success' : '')}">${a.rsi14 ?? '—'}</span>
          </div>
          <div class="row-between text-xs text-muted tabular" style="margin-top:4px;">
            <span>波动率 ${a.vol12 ?? '—'}%</span>
            <span>OI ${fmtNum(a.doi, true)}</span>
          </div>
        </div>

        <div class="card kpi-card">
          <div class="text-xs text-muted">跨资产 &amp; 联储管道</div>
          <div class="row-between text-xs tabular" style="margin-top:5px;">
            <span class="text-muted">DXY/VIX</span>
            <span class="font-bold">${m.dxy ?? '—'} (${(m.dxy4w ?? 0) >= 0 ? '+' : ''}${m.dxy4w ?? 0}%) / ${m.vix ?? '—'}</span>
          </div>
          <div class="row-between text-xs tabular" style="margin-top:4px;">
            <span class="text-muted">净流/10Y实</span>
            <span class="font-bold">$${pl.netLiqT ?? '—'}T / ${pl.real10y ?? '—'}%</span>
          </div>
          <div class="row-between text-xs text-muted tabular" style="margin-top:4px;">
            <span>TGA ${pl.tgaB ?? '—'}·RRP ${pl.rrpB ?? '—'}</span>
            <span class="${(pl.sofrPeak4wBps ?? 0) >= 5 ? 'text-error font-bold' : ''}">SOFR ${(pl.sofrIorbBps ?? 0) >= 0 ? '+' : ''}${pl.sofrIorbBps ?? 0}bp</span>
          </div>
        </div>
      </div>
    `;
  }

  function buildCouncilHtml(council, activeSpotlightId, outcome = null) {
    if (!council) return '';
    const bannerTone = council.stateType.includes('bull') ? 'tint-success'
      : (council.stateType.includes('bear') ? 'tint-error'
      : (council.stateType === 'sharp_clash' ? 'tint-warning' : 'tint-primary'));

    const resMap = {};
    if (outcome && outcome.councilResults) {
      for (const cr of outcome.councilResults) resMap[cr.analystId] = cr.won;
    }

    return `
      <div class="card stack" style="gap:11px;">
        <div class="row-between" style="padding-bottom:8px; border-bottom:1px solid var(--border);">
          <div class="row">
            <span class="font-bold" style="font-size:14.5px;">🏛️ MacroVoices 五大神圆桌会诊</span>
            <span class="badge ${bannerTone}">${escapeHtml(council.stateLabel)}</span>
          </div>
          <span class="text-xs text-muted">左右滑动或点击任一卡片，在下方展开其 3 步推演与宿敌拆台</span>
        </div>

        <div class="text-xs text-muted" style="line-height:1.55;">
          ${escapeHtml(council.summary)}
        </div>

        <div class="council-grid">
          ${council.members.map(m => {
            const voteTint = m.expectedDir === 'up' ? 'tint-success' : (m.expectedDir === 'down' ? 'tint-error' : 'tint-muted');
            const isSpot = m.analystId === activeSpotlightId;
            const hasOutcome = Object.prototype.hasOwnProperty.call(resMap, m.analystId);
            const outcomeStamp = hasOutcome
              ? `<span class="badge ${resMap[m.analystId] ? 'tint-success' : 'tint-error'}" style="padding:1px 6px;">${resMap[m.analystId] ? '✓ 命中' : '✗ 打脸'}</span>`
              : '';
            return `
              <div class="council-card ${isSpot ? 'active-spot' : ''}" data-council-id="${m.analystId}">
                <div class="stack" style="gap:6px;">
                  <div class="row-between">
                    <strong class="text-sm">${escapeHtml(m.analystName)}</strong>
                    <span class="badge ${voteTint}" style="padding:2px 7px;">${DIR_LABELS[m.expectedDir]}</span>
                  </div>
                  <div class="row-between text-xs">
                    <span class="text-muted">${escapeHtml(m.styleTag)}</span>
                    ${outcomeStamp}
                  </div>
                  <div class="badge tint-muted" style="align-self:flex-start; padding:2px 7px; font-weight:600;">
                    ${escapeHtml(m.regimeLabel)}
                  </div>
                  <div class="text-xs" style="line-height:1.45;">
                    ${escapeHtml(m.verdict)}
                  </div>
                </div>
                <div class="text-xs text-primary font-bold">
                  ${isSpot ? '● 当前正在下方展开精读' : '点击展开完整三板斧 →'}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function buildAnalystCardsHtml(diag) {
    const toneClass = diag.verdictTone === 'warn' ? 'tint-error' : (diag.verdictTone === 'bull' ? 'tint-success' : 'tint-primary');
    const nem = diag.nemesis;
    return `
      <div class="grid-2">
        <div class="card stack" style="gap:11px; justify-content:space-between;">
          <div class="stack" style="gap:10px;">
            <div class="row-between" style="padding-bottom:8px; border-bottom:1px solid var(--border);">
              <div>
                <div class="font-bold" style="font-size:14.5px;">🎯 精读拆牌：${escapeHtml(diag.analystName)}</div>
                <div class="text-xs text-muted">${escapeHtml(diag.analystTitle)}</div>
              </div>
              <span class="badge tint-primary">${escapeHtml(diag.regimeLabel)}</span>
            </div>
            <div class="badge ${toneClass}" style="padding:7px 11px; font-size:12.5px; line-height:1.45; white-space:normal;">
              判词：${escapeHtml(diag.verdict)}
            </div>
            <ul class="step-list">
              ${diag.steps.map(s => `<li>${escapeHtml(s)}</li>`).join('')}
            </ul>
          </div>
          <div class="tip-box">${escapeHtml(diag.tip)}</div>
        </div>

        <div class="card stack" style="gap:11px; justify-content:space-between;">
          <div class="stack" style="gap:10px;">
            <div class="row-between" style="padding-bottom:8px; border-bottom:1px solid var(--border);">
              <div>
                <div class="font-bold" style="font-size:14.5px;">⚔️ ${escapeHtml(nem.name)}</div>
                <div class="text-xs text-muted">${escapeHtml(nem.matchup)}</div>
              </div>
              <span class="badge tint-warning">盲区拆台卡</span>
            </div>
            <div class="badge tint-warning" style="padding:7px 11px; font-size:12.5px; line-height:1.45; white-space:normal;">
              ${escapeHtml(nem.stance)}
            </div>
            <ul class="step-list">
              ${nem.points.map((p, i) => `<li><strong class="text-warning">${i + 1}.</strong> ${escapeHtml(p)}</li>`).join('')}
            </ul>
          </div>
          <div class="tip-box" style="border-left-color: var(--warning);">
            🧭 交易员心智训练：任何一套策略赚钱都有边界条件——结合上方圆桌五位高手的共识与分歧，判断此刻哪条物理约束占主导。
          </div>
        </div>
      </div>
    `;
  }

  function buildChartToolbarHtml(groupId, currentMode, maId) {
    return `
      <div class="chart-toolbar">
        <div class="seg-group" id="${groupId}">
          ${CHART_MODES.map(m => `<button class="seg-btn ${currentMode === m.id ? 'active' : ''}" data-mode="${m.id}">${m.label}</button>`).join('')}
        </div>
        <div class="row">
          <button id="${maId}" class="btn btn-sm ${app.showMaOverlay ? 'btn-primary' : ''}" title="在价格图上叠加 4W/13W/26W CTA 均线">
            📈 4/13/26W 均线 ${app.showMaOverlay ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    `;
  }

  function attachSvgPointerScrub(svgEl, cfg) {
    svgEl._scrubCfg = cfg;
    if (svgEl._scrubBound) return;
    svgEl._scrubBound = true;

    const getIdxFromClientX = clientX => {
      const c = svgEl._scrubCfg;
      if (!c || c.count <= 0) return null;
      const rect = svgEl.getBoundingClientRect();
      if (!rect.width) return null;
      const relX = ((clientX - rect.left) / rect.width) * c.width;
      const denom = c.totalSlots > 1 ? c.plotW : 1;
      const step = c.totalSlots > 1 ? denom / (c.totalSlots - 1) : denom;
      const rawIdx = c.isOverview
        ? Math.round(((relX - c.padL) / (c.plotW || 1)) * (c.count - 1))
        : Math.round((relX - c.padL) / step);
      const minI = c.minIdx || 0;
      return Math.max(minI, Math.min(c.count - 1, rawIdx));
    };

    svgEl.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const c = svgEl._scrubCfg;
      if (!c || !c.onHover) return;
      const idx = getIdxFromClientX(e.clientX);
      if (idx !== null && idx !== c.hoverIdx) c.onHover(idx);
    });

    svgEl.addEventListener('pointerdown', e => {
      if (e.pointerType === 'touch') return;
      const c = svgEl._scrubCfg;
      if (!c) return;
      const idx = getIdxFromClientX(e.clientX);
      if (idx !== null) {
        if (c.onHover && idx !== c.hoverIdx) c.onHover(idx);
        if (c.onClick) c.onClick(idx);
      }
    });

    let touchState = null;
    svgEl.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      touchState = { x: t.clientX, y: t.clientY, scrubbing: false, moved: false };
    }, { passive: true });

    svgEl.addEventListener('touchmove', e => {
      if (!touchState || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = Math.abs(t.clientX - touchState.x);
      const dy = Math.abs(t.clientY - touchState.y);
      if (!touchState.scrubbing) {
        if (dx > 8 && dx > dy) {
          touchState.scrubbing = true;
          touchState.moved = true;
        } else if (dy > 10) {
          touchState = null;
          return;
        }
      }
      if (touchState.scrubbing) {
        e.preventDefault();
        const c = svgEl._scrubCfg;
        const idx = getIdxFromClientX(t.clientX);
        if (c && c.onHover && idx !== null && idx !== c.hoverIdx) {
          c.onHover(idx);
        }
      }
    }, { passive: false });

    svgEl.addEventListener('touchend', e => {
      if (!touchState) return;
      const c = svgEl._scrubCfg;
      const changed = e.changedTouches && e.changedTouches[0];
      if (!touchState.moved && changed && c) {
        const idx = getIdxFromClientX(changed.clientX);
        if (idx !== null) {
          if (c.onHover && idx !== c.hoverIdx) c.onHover(idx);
          if (c.onClick) c.onClick(idx);
        }
      }
      touchState = null;
    }, { passive: true });
  }

  /**
   * 六模态交互双联 SVG 图表（自适应桌面与手机触摸查数）
   */
  function renderDualChart({ svgEl, legendEl, readoutEl, pre, post = [], reserveFogSlots = 0, assetMeta, mode, isMasked, hoverIdx, onHover }) {
    const W = 860, H = 404;
    const padL = 68, padR = 66;
    const topY1 = 26, topY2 = 190;
    const botY1 = 230, botY2 = 368;
    const plotW = W - padL - padR;

    const visible = pre.concat(post);
    const anchorIdx = pre.length - 1;
    const totalSlots = Math.max(visible.length, pre.length + reserveFogSlots);
    const xStep = totalSlots > 1 ? plotW / (totalSlots - 1) : plotW;
    const xAt = i => padL + i * xStep;

    const pricePool = [];
    visible.forEach(r => {
      pricePool.push(r.p);
      if (app.showMaOverlay) {
        if (r.ma4) pricePool.push(r.ma4);
        if (r.ma13) pricePool.push(r.ma13);
        if (r.ma26) pricePool.push(r.ma26);
      }
    });
    let pMin = Math.min(...pricePool), pMax = Math.max(...pricePool);
    const pPad = (pMax - pMin) * 0.12 || 1;
    pMin -= pPad; pMax += pPad;
    const yPrice = p => topY2 - ((p - pMin) / (pMax - pMin)) * (topY2 - topY1);

    const gid = `pf_${Math.random().toString(36).slice(2, 7)}`;
    const fid = `fg_${Math.random().toString(36).slice(2, 7)}`;

    let html = `
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--chart-price)" stop-opacity="0.20"></stop>
          <stop offset="100%" stop-color="var(--chart-price)" stop-opacity="0.0"></stop>
        </linearGradient>
        <pattern id="${fid}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="10" stroke="var(--border-strong)" stroke-width="1.5" stroke-opacity="0.55"></line>
        </pattern>
      </defs>
    `;

    // Top price grid
    for (let t = 0; t <= 3; t++) {
      const val = pMin + (pMax - pMin) * (t / 3);
      const y = yPrice(val);
      html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.6" stroke-dasharray="3,3" />`;
      html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--muted)" class="tabular">${val.toFixed(assetMeta.digits === 2 ? 2 : 0)}</text>`;
    }
    html += `<text x="${padL}" y="16" font-size="13.5" font-weight="700" fill="var(--muted)">${escapeHtml(assetMeta.name)} 周二收盘价 (${escapeHtml(assetMeta.unit)})${app.showMaOverlay ? ' · 含 4/13/26W 均线' : ''}</text>`;

    const anchorX = xAt(anchorIdx);
    if (reserveFogSlots > 0 && post.length === 0) {
      const fogX = anchorX + 6;
      const fogW = Math.max(0, (W - padR) - fogX);
      html += `<rect x="${fogX.toFixed(1)}" y="${topY1}" width="${fogW.toFixed(1)}" height="${botY2 - topY1}" rx="6" fill="url(#${fid})" stroke="var(--border-strong)" stroke-dasharray="4,4" />`;
      html += `<text x="${(fogX + fogW / 2).toFixed(1)}" y="${((topY1 + topY2) / 2 - 4).toFixed(1)}" text-anchor="middle" font-size="14.5" font-weight="700" fill="var(--muted)">未来 ${reserveFogSlots} 周已遮蔽</text>`;
      html += `<text x="${(fogX + fogW / 2).toFixed(1)}" y="${((topY1 + topY2) / 2 + 18).toFixed(1)}" text-anchor="middle" font-size="13" fill="var(--muted)">${isMasked ? '下注+填改判后开奖' : '点击「+1周」揭晓'}</text>`;
    }

    // Optional CTA Moving Averages overlay
    let legendHtml = `<span class="legend-item"><span class="swatch-line" style="background:var(--chart-price);"></span>收盘价</span>`;
    if (app.showMaOverlay) {
      const ma4Pts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yPrice(r.ma4 ?? r.p).toFixed(1)}`).join(' ');
      const ma13Pts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yPrice(r.ma13 ?? r.p).toFixed(1)}`).join(' ');
      const ma26Pts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yPrice(r.ma26 ?? r.p).toFixed(1)}`).join(' ');
      html += `<polyline points="${ma26Pts}" fill="none" stroke="var(--chart-sw)" stroke-width="1.5" stroke-dasharray="5,3" opacity="0.75" />`;
      html += `<polyline points="${ma13Pts}" fill="none" stroke="var(--warning)" stroke-width="1.7" opacity="0.85" />`;
      html += `<polyline points="${ma4Pts}" fill="none" stroke="var(--success)" stroke-width="1.5" stroke-dasharray="3,2" opacity="0.85" />`;
      legendHtml += `
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--success);"></span>4W均线</span>
        <span class="legend-item"><span class="swatch-line" style="background:var(--warning);"></span>13W均线</span>
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--chart-sw);"></span>26W均线</span>`;
    }

    // Pre price line
    const prePts = pre.map((r, i) => `${xAt(i).toFixed(1)},${yPrice(r.p).toFixed(1)}`);
    const areaD = `M ${xAt(0).toFixed(1)},${topY2} L ${prePts.join(' L ')} L ${anchorX.toFixed(1)},${topY2} Z`;
    html += `<path d="${areaD}" fill="url(#${gid})" />`;
    html += `<polyline points="${prePts.join(' ')}" fill="none" stroke="var(--chart-price)" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round" />`;

    // Anchor marker
    html += `<line x1="${anchorX.toFixed(1)}" y1="${topY1}" x2="${anchorX.toFixed(1)}" y2="${botY2}" stroke="var(--primary)" stroke-width="1.7" stroke-dasharray="4,3" />`;
    html += `<circle cx="${anchorX.toFixed(1)}" cy="${yPrice(pre[anchorIdx].p).toFixed(1)}" r="5" fill="var(--primary)" stroke="var(--card)" stroke-width="2" />`;

    // Post-reveal price curve
    if (post.length > 0) {
      const postPts = [
        `${anchorX.toFixed(1)},${yPrice(pre[anchorIdx].p).toFixed(1)}`,
        ...post.map((r, j) => `${xAt(anchorIdx + 1 + j).toFixed(1)},${yPrice(r.p).toFixed(1)}`)
      ];
      const ref4 = post[Math.min(3, post.length - 1)];
      const chg4 = ((ref4.p - pre[anchorIdx].p) / pre[anchorIdx].p) * 100;
      const pCol = chg4 >= 0 ? 'var(--success)' : 'var(--error)';
      html += `<polyline points="${postPts.join(' ')}" fill="none" stroke="${pCol}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" />`;
      post.forEach((r, j) => {
        html += `<circle cx="${xAt(anchorIdx + 1 + j).toFixed(1)}" cy="${yPrice(r.p).toFixed(1)}" r="3.6" fill="${pCol}" />`;
      });
      const bx = Math.min(W - padR - 54, xAt(anchorIdx + Math.min(4, post.length)));
      const by = Math.max(topY1 + 18, Math.min(topY2 - 14, yPrice(ref4.p) - 14));
      html += `<rect x="${(bx - 52).toFixed(1)}" y="${(by - 15).toFixed(1)}" width="104" height="24" rx="6" fill="${pCol}" />`;
      html += `<text x="${bx.toFixed(1)}" y="${(by + 1.5).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="#ffffff">4周 ${chg4 >= 0 ? '+' : ''}${chg4.toFixed(1)}%</text>`;
    }

    // Bottom panel by mode
    if (mode === 'net') {
      const vals = visible.map(r => r.mn);
      let bMin = Math.min(0, ...vals), bMax = Math.max(0, ...vals);
      const pad = (bMax - bMin) * 0.14 || 1000;
      bMax += pad;
      if (bMin < 0) bMin -= pad;
      const yBot = v => botY2 - ((v - bMin) / (bMax - bMin)) * (botY2 - botY1);
      const zeroY = yBot(0);

      html += `<text x="${padL}" y="${botY1 - 9}" font-size="13.5" font-weight="700" fill="var(--muted)">Managed Money 净头寸（红 ≥85% 拥挤 / 绿 ≤15% 洗盘）</text>`;
      for (let t = 0; t <= 2; t++) {
        const val = bMin + (bMax - bMin) * (t / 2);
        const y = yBot(val);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.55" stroke-dasharray="3,3" />`;
        html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--muted)" class="tabular">${Math.round(val / 1000)}k</text>`;
      }
      if (bMin < 0 && bMax > 0) {
        html += `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1.2" />`;
      }
      const barW = Math.max(8, Math.min(20, xStep * 0.56));
      visible.forEach((r, i) => {
        const x = xAt(i) - barW / 2;
        const yVal = yBot(r.mn);
        const yTop = Math.min(yVal, zeroY);
        const h = Math.max(2, Math.abs(zeroY - yVal));
        const col = r.pct >= 85 ? 'var(--error)' : (r.pct <= 15 ? 'var(--success)' : 'var(--chart-net)');
        html += `<rect x="${x.toFixed(1)}" y="${yTop.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${col}" fill-opacity="${i > anchorIdx ? '0.92' : '0.82'}" />`;
      });
      legendHtml += `
        <span class="legend-item"><span class="swatch-box" style="background:var(--error);"></span>拥挤 (≥85%)</span>
        <span class="legend-item"><span class="swatch-box" style="background:var(--success);"></span>洗盘 (≤15%)</span>`;
    } else if (mode === 'split') {
      const allV = visible.flatMap(r => [r.ml, r.ms]);
      const bMin = 0, bMax = Math.max(...allV, 1000) * 1.12;
      const yBot = v => botY2 - ((v - bMin) / (bMax - bMin)) * (botY2 - botY1);
      html += `<text x="${padL}" y="${botY1 - 9}" font-size="13.5" font-weight="700" fill="var(--muted)">多空内部拆解：Gross Long (总多头) vs Gross Short (总空头)</text>`;
      for (let t = 0; t <= 2; t++) {
        const val = bMin + (bMax - bMin) * (t / 2);
        const y = yBot(val);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.55" stroke-dasharray="3,3" />`;
        html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--muted)" class="tabular">${Math.round(val / 1000)}k</text>`;
      }
      const lPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yBot(r.ml).toFixed(1)}`).join(' ');
      const sPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yBot(r.ms).toFixed(1)}`).join(' ');
      html += `<polyline points="${lPts}" fill="none" stroke="var(--success)" stroke-width="2.5" stroke-linejoin="round" />`;
      html += `<polyline points="${sPts}" fill="none" stroke="var(--error)" stroke-width="2.5" stroke-dasharray="5,3" stroke-linejoin="round" />`;
      legendHtml += `
        <span class="legend-item"><span class="swatch-line" style="background:var(--success);"></span>总多头</span>
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--error);"></span>总空头</span>`;
    } else if (mode === 'counterparty') {
      const ois = visible.map(r => r.oi);
      const oMin = Math.min(...ois) * 0.94, oMax = Math.max(...ois) * 1.05;
      const yOi = v => botY2 - ((v - oMin) / (oMax - oMin || 1)) * (botY2 - botY1);

      const cpVals = visible.flatMap(r => [r.pm, r.sw]);
      let cMin = Math.min(...cpVals), cMax = Math.max(0, ...cpVals);
      const cPad = (cMax - cMin) * 0.14 || 5000;
      cMin -= cPad; cMax += cPad;
      const yCp = v => botY2 - ((v - cMin) / (cMax - cMin || 1)) * (botY2 - botY1);

      html += `<text x="${padL}" y="${botY1 - 9}" font-size="13.5" font-weight="700" fill="var(--muted)">总持仓 OI (左轴) × 商业矿商 &amp; Swap 投行暗池 (右轴)</text>`;
      for (let t = 0; t <= 2; t++) {
        const ov = oMin + (oMax - oMin) * (t / 2);
        const cv = cMin + (cMax - cMin) * (t / 2);
        const y = yOi(ov);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.55" stroke-dasharray="3,3" />`;
        html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--chart-oi)" class="tabular">${Math.round(ov / 1000)}k</text>`;
        html += `<text x="${W - padR + 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="start" font-size="13.5" fill="var(--muted)" class="tabular">${Math.round(cv / 1000)}k</text>`;
      }
      const oiPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yOi(r.oi).toFixed(1)}`).join(' ');
      const pmPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yCp(r.pm).toFixed(1)}`).join(' ');
      const swPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yCp(r.sw).toFixed(1)}`).join(' ');
      html += `<polyline points="${oiPts}" fill="none" stroke="var(--chart-oi)" stroke-width="2.5" />`;
      html += `<polyline points="${pmPts}" fill="none" stroke="var(--chart-pm)" stroke-width="2.1" stroke-dasharray="4,2" />`;
      html += `<polyline points="${swPts}" fill="none" stroke="var(--chart-sw)" stroke-width="2.1" />`;
      legendHtml += `
        <span class="legend-item"><span class="swatch-line" style="background:var(--chart-oi);"></span>OI (左)</span>
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--chart-pm);"></span>矿商净仓 (右)</span>
        <span class="legend-item"><span class="swatch-line" style="background:var(--chart-sw);"></span>Swap (右)</span>`;
    } else if (mode === 'tech') {
      const yRsi = v => botY2 - ((v - 15) / 75) * (botY2 - botY1);
      const vols = visible.map(r => r.vol12 ?? 20);
      const vMin = Math.max(0, Math.min(...vols) * 0.85), vMax = Math.max(...vols) * 1.15 + 2;
      const yVol = v => botY2 - ((v - vMin) / (vMax - vMin || 1)) * (botY2 - botY1);

      html += `<text x="${padL}" y="${botY1 - 9}" font-size="13.5" font-weight="700" fill="var(--muted)">14周 RSI 动量 (左轴 30/70) × 12周年化波动率 Vol% (右轴)</text>`;
      [30, 50, 70].forEach((rv, idx) => {
        const y = yRsi(rv);
        const col = rv === 70 ? 'var(--error)' : (rv === 30 ? 'var(--success)' : 'var(--border)');
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="${col}" stroke-opacity="0.6" stroke-dasharray="4,3" />`;
        html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--muted)" class="tabular">${rv}</text>`;
        const vv = vMin + (vMax - vMin) * (idx / 2);
        html += `<text x="${W - padR + 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="start" font-size="13.5" fill="var(--warning)" class="tabular">${vv.toFixed(0)}%</text>`;
      });

      const rsiPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yRsi(Math.min(88, Math.max(17, r.rsi14 ?? 50))).toFixed(1)}`).join(' ');
      const volPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yVol(r.vol12 ?? 20).toFixed(1)}`).join(' ');
      html += `<polyline points="${volPts}" fill="none" stroke="var(--warning)" stroke-width="2.1" stroke-dasharray="4,2" />`;
      html += `<polyline points="${rsiPts}" fill="none" stroke="var(--chart-net)" stroke-width="2.6" />`;
      legendHtml += `
        <span class="legend-item"><span class="swatch-line" style="background:var(--chart-net);"></span>14W RSI (左)</span>
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--warning);"></span>年化波动率 Vol% (右)</span>`;
    } else if (mode === 'macro') {
      const dxys = visible.map(r => r.macro?.dxy ?? 100);
      let dMin = Math.min(...dxys), dMax = Math.max(...dxys);
      const dPad = (dMax - dMin) * 0.15 || 0.8;
      dMin -= dPad; dMax += dPad;
      const yDxy = v => botY2 - ((v - dMin) / (dMax - dMin)) * (botY2 - botY1);

      const vixs = visible.map(r => r.macro?.vix ?? 18);
      const vxMin = Math.min(12, ...vixs) * 0.9, vxMax = Math.max(26, ...vixs) * 1.1;
      const yVix = v => botY2 - ((v - vxMin) / (vxMax - vxMin)) * (botY2 - botY1);

      html += `<text x="${padL}" y="${botY1 - 9}" font-size="13.5" font-weight="700" fill="var(--muted)">美元指数 DXY (左轴) × VIX 恐慌指数 (右轴 · 42 Macro 看板)</text>`;
      for (let t = 0; t <= 2; t++) {
        const dv = dMin + (dMax - dMin) * (t / 2);
        const vv = vxMin + (vxMax - vxMin) * (t / 2);
        const y = yDxy(dv);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.55" stroke-dasharray="3,3" />`;
        html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--chart-oi)" class="tabular">${dv.toFixed(1)}</text>`;
        html += `<text x="${W - padR + 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="start" font-size="13.5" fill="var(--error)" class="tabular">${vv.toFixed(0)}</text>`;
      }
      const dxyPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yDxy(r.macro?.dxy ?? 100).toFixed(1)}`).join(' ');
      const vixPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yVix(r.macro?.vix ?? 18).toFixed(1)}`).join(' ');
      html += `<polyline points="${dxyPts}" fill="none" stroke="var(--chart-oi)" stroke-width="2.5" />`;
      html += `<polyline points="${vixPts}" fill="none" stroke="var(--error)" stroke-width="2.1" stroke-dasharray="4,2" />`;
      legendHtml += `
        <span class="legend-item"><span class="swatch-line" style="background:var(--chart-oi);"></span>美元指数 DXY (左)</span>
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--error);"></span>VIX 恐慌指数 (右)</span>`;
    } else if (mode === 'plumbing') {
      const liqs = visible.map(r => r.plumbing?.netLiqT ?? 6.0);
      let lMin = Math.min(...liqs), lMax = Math.max(...liqs);
      const lPad = (lMax - lMin) * 0.16 || 0.15;
      lMin -= lPad; lMax += lPad;
      const yLiq = v => botY2 - ((v - lMin) / (lMax - lMin)) * (botY2 - botY1);

      const reals = visible.map(r => r.plumbing?.real10y ?? 1.8);
      let rMin = Math.min(...reals), rMax = Math.max(...reals);
      const rPad = (rMax - rMin) * 0.16 || 0.25;
      rMin -= rPad; rMax += rPad;
      const yReal = v => botY2 - ((v - rMin) / (rMax - rMin)) * (botY2 - botY1);

      html += `<text x="${padL}" y="${botY1 - 9}" font-size="13.5" font-weight="700" fill="var(--muted)">联储净流动性 WALCL−TGA−RRP (左 $T) × 10Y TIPS 真实利率 (右 %)</text>`;
      for (let t = 0; t <= 2; t++) {
        const lv = lMin + (lMax - lMin) * (t / 2);
        const rv = rMin + (rMax - rMin) * (t / 2);
        const y = yLiq(lv);
        html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.55" stroke-dasharray="3,3" />`;
        html += `<text x="${padL - 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="end" font-size="13.5" fill="var(--success)" class="tabular">$${lv.toFixed(2)}T</text>`;
        html += `<text x="${W - padR + 8}" y="${(y + 4.5).toFixed(1)}" text-anchor="start" font-size="13.5" fill="var(--warning)" class="tabular">${rv.toFixed(2)}%</text>`;
      }
      const liqPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yLiq(r.plumbing?.netLiqT ?? 6.0).toFixed(1)}`).join(' ');
      const realPts = visible.map((r, i) => `${xAt(i).toFixed(1)},${yReal(r.plumbing?.real10y ?? 1.8).toFixed(1)}`).join(' ');
      html += `<polyline points="${liqPts}" fill="none" stroke="var(--success)" stroke-width="2.5" />`;
      html += `<polyline points="${realPts}" fill="none" stroke="var(--warning)" stroke-width="2.2" stroke-dasharray="4,2" />`;
      legendHtml += `
        <span class="legend-item"><span class="swatch-line" style="background:var(--success);"></span>联储净流动性 NetLiq (左 $T)</span>
        <span class="legend-item"><span class="swatch-dash" style="border-color:var(--warning);"></span>10Y TIPS 真实利率 (右 %)</span>`;
    }

    // X-axis ticks
    const step = Math.max(3, Math.ceil(totalSlots / 6));
    visible.forEach((r, i) => {
      const show = i === 0 || i === anchorIdx || i === visible.length - 1 || i % step === 0;
      if (!show) return;
      if (i !== anchorIdx && Math.abs(i - anchorIdx) === 1) return;
      const lbl = isMasked ? (i === anchorIdx ? 'W0' : (i < anchorIdx ? `W${i - anchorIdx}` : `W+${i - anchorIdx}`)) : r.d.slice(2);
      const col = i === anchorIdx ? 'var(--primary)' : 'var(--muted)';
      html += `<text x="${xAt(i).toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="13.5" font-weight="${i === anchorIdx ? '700' : '400'}" fill="${col}" class="tabular">${lbl}</text>`;
    });

    // Hover crosshair
    const hIdx = (hoverIdx !== null && hoverIdx >= 0 && hoverIdx < visible.length) ? hoverIdx : null;
    if (hIdx !== null) {
      const hx = xAt(hIdx);
      html += `<line x1="${hx.toFixed(1)}" y1="${topY1}" x2="${hx.toFixed(1)}" y2="${botY2}" stroke="var(--fg)" stroke-opacity="0.42" stroke-width="1.3" />`;
      html += `<circle cx="${hx.toFixed(1)}" cy="${yPrice(visible[hIdx].p).toFixed(1)}" r="5.2" fill="var(--fg)" stroke="var(--card)" stroke-width="2" />`;
    }

    svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svgEl.innerHTML = html;
    legendEl.innerHTML = legendHtml;

    // Readout
    const showIdx = hIdx !== null ? hIdx : anchorIdx;
    const row = visible[showIdx];
    const dateLabel = isMasked
      ? (showIdx === anchorIdx ? 'W0（当前决策周 · 日期已遮蔽）' : `W${showIdx - anchorIdx}`)
      : row.d;
    const postTag = showIdx > anchorIdx
      ? `<span class="badge tint-primary" style="padding:1px 6px;">后第 ${showIdx - anchorIdx} 周</span>`
      : '';
    readoutEl.innerHTML = `
      <div class="row">
        <strong>${dateLabel}</strong>
        ${postTag}
      </div>
      <div class="readout-metrics text-muted tabular">
        <span>价 <strong style="color:var(--fg);">${fmtPrice(row.p, assetMeta.digits)}</strong> (${row.dp >= 0 ? '+' : ''}${row.dp}%)</span>
        <span>净多 <strong style="color:var(--fg);">${fmtNum(row.mn)}</strong> (${row.pct}%)</span>
        <span>RSI <strong style="color:var(--fg);">${row.rsi14 ?? '—'}</strong></span>
        <span>Vol <strong style="color:var(--fg);">${row.vol12 ?? '—'}%</strong></span>
        <span>DXY <strong style="color:var(--fg);">${row.macro?.dxy ?? '—'}</strong></span>
        <span>VIX <strong style="color:var(--fg);">${row.macro?.vix ?? '—'}</strong></span>
        <span>净流动 <strong style="color:var(--fg);">$${row.plumbing?.netLiqT ?? '—'}T</strong></span>
        <span>真实10Y <strong style="color:var(--fg);">${row.plumbing?.real10y ?? '—'}%</strong></span>
        <span>TGA/RRP <strong style="color:var(--fg);">${row.plumbing?.tgaB ?? '—'}/${row.plumbing?.rrpB ?? '—'}B</strong></span>
      </div>
    `;

    attachSvgPointerScrub(svgEl, {
      width: W,
      padL,
      plotW,
      count: visible.length,
      totalSlots,
      hoverIdx,
      isOverview: false,
      onHover
    });
  }

  // ==========================================================
  // VIEW 1: 历史盲盒模式
  // ==========================================================
  function updateBlindRevealGate() {
    const b = app.blind;
    const len = b.invalidation.trim().length;
    const invOk = len >= 6;
    const ready = !!(b.userPick && invOk);

    const statusEl = $('#blind-inv-status');
    const hintEl = $('#blind-inv-hint');
    const boxEl = $('#blind-inv-box');
    const btnEl = $('#btn-reveal-blind');
    const gateNoteEl = $('#blind-reveal-gate-note');

    if (statusEl) {
      statusEl.className = `font-bold tabular ${invOk ? 'text-success' : 'text-warning'}`;
      statusEl.textContent = invOk ? `✓ 已解锁 (${len}字)` : `需 ≥6 字 (${len}/6)`;
    }
    if (boxEl) boxEl.classList.toggle('unlocked', invOk);
    if (hintEl) {
      hintEl.className = `text-xs ${invOk ? 'text-success' : 'text-warning'}`;
      hintEl.textContent = invOk
        ? '✅ 已满足可观测证伪门槛，可继续操作'
        : '写下一句可观测的改判条件（≥6字）即可解锁开奖';
    }
    if (btnEl) btnEl.disabled = !ready;
    if (gateNoteEl) gateNoteEl.classList.toggle('hidden', ready);
  }

  async function drawBlindCase() {
    app.blind.loading = true;
    app.blind.userPick = null;
    app.blind.logicTags = [];
    app.blind.invalidation = '';
    app.blind.note = '';
    app.blind.revealed = null;
    app.blind.showPacketPreview = false;
    app.blind.hoverIdx = null;
    app.blind.spotlightDiag = null;
    app.blind.spotlightId = app.analystId;
    renderBlindView();

    try {
      const params = new URLSearchParams({
        asset: app.blind.assetFilter,
        regime: app.blind.regimeFilter,
        analyst: app.analystId,
        exclude: app.blind.seenKeys.slice(-45).join(',')
      });
      const data = await apiGet(`/api/blind/draw?${params.toString()}`);
      app.blind.currentCase = data;
      app.blind.spotlightDiag = data.diagnosis;
      app.blind.spotlightId = data.diagnosis.analystId;
      if (!app.blind.seenKeys.includes(data.caseKey)) {
        app.blind.seenKeys.push(data.caseKey);
      }
    } catch (err) {
      app.blind.currentCase = null;
      showToast(err.message);
    } finally {
      app.blind.loading = false;
      renderBlindView();
    }
  }

  async function revealBlindCase() {
    const c = app.blind.currentCase;
    if (!c || !app.blind.userPick) return;
    if (app.blind.invalidation.trim().length < 6) {
      showToast('写下一句可观测的改判条件（≥6字）即可解锁开奖');
      const inp = $('#blind-invalidation-input');
      if (inp) inp.focus();
      return;
    }
    const pickedOpt = c.diagnosis.options.find(o => o.id === app.blind.userPick);
    try {
      const res = await apiPost('/api/blind/reveal', {
        assetId: c.asset.id,
        anchorIdx: c.anchorIdx,
        analystId: app.analystId,
        userPick: app.blind.userPick,
        userPickLabel: pickedOpt ? pickedOpt.tag : app.blind.userPick,
        logicTags: app.blind.logicTags,
        invalidation: app.blind.invalidation,
        note: app.blind.note,
        saveToJournal: true
      });
      app.blind.revealed = res;
      app.blind.hoverIdx = null;
      showToast(res.outcome.userWon ? '🏆 盲判命中！已自动记入战绩本' : '📒 已揭牌并结算五维圆桌战绩');
      refreshBootstrapQuiet();
      renderBlindView();
    } catch (err) {
      showToast(`开奖失败：${err.message}`);
    }
  }

  async function inspectCouncilMemberInBlind(memberId) {
    const c = app.blind.currentCase;
    if (!c) return;
    const res = await apiGet(`/api/diagnose?asset=${c.asset.id}&anchorIdx=${c.anchorIdx}&analyst=${memberId}`);
    app.blind.spotlightId = memberId;
    app.blind.spotlightDiag = res.diagnosis;
    renderBlindView();
  }

  function renderBlindView() {
    const el = $('#view-blind');
    const b = app.blind;
    const c = b.currentCase;
    const assets = app.bootstrap?.assets || [];
    const regimeOpts = getRegimeOptionsForAnalyst(app.analystId);

    const toolbarHtml = `
      <div class="card row-between">
        <div class="row" style="gap:8px;">
          <span class="font-bold">🎲 5 年历史盲盒训练场</span>
          <select id="blind-asset-sel" class="select">
            <option value="all" ${b.assetFilter === 'all' ? 'selected' : ''}>全部 4 品种</option>
            ${assets.map(a => `<option value="${a.id}" ${b.assetFilter === a.id ? 'selected' : ''}>${escapeHtml(a.name)} (${a.momentCount})</option>`).join('')}
          </select>
          <select id="blind-regime-sel" class="select">
            ${regimeOpts.map(r => `<option value="${r.id}" ${b.regimeFilter === r.id ? 'selected' : ''}>${escapeHtml(r.label)}</option>`).join('')}
          </select>
        </div>
        <div class="row">
          ${c ? `<span class="text-xs text-muted">题库：${c.poolSize} 个历史切片</span>` : ''}
          <button id="btn-draw-blind" class="btn btn-primary">🎲 抽下一局盲盒</button>
        </div>
      </div>
    `;

    if (b.loading) {
      el.innerHTML = toolbarHtml + `<div class="card text-muted">正在抽取真实历史切片并遮蔽日期...</div>`;
      bindBlindToolbar();
      return;
    }

    if (!c) {
      el.innerHTML = toolbarHtml + `<div class="card text-muted">当前条件下暂无切片，请切换分型或品种后点击「抽下一局盲盒」。</div>`;
      bindBlindToolbar();
      return;
    }

    const isRev = !!b.revealed;
    const preRows = isRev ? b.revealed.pre : c.pre;
    const postRows = isRev ? b.revealed.post : [];
    const anchor = preRows[preRows.length - 1];
    const diag = c.diagnosis;
    const spotDiag = b.spotlightDiag || diag;
    const invReady = b.invalidation.trim().length >= 6;
    const canReveal = !!(b.userPick && invReady);

    const bannerHtml = `
      <div class="card row-between">
        <div class="stack" style="gap:4px;">
          <div class="row">
            <span class="badge ${isRev ? 'tint-success' : 'tint-warning'}">${isRev ? `已揭牌 · 真实锚点日 ${b.revealed.outcome.anchorDate}` : '历史盲盒 · 日期与未来走势已严格遮蔽'}</span>
            <span class="badge tint-muted">${escapeHtml(c.asset.name)} (${escapeHtml(c.asset.sector)})</span>
            ${isRev ? `<span class="badge tint-primary">${escapeHtml(diag.regimeLabel)}</span>` : ''}
          </div>
          <div class="text-xs text-muted">切换下方 6 套专业视图（支持手指/鼠标滑动查数）做独立判断；锁仓并写下改判条件后解锁五位高手亮牌与开奖！</div>
        </div>
        ${isRev ? `<button id="btn-jump-timeline" class="btn btn-sm">🕰️ 在 5 年时间轴里精看这段历史 →</button>` : ''}
      </div>
    `;

    const chartCardHtml = `
      <div class="card stack" style="gap:10px;">
        ${buildChartToolbarHtml('blind-mode-group', b.chartMode, 'blind-ma-btn')}
        <div id="blind-readout" class="readout-strip"></div>
        <div class="svg-wrap"><svg id="blind-svg" viewBox="0 0 860 404" class="svg-chart"></svg></div>
        <div id="blind-legend" class="legend-row"></div>
      </div>
    `;

    const betCardHtml = `
      <div class="card stack" style="gap:12px;">
        <div class="row-between">
          <div class="font-bold">Step 1 · 你的 30 秒盲判下注（4 周判定阈值 ±${diag.moveThresholdPct}%）</div>
          <span class="text-xs text-muted">${b.userPick ? (isRev ? '本局已开奖并归档' : '已锁仓！下方已解锁五大神圆桌会诊') : '点选任意剧本解锁五大神圆桌亮牌'}</span>
        </div>
        <div class="grid-3">
          ${diag.options.map(opt => {
            const picked = b.userPick === opt.id;
            let cls = '', tag = '';
            if (isRev) {
              if (b.revealed.outcome.actualDir === opt.id) { cls = 'correct'; tag = '<span class="text-xs font-bold text-success">✓ 现实走势命中</span>'; }
              else if (picked) { cls = 'wrong'; tag = '<span class="text-xs font-bold text-error">✗ 你的盲注</span>'; }
            } else if (picked) {
              cls = 'selected';
              tag = '<span class="text-xs font-bold text-primary">● 已押注</span>';
            }
            return `
              <button class="bet-option ${cls}" data-opt="${opt.id}" ${isRev ? 'disabled' : ''}>
                <div class="row-between">
                  <strong class="text-sm">${escapeHtml(opt.tag)}</strong>
                  ${tag}
                </div>
                <div class="text-xs text-muted">${escapeHtml(opt.summary)}</div>
              </button>
            `;
          }).join('')}
        </div>
        ${buildLogicPickerHtml(b.logicTags, isRev, 'blind-ltag')}
        ${!isRev ? buildInvalidationBoxHtml({
          boxId: 'blind-inv-box',
          inputId: 'blind-invalidation-input',
          statusId: 'blind-inv-status',
          hintId: 'blind-inv-hint',
          chipClass: 'blind-ichip',
          value: b.invalidation,
          disabled: false,
          lockedHint: '写下一句可观测的改判条件（≥6字）即可解锁开奖'
        }) : (b.invalidation ? `<div class="text-xs"><strong>🚨 你的改判/证伪条件：</strong>${escapeHtml(b.invalidation)}</div>` : '')}
        ${!isRev ? `
          <div class="row">
            <input id="blind-note-input" class="input" placeholder="可选补充：写一句你此刻的具体推导（例如：上周多头减仓+DXY冲高，赌破位）..." value="${escapeHtml(b.note)}" />
          </div>
        ` : (b.note ? `<div class="text-xs text-muted">📝 你的押注笔记：${escapeHtml(b.note)}</div>` : '')}
      </div>
    `;

    let revealHtml = '';
    let reviewPacketText = '';
    if (b.userPick && !isRev) {
      revealHtml = `
        <div class="card row-between">
          <div class="stack" style="gap:4px;">
            <div class="font-bold">Step 3 · 五位实战交易员已全部亮牌，准备开奖！</div>
            <div class="text-xs text-muted">点击后揭开真实历史年份与后 ${c.postWeeksCount} 周走势，一次性裁决「你 vs 五位高手」与路径 MAE/MFE 并生成复盘包。</div>
            <div id="blind-reveal-gate-note" class="text-xs text-warning font-bold ${canReveal ? 'hidden' : ''}">
              🔒 写下一句可观测的改判条件（≥6字）即可解锁开奖
            </div>
          </div>
          <button id="btn-reveal-blind" class="btn btn-primary" style="padding:9px 18px; font-size:13.5px;" ${canReveal ? '' : 'disabled'}>揭开日期 · 放出后 ${c.postWeeksCount} 周开奖行情</button>
        </div>
      `;
    } else if (isRev) {
      const o = b.revealed.outcome;
      const winners = (o.councilResults || []).filter(x => x.won).map(x => x.analystName.split(' ')[0]);
      const pickedOpt = diag.options.find(x => x.id === b.userPick);
      reviewPacketText = buildReviewPacket({
        modeLabel: '历史盲盒已开奖',
        assetMeta: c.asset,
        preRows,
        postRows,
        council: b.revealed.council || c.council,
        userPick: b.userPick,
        userPickLabel: pickedOpt ? pickedOpt.tag : b.userPick,
        logicTags: b.logicTags,
        invalidation: b.invalidation,
        note: b.note,
        outcome: o
      });

      const maeTone = (o.userMaePct ?? 0) <= -4 ? 'text-error' : 'text-warning';
      revealHtml = `
        <div class="card stack" style="gap:12px;">
          <div class="row-between" style="padding-bottom:10px; border-bottom:1px solid var(--border);">
            <div class="row">
              <span class="badge ${o.userWon ? 'tint-success' : 'tint-error'}">${o.userWon ? '🏆 你的盲判命中' : '📉 交学费复盘'}</span>
              <span class="font-bold" style="font-size:15px;">真实锚点 ${o.anchorDate} → 4周后 (${o.date4w})：${o.fwd4Pct >= 0 ? '+' : ''}${o.fwd4Pct}%（6周 ${o.fwd6Pct >= 0 ? '+' : ''}${o.fwd6Pct}%）</span>
            </div>
            <span class="badge tint-muted">实测结果：${DIR_LABELS[o.actualDir]}</span>
          </div>

          <div class="grid-3">
            <div class="card-flat">
              <div class="text-xs text-muted">你的押注</div>
              <div class="font-bold ${o.userWon ? 'text-success' : 'text-error'}" style="margin-top:4px;">${DIR_LABELS[b.userPick]} · ${o.userWon ? '命中 ✓' : '未中 ✗'}</div>
            </div>
            <div class="card-flat">
              <div class="text-xs text-muted">期内路径体检 (1–4周 MAE / MFE)</div>
              <div class="font-bold tabular" style="margin-top:4px;">
                <span class="${maeTone}">MAE ${fmtPct(o.userMaePct)}</span>
                <span class="text-muted"> / </span>
                <span class="text-success">MFE ${fmtPct(o.userMfePct)}</span>
              </div>
              <div class="text-xs text-muted tabular" style="margin-top:2px;">1–4周极值 ${fmtPct(o.min4wPct)} ~ ${fmtPct(o.max4wPct)}</div>
            </div>
            <div class="card-flat">
              <div class="text-xs text-muted">圆桌命中 &amp; 资金变化</div>
              <div class="font-bold text-success" style="margin-top:4px;">${winners.length ? winners.join(' / ') : '全员被打脸（黑天鹅）'}</div>
              <div class="text-xs text-muted tabular" style="margin-top:2px;">后4周净多 ${fmtNum(o.netChange4w, true)} 手</div>
            </div>
          </div>

          ${o.pathWarning ? `<div class="path-warning-box">${escapeHtml(o.pathWarning)}</div>` : ''}
          ${b.invalidation ? `<div class="card-flat text-xs"><strong>🚨 当时写下的改判/证伪条件：</strong>${escapeHtml(b.invalidation)}</div>` : ''}

          <div class="card-flat row-between" style="border-color: color-mix(in srgb, var(--primary) 40%, var(--border));">
            <div>
              <div class="font-bold text-sm">💬 一键复制 AI 复盘包（含 MAE/MFE 与 Astra 四维错因审计框架）</div>
              <div class="text-xs text-muted">已打包真实日期、前后明细表、你的改判条件、MAE/MFE 路径体检与五位高手判词，复制后直接粘贴即可深度复盘。</div>
            </div>
            <div class="row">
              <button id="btn-toggle-packet" class="btn btn-sm">${b.showPacketPreview ? '收起预览' : '👁️ 预览文本'}</button>
              <button id="btn-copy-blind-packet" class="btn btn-success">📋 一键复制完整复盘包</button>
            </div>
          </div>

          ${b.showPacketPreview ? `<pre class="review-preview mono">${escapeHtml(reviewPacketText)}</pre>` : ''}

          <div class="row-between">
            <span class="text-xs text-muted">已自动存入战绩本（可点击上方圆桌任意卡片展开精读）</span>
            <div class="row">
              <button id="btn-jump-timeline-2" class="btn">🕰️ 去时间轴前后精看</button>
              <button id="btn-next-blind" class="btn btn-primary">🎲 再来一局盲盒 →</button>
            </div>
          </div>
        </div>
      `;
    }

    el.innerHTML =
      toolbarHtml +
      bannerHtml +
      buildKpiHtml(anchor, c.asset, !isRev) +
      chartCardHtml +
      betCardHtml +
      (b.userPick ? buildCouncilHtml(c.council, b.spotlightId || diag.analystId, isRev ? b.revealed.outcome : null) : '') +
      (b.userPick ? buildAnalystCardsHtml(spotDiag) : '') +
      revealHtml;

    bindBlindToolbar();

    const renderChart = () => renderDualChart({
      svgEl: $('#blind-svg'),
      legendEl: $('#blind-legend'),
      readoutEl: $('#blind-readout'),
      pre: preRows,
      post: postRows,
      reserveFogSlots: isRev ? 0 : c.postWeeksCount,
      assetMeta: c.asset,
      mode: b.chartMode,
      isMasked: !isRev,
      hoverIdx: b.hoverIdx,
      onHover: ni => { b.hoverIdx = ni; renderChart(); }
    });
    renderChart();

    $$('#blind-mode-group .seg-btn').forEach(btn => {
      btn.onclick = () => {
        b.chartMode = btn.dataset.mode;
        $$('#blind-mode-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.mode === b.chartMode));
        renderChart();
      };
    });
    $('#blind-ma-btn').onclick = () => { app.showMaOverlay = !app.showMaOverlay; renderBlindView(); };

    $$('#view-blind .bet-option').forEach(btn => {
      btn.onclick = () => { if (!isRev) { b.userPick = btn.dataset.opt; renderBlindView(); } };
    });
    $$('#view-blind .blind-ltag').forEach(btn => {
      btn.onclick = () => {
        if (isRev) return;
        const tag = btn.dataset.ltag;
        const idx = b.logicTags.indexOf(tag);
        if (idx >= 0) b.logicTags.splice(idx, 1);
        else b.logicTags.push(tag);
        renderBlindView();
      };
    });
    $$('#view-blind .blind-ichip').forEach(btn => {
      btn.onclick = () => {
        if (isRev) return;
        b.invalidation = appendInvalidationChip(b.invalidation, btn.dataset.ichip);
        const inp = $('#blind-invalidation-input');
        if (inp) {
          inp.value = b.invalidation;
          inp.focus();
        }
        updateBlindRevealGate();
      };
    });
    const invInp = $('#blind-invalidation-input');
    if (invInp) {
      invInp.oninput = e => {
        b.invalidation = e.target.value;
        updateBlindRevealGate();
      };
    }

    $$('#view-blind .council-card').forEach(card => {
      card.onclick = () => inspectCouncilMemberInBlind(card.dataset.councilId);
    });

    const noteInp = $('#blind-note-input');
    if (noteInp) noteInp.oninput = e => { b.note = e.target.value; };
    const revBtn = $('#btn-reveal-blind'); if (revBtn) revBtn.onclick = revealBlindCase;
    const nextBtn = $('#btn-next-blind'); if (nextBtn) nextBtn.onclick = drawBlindCase;
    const togPkt = $('#btn-toggle-packet');
    if (togPkt) togPkt.onclick = () => { b.showPacketPreview = !b.showPacketPreview; renderBlindView(); };
    const copyPkt = $('#btn-copy-blind-packet');
    if (copyPkt) {
      copyPkt.onclick = async () => {
        const ok = await copyTextSafe(reviewPacketText);
        showToast(ok ? `📋 已复制完整复盘包（${reviewPacketText.length} 字），直接粘贴即可复盘！` : '复制失败，请点击「预览文本」手动复制');
      };
    }
    const jumpFn = () => openTimelineAt(c.asset.id, c.anchorIdx, false);
    const j1 = $('#btn-jump-timeline'); if (j1) j1.onclick = jumpFn;
    const j2 = $('#btn-jump-timeline-2'); if (j2) j2.onclick = jumpFn;
  }

  function bindBlindToolbar() {
    const aSel = $('#blind-asset-sel');
    const rSel = $('#blind-regime-sel');
    const dBtn = $('#btn-draw-blind');
    if (aSel) aSel.onchange = e => { app.blind.assetFilter = e.target.value; drawBlindCase(); };
    if (rSel) rSel.onchange = e => { app.blind.regimeFilter = e.target.value; drawBlindCase(); };
    if (dBtn) dBtn.onclick = drawBlindCase;
  }

  // ==========================================================
  // VIEW 2: 5 年时间轴自由复盘模式
  // ==========================================================
  function stopTimelinePlay() {
    if (app.timeline.playTimer) {
      clearInterval(app.timeline.playTimer);
      app.timeline.playTimer = null;
    }
  }

  async function openTimelineAt(assetId, anchorIdx = null, maskFuture = false) {
    stopTimelinePlay();
    app.timeline.assetId = assetId;
    app.timeline.maskFuture = maskFuture;
    app.timeline.hoverIdx = null;
    switchView('timeline', false);
    await loadTimelineAsset(assetId, anchorIdx);
  }

  async function loadTimelineAsset(assetId, targetIdx = null) {
    stopTimelinePlay();
    const t = app.timeline;
    t.assetId = assetId;
    const cacheKey = `${assetId}_${app.analystId}`;
    if (!t.cache[cacheKey]) {
      $('#view-timeline').innerHTML = `<div class="card text-muted">正在加载 ${assetId} 5 年完整官方时间轴...</div>`;
      t.cache[cacheKey] = await apiGet(`/api/asset/${assetId}/series?analyst=${app.analystId}`);
    }
    const ds = t.cache[cacheKey];
    const maxIdx = ds.series.length - 1;
    let idx = targetIdx !== null ? targetIdx : (ds.moments.length ? ds.moments[ds.moments.length - 1].anchorIdx : maxIdx);
    idx = Math.max(20, Math.min(maxIdx, idx));
    t.anchorIdx = idx;
    t.hoverIdx = null;
    t.spotlightId = app.analystId;
    await fetchTimelineDiagnosis();
    renderTimelineView();
  }

  async function fetchTimelineDiagnosis() {
    const t = app.timeline;
    const token = ++t.reqToken;
    const spot = t.spotlightId || app.analystId;
    const res = await apiGet(`/api/diagnose?asset=${t.assetId}&anchorIdx=${t.anchorIdx}&analyst=${spot}`);
    if (token === t.reqToken) {
      t.diagnosis = res.diagnosis;
      t.council = res.council;
    }
  }

  async function stepTimeline(delta) {
    const ds = app.timeline.cache[`${app.timeline.assetId}_${app.analystId}`];
    if (!ds) return;
    const next = Math.max(20, Math.min(ds.series.length - 1, app.timeline.anchorIdx + delta));
    if (next === app.timeline.anchorIdx) {
      stopTimelinePlay();
      renderTimelineView();
      return;
    }
    app.timeline.anchorIdx = next;
    app.timeline.hoverIdx = null;
    await fetchTimelineDiagnosis();
    renderTimelineView();
  }

  function renderOverviewSvg(svgEl, ds, anchorIdx, maskFuture, onSelectIdx) {
    const W = 860, H = 138;
    const padL = 62, padR = 18, y1 = 16, y2 = 88, barY = 98, barH = 14;
    const plotW = W - padL - padR;
    const series = ds.series;
    const n = series.length;
    const xAt = i => padL + (i / Math.max(1, n - 1)) * plotW;

    const visSeries = maskFuture ? series.slice(0, anchorIdx + 1) : series;
    const prices = visSeries.map(r => r.p);
    let pMin = Math.min(...prices), pMax = Math.max(...prices);
    const pad = (pMax - pMin) * 0.1 || 1;
    pMin -= pad; pMax += pad;
    const yP = p => y2 - ((p - pMin) / (pMax - pMin)) * (y2 - y1);

    let html = '';
    [pMin, (pMin + pMax) / 2, pMax].forEach(val => {
      const y = yP(val);
      html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-opacity="0.5" stroke-dasharray="2,3" />`;
      html += `<text x="${padL - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="13" fill="var(--muted)" class="tabular">${val.toFixed(ds.meta.digits === 2 ? 1 : 0)}</text>`;
    });

    const bw = Math.max(2, plotW / n);
    visSeries.forEach((r, i) => {
      const col = r.pct >= 85 ? 'var(--error)' : (r.pct <= 15 ? 'var(--success)' : 'var(--chart-net)');
      html += `<rect x="${(xAt(i) - bw / 2).toFixed(1)}" y="${barY}" width="${(bw + 0.5).toFixed(1)}" height="${barH}" fill="${col}" fill-opacity="0.72" />`;
    });

    const pts = visSeries.map((r, i) => `${xAt(i).toFixed(1)},${yP(r.p).toFixed(1)}`).join(' ');
    html += `<polyline points="${pts}" fill="none" stroke="var(--chart-price)" stroke-width="2" stroke-linejoin="round" />`;

    ds.moments.forEach(m => {
      if (maskFuture && m.anchorIdx > anchorIdx) return;
      const cx = xAt(m.anchorIdx);
      const cy = yP(series[m.anchorIdx].p);
      const col = m.oleHit ? 'var(--success)' : 'var(--warning)';
      html += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.4" fill="${col}" stroke="var(--card)" stroke-width="1" opacity="0.88" />`;
    });

    const ax = xAt(anchorIdx);
    if (maskFuture && anchorIdx < n - 1) {
      const mw = Math.max(0, (W - padR) - ax);
      html += `<rect x="${ax.toFixed(1)}" y="${y1}" width="${mw.toFixed(1)}" height="${barY + barH - y1}" fill="var(--bg)" fill-opacity="0.84" stroke="var(--border-strong)" stroke-dasharray="4,3" />`;
      if (mw > 110) {
        html += `<text x="${(ax + mw / 2).toFixed(1)}" y="${((y1 + y2) / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="13.5" font-weight="700" fill="var(--muted)">🙈 右侧未来已遮蔽（按 +1 周步进）</text>`;
      }
    }

    const winStartX = xAt(Math.max(0, anchorIdx - 19));
    html += `<rect x="${winStartX.toFixed(1)}" y="${y1}" width="${Math.max(4, ax - winStartX).toFixed(1)}" height="${y2 - y1}" fill="var(--primary)" fill-opacity="0.12" />`;
    html += `<line x1="${ax.toFixed(1)}" y1="${y1 - 4}" x2="${ax.toFixed(1)}" y2="${barY + barH + 2}" stroke="var(--primary)" stroke-width="2.2" />`;

    let lastYear = '';
    series.forEach((r, i) => {
      const y = r.d.slice(0, 4);
      if (y !== lastYear) {
        lastYear = y;
        html += `<text x="${xAt(i).toFixed(1)}" y="${H - 4}" font-size="13" fill="var(--muted)" class="tabular">${y}</text>`;
      }
    });

    svgEl.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svgEl.innerHTML = html;

    attachSvgPointerScrub(svgEl, {
      width: W,
      padL,
      plotW,
      count: n,
      totalSlots: n,
      minIdx: 20,
      hoverIdx: anchorIdx,
      isOverview: true,
      onClick: onSelectIdx
    });
  }

  function renderTimelineView() {
    const el = $('#view-timeline');
    const t = app.timeline;
    const ds = t.cache[`${t.assetId}_${app.analystId}`];
    if (!ds || !t.diagnosis) {
      el.innerHTML = `<div class="card text-muted">加载时间轴数据中...</div>`;
      return;
    }
    const assets = app.bootstrap?.assets || [];
    const regimeOpts = getRegimeOptionsForAnalyst(app.analystId);
    const anchor = ds.series[t.anchorIdx];
    const preStart = Math.max(0, t.anchorIdx - 19);
    const preRows = ds.series.slice(preStart, t.anchorIdx + 1);
    const postRows = t.maskFuture ? [] : ds.series.slice(t.anchorIdx + 1, Math.min(ds.series.length, t.anchorIdx + 7));
    const fogSlots = t.maskFuture ? Math.min(6, ds.series.length - 1 - t.anchorIdx) : 0;

    const filteredMoments = ds.moments
      .filter(m => t.momentFilter === 'all' || m.regimeId === t.momentFilter)
      .slice()
      .reverse();

    el.innerHTML = `
      <div class="card stack" style="gap:12px;">
        <div class="replay-controls">
          <div class="row">
            <span class="font-bold">🕰️ 5 年全景时间轴复盘</span>
            <div class="seg-group" id="tl-asset-group">
              ${assets.map(a => `<button class="seg-btn ${a.id === t.assetId ? 'active' : ''}" data-aid="${a.id}">${escapeHtml(a.shortName)}</button>`).join('')}
            </div>
          </div>

          <div class="row">
            <button id="tl-mask-btn" class="btn btn-sm ${t.maskFuture ? 'btn-primary' : ''}">
              ${t.maskFuture ? '🙈 未来已遮蔽' : '👁️ 遮蔽未来'}
            </button>
            <button id="tl-m4" class="btn btn-sm">⏮ -4周</button>
            <button id="tl-m1" class="btn btn-sm">◀ -1周</button>
            <button id="tl-p1" class="btn btn-sm btn-primary">▶ +1周</button>
            <button id="tl-p4" class="btn btn-sm">⏭ +4周</button>
            <button id="tl-play" class="btn btn-sm ${t.playTimer ? 'btn-success' : ''}">${t.playTimer ? '⏸ 暂停' : '▶ 自动步进'}</button>
            <button id="tl-copy-packet" class="btn btn-sm" title="复制当前历史节点的数据与五位交易员判词">📋 复制复盘包</button>
          </div>
        </div>

        <div class="svg-wrap"><svg id="tl-overview-svg" viewBox="0 0 860 138" class="overview-svg"></svg></div>

        <div class="row-between text-xs">
          <div class="row">
            <span class="badge tint-primary tabular">当前锚点：${anchor.d}（第 ${t.anchorIdx + 1} / ${ds.series.length} 周）</span>
            ${t.council ? `<span class="badge tint-muted">${escapeHtml(t.council.stateLabel)}</span>` : ''}
          </div>
          <span class="text-muted">每按「+1周」，下方五位实战交易员圆桌会诊与精读卡将严格无前瞻同步刷新</span>
        </div>
        <input id="tl-slider" type="range" class="timeline-slider" min="20" max="${ds.series.length - 1}" value="${t.anchorIdx}" />
      </div>

      ${buildKpiHtml(anchor, ds.meta, false)}

      <div class="card stack" style="gap:10px;">
        ${buildChartToolbarHtml('tl-mode-group', t.chartMode, 'tl-ma-btn')}
        <div id="tl-readout" class="readout-strip"></div>
        <div class="svg-wrap"><svg id="tl-svg" viewBox="0 0 860 404" class="svg-chart"></svg></div>
        <div id="tl-legend" class="legend-row"></div>
      </div>

      ${buildCouncilHtml(t.council, t.spotlightId || app.analystId, null)}
      ${buildAnalystCardsHtml(t.diagnosis)}

      <div class="card stack" style="gap:10px;">
        <div class="row-between">
          <div>
            <span class="font-bold">⭐ 主视角 5 年高戏份信号目录（共 ${ds.moments.length} 个节点）</span>
            <span class="text-xs text-muted" style="margin-left:8px;">切换顶部「主视角」可查看不同交易员在 5 年里的开火时机</span>
          </div>
          <select id="tl-moment-filter" class="select">
            ${regimeOpts.map(r => `<option value="${r.id}" ${t.momentFilter === r.id ? 'selected' : ''}>${escapeHtml(r.label)}</option>`).join('')}
          </select>
        </div>
        <div class="moments-grid">
          ${filteredMoments.map(m => `
            <button class="moment-chip ${m.anchorIdx === t.anchorIdx ? 'active' : ''}" data-midx="${m.anchorIdx}">
              <div class="row-between text-xs">
                <strong class="tabular">${m.date}</strong>
                <span class="badge tint-muted" style="padding:1px 6px;">${escapeHtml(m.regimeLabel)}</span>
              </div>
              <div class="row-between text-xs text-muted tabular" style="margin-top:6px;">
                <span>${fmtPrice(m.price, ds.meta.digits)} · COT ${m.pct}%</span>
                ${t.maskFuture ? '<span>已遮蔽</span>' : `<span class="font-bold ${m.fwd4Pct >= 0 ? 'text-success' : 'text-error'}">4W ${m.fwd4Pct >= 0 ? '+' : ''}${m.fwd4Pct}%</span>`}
              </div>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    renderOverviewSvg($('#tl-overview-svg'), ds, t.anchorIdx, t.maskFuture, async pickedIdx => {
      stopTimelinePlay();
      t.anchorIdx = pickedIdx;
      t.hoverIdx = null;
      await fetchTimelineDiagnosis();
      renderTimelineView();
    });

    const renderDetail = () => renderDualChart({
      svgEl: $('#tl-svg'),
      legendEl: $('#tl-legend'),
      readoutEl: $('#tl-readout'),
      pre: preRows,
      post: postRows,
      reserveFogSlots: fogSlots,
      assetMeta: ds.meta,
      mode: t.chartMode,
      isMasked: false,
      hoverIdx: t.hoverIdx,
      onHover: ni => { t.hoverIdx = ni; renderDetail(); }
    });
    renderDetail();

    $$('#tl-asset-group .seg-btn').forEach(b => { b.onclick = () => loadTimelineAsset(b.dataset.aid); });
    $('#tl-mask-btn').onclick = () => { t.maskFuture = !t.maskFuture; renderTimelineView(); };
    $('#tl-m4').onclick = () => { stopTimelinePlay(); stepTimeline(-4); };
    $('#tl-m1').onclick = () => { stopTimelinePlay(); stepTimeline(-1); };
    $('#tl-p1').onclick = () => { stopTimelinePlay(); stepTimeline(1); };
    $('#tl-p4').onclick = () => { stopTimelinePlay(); stepTimeline(4); };
    $('#tl-play').onclick = () => {
      if (t.playTimer) { stopTimelinePlay(); renderTimelineView(); }
      else {
        t.maskFuture = true;
        t.playTimer = setInterval(() => stepTimeline(1), 1400);
        renderTimelineView();
      }
    };
    $('#tl-copy-packet').onclick = async () => {
      const txt = buildReviewPacket({
        modeLabel: t.maskFuture ? '5年时间轴回放（遮蔽未来态）' : '5年时间轴全景复盘',
        assetMeta: ds.meta,
        preRows,
        postRows,
        council: t.council
      });
      const ok = await copyTextSafe(txt);
      showToast(ok ? `📋 已复制 ${anchor.d} 节点复盘包（${txt.length} 字），直接粘贴提问！` : '复制失败');
    };
    $('#tl-slider').onchange = async e => {
      stopTimelinePlay();
      t.anchorIdx = Number(e.target.value);
      t.hoverIdx = null;
      await fetchTimelineDiagnosis();
      renderTimelineView();
    };
    $$('#tl-mode-group .seg-btn').forEach(btn => {
      btn.onclick = () => {
        t.chartMode = btn.dataset.mode;
        $$('#tl-mode-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.mode === t.chartMode));
        renderDetail();
      };
    });
    $('#tl-ma-btn').onclick = () => { app.showMaOverlay = !app.showMaOverlay; renderTimelineView(); };
    $$('#view-timeline .council-card').forEach(card => {
      card.onclick = async () => {
        t.spotlightId = card.dataset.councilId;
        await fetchTimelineDiagnosis();
        renderTimelineView();
      };
    });
    $('#tl-moment-filter').onchange = e => { t.momentFilter = e.target.value; renderTimelineView(); };
    $$('#view-timeline .moment-chip').forEach(btn => {
      btn.onclick = async () => {
        stopTimelinePlay();
        t.anchorIdx = Number(btn.dataset.midx);
        t.hoverIdx = null;
        await fetchTimelineDiagnosis();
        renderTimelineView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });
  }

  // ==========================================================
  // VIEW 3: 当下实战区 (Live Desk)
  // ==========================================================
  function updateLiveSubmitGate() {
    const L = app.live;
    const len = L.invalidation.trim().length;
    const invOk = len >= 6;
    const ready = !!(L.pickedOpt && invOk);

    const statusEl = $('#live-inv-status');
    const hintEl = $('#live-inv-hint');
    const boxEl = $('#live-inv-box');
    const btnEl = $('#btn-submit-live');

    if (statusEl) {
      statusEl.className = `font-bold tabular ${invOk ? 'text-success' : 'text-warning'}`;
      statusEl.textContent = invOk ? `✓ 已解锁 (${len}字)` : `需 ≥6 字 (${len}/6)`;
    }
    if (boxEl) boxEl.classList.toggle('unlocked', invOk);
    if (hintEl) {
      hintEl.className = `text-xs ${invOk ? 'text-success' : 'text-warning'}`;
      hintEl.textContent = invOk
        ? '✅ 已满足可观测证伪门槛，选定方向后即可入账'
        : '写下一句可观测的改判条件（≥6字）即可解锁入账';
    }
    if (btnEl) btnEl.disabled = !ready;
  }

  async function loadLiveView() {
    $('#view-live').innerHTML = `<div class="card text-muted">加载最新一期官方 COT 与五大神圆桌会诊...</div>`;
    try {
      app.live.data = await apiGet(`/api/live?analyst=${app.analystId}`);
      app.live.spotlightId = app.analystId;
      app.live.spotlightDiag = null;
      renderLiveView();
    } catch (err) {
      $('#view-live').innerHTML = `<div class="card text-error">加载失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function renderLiveView() {
    const el = $('#view-live');
    const L = app.live;
    if (!L.data) return;
    const card = L.data.liveCards[L.assetId];
    const assets = Object.values(L.data.liveCards);
    if (!card) return;
    const diag = L.spotlightDiag || card.diagnosis;
    const canSubmit = !!(L.pickedOpt && L.invalidation.trim().length >= 6);

    el.innerHTML = `
      <div class="card row-between">
        <div class="row">
          <span class="pulse-dot"></span>
          <span class="font-bold">📡 当下实战区 · 最新官方周报与跨资产现场（截至 ${card.anchor.d}）</span>
        </div>
        <div class="seg-group" id="live-asset-group">
          ${assets.map(c => `<button class="seg-btn ${c.asset.id === L.assetId ? 'active' : ''}" data-aid="${c.asset.id}">${escapeHtml(c.asset.shortName)}</button>`).join('')}
        </div>
      </div>

      ${buildKpiHtml(card.anchor, card.asset, false)}

      <div class="card stack" style="gap:10px;">
        ${buildChartToolbarHtml('live-mode-group', L.chartMode, 'live-ma-btn')}
        <div id="live-readout" class="readout-strip"></div>
        <div class="svg-wrap"><svg id="live-svg" viewBox="0 0 860 404" class="svg-chart"></svg></div>
        <div id="live-legend" class="legend-row"></div>
      </div>

      ${buildCouncilHtml(card.council, L.spotlightId || app.analystId, null)}
      ${buildAnalystCardsHtml(diag)}

      <div class="card stack" style="gap:12px;">
        <div class="row-between">
          <div class="font-bold">📝 下注未来 4 周走势并正式记账（持久化入库）</div>
          <div class="row">
            <span class="text-xs text-muted">锚点：${card.asset.name} @ ${fmtPrice(card.anchor.p, card.asset.digits)} (${card.anchor.d})</span>
            <button id="live-copy-packet" class="btn btn-sm">📋 复制当下盘面复盘包</button>
          </div>
        </div>
        <div class="grid-3">
          ${card.diagnosis.options.map(opt => `
            <button class="bet-option ${L.pickedOpt === opt.id ? 'selected' : ''}" data-opt="${opt.id}">
              <div class="row-between">
                <strong class="text-sm">${escapeHtml(opt.tag)}</strong>
                ${L.pickedOpt === opt.id ? '<span class="text-xs font-bold text-primary">● 已选</span>' : ''}
              </div>
              <div class="text-xs text-muted">${escapeHtml(opt.summary)}</div>
            </button>
          `).join('')}
        </div>
        ${buildLogicPickerHtml(L.logicTags, false, 'live-ltag')}
        ${buildInvalidationBoxHtml({
          boxId: 'live-inv-box',
          inputId: 'live-invalidation-input',
          statusId: 'live-inv-status',
          hintId: 'live-inv-hint',
          chipClass: 'live-ichip',
          value: L.invalidation,
          disabled: false,
          lockedHint: '写下一句可观测的改判条件（≥6字）即可解锁入账'
        })}
        <div class="row" style="gap:10px;">
          <input id="live-note" class="input" style="flex:1;" placeholder="可选补充：记录你的交叉验证逻辑（例如：Ole 见底但 CTA 空头排列，押注二次探底）..." value="${escapeHtml(L.note)}" />
          <button id="btn-submit-live" class="btn btn-success" ${canSubmit ? '' : 'disabled'}>正式入账 · 追踪 4 周</button>
        </div>
      </div>

      <div class="card stack" style="gap:10px;">
        <div class="row-between">
          <span class="font-bold">🎯 实战押注追踪看板（共 ${L.data.liveBets.length} 笔）</span>
          <span class="text-xs text-muted">每周更新官方数据后自动刷新浮盈、MAE/MFE 与到期结算</span>
        </div>
        ${L.data.liveBets.length === 0 ? `<div class="text-xs text-muted">暂无实战押注。</div>` : `
          <div class="stack" style="gap:8px;">
            ${L.data.liveBets.map(bet => {
              const lp = bet.liveProgress;
              const chg = lp ? lp.currentChgPct : 0;
              const statusBadge = lp?.settled
                ? `<span class="badge ${lp.userWon ? 'tint-success' : 'tint-error'}">${lp.userWon ? '已到期 · 命中 ✓' : '已到期 · 复盘 ✗'}</span>`
                : `<span class="badge tint-primary">追踪中 · 第 ${lp?.weeksElapsed ?? 0} / 4 周</span>`;
              return `
                <div class="card-flat stack" style="gap:6px;">
                  <div class="row-between">
                    <div class="row">
                      ${statusBadge}
                      <strong>${escapeHtml(bet.assetName)}</strong>
                      <span class="text-xs text-muted tabular">锚点 ${bet.anchorDate} @ $${bet.anchorPrice}（净多 ${fmtNum(bet.mmNet)} / ${bet.pct52}% 分位）</span>
                    </div>
                    <span class="text-xs text-muted">到期日：${bet.targetReviewDate || '—'}</span>
                  </div>
                  <div class="row-between text-xs">
                    <span>你的押注：<strong>${escapeHtml(bet.userPickLabel)}</strong> ${bet.councilState ? `| 当时圆桌：${escapeHtml(bet.councilState)}` : ''}</span>
                    ${lp ? `<span class="tabular">截至 ${lp.latestDate}：<strong>$${lp.latestPrice}</strong> (<strong class="${chg >= 0 ? 'text-success' : 'text-error'}">${chg >= 0 ? '+' : ''}${chg}%</strong>) · 净多 ${fmtNum(lp.latestMmNet)} (${lp.latestPct52}%)</span>` : ''}
                  </div>
                  ${lp?.settled && lp.userMaePct !== undefined ? `
                    <div class="text-xs tabular">
                      期内路径：MAE <strong class="text-warning">${fmtPct(lp.userMaePct)}</strong> / MFE <strong class="text-success">${fmtPct(lp.userMfePct)}</strong>
                    </div>
                  ` : ''}
                  ${lp?.pathWarning ? `<div class="path-warning-box">${escapeHtml(lp.pathWarning)}</div>` : ''}
                  ${bet.invalidation ? `<div class="text-xs"><strong>🚨 改判条件：</strong>${escapeHtml(bet.invalidation)}</div>` : ''}
                  ${Array.isArray(bet.logicTags) && bet.logicTags.length ? `<div class="row" style="gap:5px;">${bet.logicTags.map(t => `<span class="badge tint-primary" style="padding:1px 7px; font-weight:600;">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
                  ${bet.note ? `<div class="text-xs text-muted">📝 ${escapeHtml(bet.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    const renderChart = () => renderDualChart({
      svgEl: $('#live-svg'),
      legendEl: $('#live-legend'),
      readoutEl: $('#live-readout'),
      pre: card.pre,
      post: [],
      reserveFogSlots: 0,
      assetMeta: card.asset,
      mode: L.chartMode,
      isMasked: false,
      hoverIdx: L.hoverIdx,
      onHover: ni => { L.hoverIdx = ni; renderChart(); }
    });
    renderChart();

    $$('#live-asset-group .seg-btn').forEach(b => {
      b.onclick = () => {
        L.assetId = b.dataset.aid;
        L.hoverIdx = null;
        L.pickedOpt = null;
        L.logicTags = [];
        L.invalidation = '';
        L.note = '';
        L.spotlightId = app.analystId;
        L.spotlightDiag = null;
        renderLiveView();
      };
    });
    $$('#live-mode-group .seg-btn').forEach(btn => {
      btn.onclick = () => {
        L.chartMode = btn.dataset.mode;
        $$('#live-mode-group .seg-btn').forEach(x => x.classList.toggle('active', x.dataset.mode === L.chartMode));
        renderChart();
      };
    });
    $('#live-ma-btn').onclick = () => { app.showMaOverlay = !app.showMaOverlay; renderLiveView(); };
    $$('#view-live .council-card').forEach(cEl => {
      cEl.onclick = async () => {
        const mid = cEl.dataset.councilId;
        const res = await apiGet(`/api/diagnose?asset=${L.assetId}&anchorIdx=${card.anchorIdx}&analyst=${mid}`);
        L.spotlightId = mid;
        L.spotlightDiag = res.diagnosis;
        renderLiveView();
      };
    });
    $$('#view-live .bet-option').forEach(btn => {
      btn.onclick = () => { L.pickedOpt = btn.dataset.opt; renderLiveView(); };
    });
    $$('#view-live .live-ltag').forEach(btn => {
      btn.onclick = () => {
        const tag = btn.dataset.ltag;
        const idx = L.logicTags.indexOf(tag);
        if (idx >= 0) L.logicTags.splice(idx, 1);
        else L.logicTags.push(tag);
        renderLiveView();
      };
    });
    $$('#view-live .live-ichip').forEach(btn => {
      btn.onclick = () => {
        L.invalidation = appendInvalidationChip(L.invalidation, btn.dataset.ichip);
        const inp = $('#live-invalidation-input');
        if (inp) {
          inp.value = L.invalidation;
          inp.focus();
        }
        updateLiveSubmitGate();
      };
    });
    const liveInvInp = $('#live-invalidation-input');
    if (liveInvInp) {
      liveInvInp.oninput = e => {
        L.invalidation = e.target.value;
        updateLiveSubmitGate();
      };
    }

    $('#live-copy-packet').onclick = async () => {
      const picked = L.pickedOpt ? card.diagnosis.options.find(o => o.id === L.pickedOpt) : null;
      const txt = buildReviewPacket({
        modeLabel: '当下最新实战盘面',
        assetMeta: card.asset,
        preRows: card.pre,
        postRows: [],
        council: card.council,
        userPick: L.pickedOpt,
        userPickLabel: picked ? picked.tag : null,
        logicTags: L.logicTags,
        invalidation: L.invalidation,
        note: L.note
      });
      const ok = await copyTextSafe(txt);
      showToast(ok ? `📋 已复制当下盘面复盘包（${txt.length} 字），直接粘贴推演！` : '复制失败');
    };
    $('#live-note').oninput = e => { L.note = e.target.value; };
    $('#btn-submit-live').onclick = async () => {
      if (!L.pickedOpt) return;
      if (L.invalidation.trim().length < 6) {
        showToast('写下一句可观测的改判条件（≥6字）即可解锁入账');
        const inp = $('#live-invalidation-input');
        if (inp) inp.focus();
        return;
      }
      const picked = card.diagnosis.options.find(o => o.id === L.pickedOpt);
      try {
        await apiPost('/api/journal', {
          assetId: L.assetId,
          analystId: app.analystId,
          userPick: L.pickedOpt,
          userPickLabel: picked ? picked.tag : L.pickedOpt,
          logicTags: L.logicTags,
          invalidation: L.invalidation,
          note: L.note
        });
        L.pickedOpt = null;
        L.logicTags = [];
        L.invalidation = '';
        L.note = '';
        showToast('✅ 已写入战绩本！');
        await loadLiveView();
        refreshBootstrapQuiet();
      } catch (err) {
        showToast(`保存失败：${err.message}`);
      }
    };
  }

  // ==========================================================
  // VIEW 4: 战绩本 & 五大神 5 年实证竞技场
  // ==========================================================
  async function loadJournalView() {
    $('#view-journal').innerHTML = `<div class="card text-muted">加载复盘战绩本与五大神 5 年实证竞技场...</div>`;
    try {
      app.journal.data = await apiGet('/api/journal');
      renderJournalView();
    } catch (err) {
      $('#view-journal').innerHTML = `<div class="card text-error">加载失败：${escapeHtml(err.message)}</div>`;
    }
  }

  function renderJournalView() {
    const el = $('#view-journal');
    const J = app.journal;
    const data = J.data;
    const bs = app.bootstrap;
    if (!data || !bs) return;

    const s = data.summary;
    const audit = bs.arenaAudit || { leaderboard: [], councilStats: [] };
    const activeAnalysts = bs.analysts.filter(a => a.status === 'active');
    const inspectStats = bs.regimeStatsByAnalyst?.[J.inspectAnalystId] || bs.historicalStats;
    const filtered = data.entries.filter(e => J.filter === 'all' || e.mode === J.filter);

    el.innerHTML = `
      <div class="kpi-grid">
        <div class="card kpi-card">
          <div class="text-xs text-muted">历史盲盒累计复盘</div>
          <div class="tabular font-bold kpi-val" style="margin-top:4px;">${s.blindCount} 局</div>
          <div class="text-xs text-muted">实战追踪：${s.liveCount} 笔</div>
        </div>
        <div class="card kpi-card">
          <div class="text-xs text-muted">你的盲判胜率</div>
          <div class="tabular font-bold text-primary kpi-val" style="margin-top:4px;">${s.userHitRatePct}%</div>
          <div class="text-xs text-muted">命中 ${s.userHits} / ${s.blindCount} 局</div>
        </div>
        <div class="card kpi-card">
          <div class="text-xs text-muted">同期主视角大神胜率</div>
          <div class="tabular font-bold text-success kpi-val" style="margin-top:4px;">${s.oleHitRatePct}%</div>
          <div class="text-xs text-muted">命中 ${s.oleHits} / ${s.blindCount} 局</div>
        </div>
        <div class="card kpi-card">
          <div class="text-xs text-muted">已启用实战交易员</div>
          <div class="tabular font-bold kpi-val" style="margin-top:4px;">${activeAnalysts.length} 位</div>
          <div class="text-xs text-muted">覆盖 5 年 × 4 品种</div>
        </div>
      </div>

      ${Array.isArray(s.byLogicTag) && s.byLogicTag.length ? `
        <div class="card stack" style="gap:10px;">
          <div>
            <div class="font-bold">🧠 我的押注逻辑胜率统计（盲盒实测）</div>
            <div class="text-xs text-muted">看清你靠哪类逻辑做判断最准、哪类逻辑容易踩坑。</div>
          </div>
          <div class="row" style="gap:8px;">
            ${s.byLogicTag.map(x => `
              <div class="card-flat row" style="padding:7px 11px; gap:8px;">
                <strong class="text-xs">#${escapeHtml(x.tag)}</strong>
                <span class="badge ${x.hitRatePct >= 50 ? 'tint-success' : 'tint-warning'} tabular">${x.hitRatePct}% (${x.wins}/${x.count})</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="card stack" style="gap:10px;">
        <div>
          <div class="font-bold">🏆 MacroVoices 五大实战高手 · 5 年全样本无前瞻同台实证榜</div>
          <div class="text-xs text-muted">统计每位高手主动开火后 4 周的真实市场表现——直接看谁善攻、谁善守、谁在哪类商品上最准。</div>
        </div>
        <div class="table-scroll">
          <table class="data-table tabular">
            <thead>
              <tr>
                <th>实战交易员 / 流派</th>
                <th>5年开火周数</th>
                <th>方向胜率</th>
                <th>严格命中</th>
                <th>喊多后4周均益</th>
                <th>喊空后4周均益</th>
                <th>最佳适配品种</th>
              </tr>
            </thead>
            <tbody>
              ${audit.leaderboard.map(row => `
                <tr>
                  <td>
                    <strong>${escapeHtml(row.name)}</strong>
                    <div class="text-xs text-muted">${escapeHtml(row.styleTag)}</div>
                  </td>
                  <td>${row.activeCalls} 周</td>
                  <td><strong class="${row.directionalWinRatePct >= 52 ? 'text-success' : 'text-primary'}">${row.directionalWinRatePct}%</strong></td>
                  <td>${row.strictHitRatePct}%</td>
                  <td class="font-bold ${row.avgBull4wPct >= 0 ? 'text-success' : 'text-error'}">${row.avgBull4wPct >= 0 ? '+' : ''}${row.avgBull4wPct}% <span class="text-xs text-muted">(${row.bullCalls}次)</span></td>
                  <td class="font-bold ${row.avgBear4wPct <= 0 ? 'text-success' : 'text-warning'}">${row.avgBear4wPct >= 0 ? '+' : ''}${row.avgBear4wPct}% <span class="text-xs text-muted">(${row.bearCalls}次)</span></td>
                  <td><span class="badge tint-muted">${escapeHtml(row.bestAsset)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card stack" style="gap:10px;">
        <div>
          <div class="font-bold">🏛️ 五维圆桌「多派共振 vs 快慢交锋」5 年实证规律</div>
          <div class="text-xs text-muted">检验交叉验证核心价值：多维度达成一致或正面对冲时，后 4 周真实赔率如何变化？</div>
        </div>
        <div class="table-scroll">
          <table class="data-table tabular">
            <thead>
              <tr>
                <th>圆桌会诊状态</th>
                <th>出现周数</th>
                <th>后4周均涨跌</th>
                <th>方向兑现胜率 / 左右交锋裁决</th>
              </tr>
            </thead>
            <tbody>
              ${audit.councilStats.map(c => `
                <tr>
                  <td><strong>${escapeHtml(c.label)}</strong></td>
                  <td>${c.count} 周</td>
                  <td class="font-bold ${c.avgFwd4Pct >= 0 ? 'text-success' : 'text-error'}">${c.avgFwd4Pct >= 0 ? '+' : ''}${c.avgFwd4Pct}%</td>
                  <td>
                    ${c.directionalWinPct !== null
                      ? `<strong>${c.directionalWinPct}%</strong> 方向兑现`
                      : `<span class="text-xs">${escapeHtml(c.clashDetail || '多空拉锯剧烈，适合等价格确认')}</span>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card stack" style="gap:10px;">
        <div class="row-between">
          <div>
            <div class="font-bold">🔬 单人细分招式体检表</div>
            <div class="text-xs text-muted">切换查看五位交易员各自的微观场景历史胜率</div>
          </div>
          <div class="seg-group" id="j-inspect-group">
            ${activeAnalysts.map(a => `<button class="seg-btn ${J.inspectAnalystId === a.id ? 'active' : ''}" data-aid="${a.id}">${escapeHtml(a.name.split(' ')[0])}</button>`).join('')}
          </div>
        </div>
        <div class="table-scroll">
          <table class="data-table tabular">
            <thead>
              <tr>
                <th>细分触发招式 (Regime)</th>
                <th>历史样本数</th>
                <th>后 4 周均涨跌</th>
                <th>严格条件命中率</th>
              </tr>
            </thead>
            <tbody>
              ${(inspectStats?.byRegime || []).map(r => `
                <tr>
                  <td><strong>${escapeHtml(r.regimeLabel)}</strong></td>
                  <td>${r.count} 次</td>
                  <td class="font-bold ${r.avgFwd4Pct >= 0 ? 'text-success' : 'text-error'}">${r.avgFwd4Pct >= 0 ? '+' : ''}${r.avgFwd4Pct}%</td>
                  <td><strong class="${r.hitRatePct >= 45 ? 'text-success' : 'text-warning'}">${r.hitRatePct}%</strong> <span class="text-xs text-muted">(${r.hits}/${r.count})</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card stack" style="gap:12px;">
        <div class="row-between">
          <div class="row">
            <span class="font-bold">📒 我的复盘与实战账本</span>
            <div class="seg-group" id="j-filter-group">
              <button class="seg-btn ${J.filter === 'all' ? 'active' : ''}" data-f="all">全部 (${data.entries.length})</button>
              <button class="seg-btn ${J.filter === 'blind' ? 'active' : ''}" data-f="blind">历史盲盒 (${s.blindCount})</button>
              <button class="seg-btn ${J.filter === 'live' ? 'active' : ''}" data-f="live">当下实战 (${s.liveCount})</button>
            </div>
          </div>
          <div class="row">
            <button id="btn-backup-json" class="btn btn-sm" title="导出 JSON 备份，便于手机与电脑同步">💾 备份 JSON</button>
            <button id="btn-restore-json" class="btn btn-sm" title="从 JSON 备份合并恢复战绩">📥 恢复 JSON</button>
            <input id="j-import-file" type="file" accept=".json,application/json" class="hidden" />
            <button id="btn-export-md" class="btn btn-sm">⬇️ 导出 Markdown 复盘笔记</button>
          </div>
        </div>

        ${filtered.length === 0 ? `<div class="text-xs text-muted">暂无记录。${STATIC_ENGINE ? '（静态版战绩安全存储在当前浏览器 localStorage，可随时使用上方「备份/恢复 JSON」跨设备同步）' : ''}</div>` : `
          <div class="stack" style="gap:8px;">
            ${filtered.map(e => {
              const isBlind = e.mode === 'blind';
              const o = e.outcome;
              const lp = e.liveProgress;
              const maeVal = o?.userMaePct !== undefined ? o.userMaePct : (lp?.settled ? lp.userMaePct : undefined);
              const mfeVal = o?.userMfePct !== undefined ? o.userMfePct : (lp?.settled ? lp.userMfePct : undefined);
              const pathWarn = o?.pathWarning || lp?.pathWarning;
              return `
                <div class="card-flat stack" style="gap:6px;">
                  <div class="row-between">
                    <div class="row">
                      <span class="badge ${isBlind ? 'tint-warning' : 'tint-success'}">${isBlind ? '🎲 盲盒' : '📡 实战'}</span>
                      <strong>${escapeHtml(e.assetName)} @ ${e.anchorDate}</strong>
                      <span class="badge tint-muted">${escapeHtml(e.regimeLabel || '')}</span>
                      ${e.councilState ? `<span class="badge tint-primary">${escapeHtml(e.councilState)}</span>` : ''}
                      ${o ? `<span class="badge ${o.userWon ? 'tint-success' : 'tint-error'}">你 ${o.userWon ? '✓' : '✗'} · 4周 ${o.fwd4Pct >= 0 ? '+' : ''}${o.fwd4Pct}%</span>` : ''}
                      ${lp ? `<span class="badge tint-primary">第 ${lp.weeksElapsed}/4 周 · $${lp.latestPrice} (${lp.currentChgPct >= 0 ? '+' : ''}${lp.currentChgPct}%)</span>` : ''}
                      ${maeVal !== undefined ? `<span class="badge tint-muted tabular">MAE ${fmtPct(maeVal)} / MFE ${fmtPct(mfeVal)}</span>` : ''}
                    </div>
                    <div class="row">
                      ${e.anchorIdx !== undefined ? `<button class="btn btn-sm btn-ghost j-jump" data-aid="${e.assetId}" data-idx="${e.anchorIdx}">🕰️ 时间轴重看</button>` : ''}
                      <button class="btn btn-sm btn-ghost j-del" data-id="${escapeHtml(e.id)}">删除</button>
                    </div>
                  </div>
                  <div class="text-xs text-muted tabular">
                    锚点 $${e.anchorPrice} · MM 净多 ${fmtNum(e.mmNet)} (${e.pct52}%) · 你的判断：<strong>${escapeHtml(e.userPickLabel || DIR_LABELS[e.userPick])}</strong>
                  </div>
                  ${e.invalidation ? `<div class="text-xs"><strong>🚨 改判条件：</strong>${escapeHtml(e.invalidation)}</div>` : ''}
                  ${pathWarn ? `<div class="path-warning-box">${escapeHtml(pathWarn)}</div>` : ''}
                  ${Array.isArray(e.logicTags) && e.logicTags.length ? `<div class="row" style="gap:5px;">${e.logicTags.map(t => `<span class="badge tint-primary" style="padding:1px 7px; font-weight:600;">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}
                  ${e.note ? `<div class="text-xs text-muted">📝 ${escapeHtml(e.note)}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>

      <div class="card stack" style="gap:12px;">
        <div>
          <div class="font-bold">🧩 MacroVoices 实战高手图鉴（5 位已激活 + 2 位衍生品/长线插槽）</div>
          <div class="text-xs text-muted">所有策略均严守无前瞻约束模块化封装于 <code class="mono">analysts/</code> 目录。</div>
        </div>
        <div class="grid-2">
          ${bs.analysts.map(a => `
            <div class="card-flat stack" style="gap:8px;">
              <div class="row-between">
                <div>
                  <div class="font-bold">${a.status === 'active' ? '🎯' : '🔌'} ${escapeHtml(a.name)}</div>
                  <div class="text-xs text-muted">${escapeHtml(a.title)}</div>
                </div>
                <span class="badge ${a.status === 'active' ? 'tint-success' : 'tint-muted'}">${a.status === 'active' ? '已激活参战' : '进阶插槽'}</span>
              </div>
              <div class="text-xs text-muted" style="line-height:1.55;">${escapeHtml(a.methodology.summary)}</div>
              <div class="text-xs"><strong class="text-success">核心长板：</strong>${escapeHtml(a.methodology.strengths.join('；'))}</div>
              <div class="text-xs"><strong class="text-warning">天然盲区：</strong>${escapeHtml(a.methodology.blindSpots.join('；'))}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    $$('#j-inspect-group .seg-btn').forEach(b => {
      b.onclick = () => { J.inspectAnalystId = b.dataset.aid; renderJournalView(); };
    });
    $$('#j-filter-group .seg-btn').forEach(b => {
      b.onclick = () => { J.filter = b.dataset.f; renderJournalView(); };
    });

    const expMdBtn = $('#btn-export-md');
    if (expMdBtn) {
      expMdBtn.onclick = async () => {
        if (STATIC_ENGINE) {
          const out = await STATIC_ENGINE.handle('GET', '/api/journal/export.md');
          downloadTextFile(out.filename || 'macro-arena-journal.md', out.markdown, 'text/markdown;charset=utf-8');
          showToast('⬇️ 已导出 Markdown 复盘笔记');
        } else {
          window.location.href = '/api/journal/export.md';
        }
      };
    }

    const bakBtn = $('#btn-backup-json');
    if (bakBtn) {
      bakBtn.onclick = () => {
        const payload = {
          version: 1,
          exportedAt: new Date().toISOString(),
          entries: data.entries || []
        };
        const day = new Date().toISOString().slice(0, 10);
        downloadTextFile(`macro-arena-journal-${day}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
        showToast(`💾 已导出 ${data.entries.length} 条战绩 JSON 备份`);
      };
    }

    const resBtn = $('#btn-restore-json');
    const fileInp = $('#j-import-file');
    if (resBtn && fileInp) {
      resBtn.onclick = () => fileInp.click();
      fileInp.onchange = async e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const txt = await file.text();
          const parsed = JSON.parse(txt);
          const result = await apiPost('/api/journal/import', parsed);
          showToast(`📥 已合并导入 ${result.added} 条记录（当前共 ${result.total} 条）`);
          await loadJournalView();
          refreshBootstrapQuiet();
        } catch (err) {
          showToast(`恢复失败：${err.message}`);
        } finally {
          fileInp.value = '';
        }
      };
    }

    $$('#view-journal .j-jump').forEach(b => {
      b.onclick = () => openTimelineAt(b.dataset.aid, Number(b.dataset.idx), false);
    });
    $$('#view-journal .j-del').forEach(b => {
      b.onclick = async () => {
        await apiDelete(`/api/journal/${encodeURIComponent(b.dataset.id)}`);
        showToast('已删除该条复盘记录');
        await loadJournalView();
        refreshBootstrapQuiet();
      };
    });
  }

  // ==========================================================
  // Global Navigation & Bootstrap
  // ==========================================================
  function populateGlobalAnalystSelect() {
    const sel = $('#global-analyst-sel');
    if (!sel || !app.bootstrap) return;
    const actives = app.bootstrap.analysts.filter(a => a.status === 'active');
    sel.innerHTML = actives.map(a => `<option value="${a.id}" ${a.id === app.analystId ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
    sel.onchange = async e => {
      app.analystId = e.target.value;
      app.journal.inspectAnalystId = app.analystId;
      const mode = defaultChartModeForAnalyst(app.analystId);
      app.blind.chartMode = mode;
      app.timeline.chartMode = mode;
      app.live.chartMode = mode;
      app.blind.regimeFilter = 'all';
      app.timeline.momentFilter = 'all';
      app.bootstrap = await apiGet(`/api/bootstrap?analyst=${app.analystId}`);
      updateTopMeta();
      if (app.view === 'blind') await drawBlindCase();
      else if (app.view === 'timeline') await loadTimelineAsset(app.timeline.assetId, app.timeline.anchorIdx);
      else if (app.view === 'live') await loadLiveView();
      else if (app.view === 'journal') renderJournalView();
    };
  }

  function switchView(viewName, triggerLoad = true) {
    stopTimelinePlay();
    app.view = viewName;
    $$('#main-nav .nav-tab').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
    ['blind', 'timeline', 'live', 'journal'].forEach(v => {
      $(`#view-${v}`).classList.toggle('hidden', v !== viewName);
    });
    if (!triggerLoad) return;
    if (viewName === 'blind' && !app.blind.currentCase) drawBlindCase();
    if (viewName === 'timeline') loadTimelineAsset(app.timeline.assetId, app.timeline.anchorIdx);
    if (viewName === 'live') loadLiveView();
    if (viewName === 'journal') loadJournalView();
  }

  async function refreshBootstrapQuiet() {
    try {
      app.bootstrap = await apiGet(`/api/bootstrap?analyst=${app.analystId}`);
      updateTopMeta();
    } catch (_) {}
  }

  function updateTopMeta() {
    const bs = app.bootstrap;
    if (!bs) return;
    const first = bs.assets[0];
    const rangeTxt = first ? `${first.range[0]} ~ ${first.range[1]} (${first.count}周 × 4商品 + H.4.1管道/TIPS/DXY/VIX)` : '未加载数据';
    $('#top-meta').textContent = `${rangeTxt} · 战绩本 ${bs.journalSummary.totalEntries} 条`;

    if (STATIC_ENGINE) {
      const btn = $('#btn-refresh');
      if (btn) {
        const shortDate = bs.updatedAt ? bs.updatedAt.slice(2, 10) : '周更版';
        btn.textContent = `📅 ${shortDate}`;
        btn.classList.add('btn-ghost');
        btn.title = '每周六由 GitHub Actions 自动刷新官方数据';
      }
    }
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0f17' : '#f3f6fb');
  }

  async function init() {
    const savedTheme = localStorage.getItem('macro-arena-theme-v2') || 'light';
    applyTheme(savedTheme);
    $('#btn-theme').onclick = () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem('macro-arena-theme-v2', next);
    };

    $$('#main-nav .nav-tab').forEach(b => {
      b.onclick = () => switchView(b.dataset.view, true);
    });

    $('#btn-refresh').onclick = async () => {
      if (STATIC_ENGINE) {
        showToast('每周六由 GitHub Actions 自动刷新官方数据');
        return;
      }
      const btn = $('#btn-refresh');
      btn.disabled = true;
      btn.textContent = '⏳ 拉取中...';
      try {
        await apiPost('/api/refresh', {});
        app.timeline.cache = {};
        app.bootstrap = await apiGet(`/api/bootstrap?analyst=${app.analystId}`);
        updateTopMeta();
        showToast('✅ 已同步最新官方 CFTC 与跨资产数据！');
        if (app.view === 'live') await loadLiveView();
        else if (app.view === 'timeline') await loadTimelineAsset(app.timeline.assetId);
        else if (app.view === 'journal') await loadJournalView();
      } catch (err) {
        showToast(`刷新失败：${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = '🔄 刷新';
      }
    };

    try {
      app.bootstrap = await apiGet(`/api/bootstrap?analyst=${app.analystId}`);
      populateGlobalAnalystSelect();
      updateTopMeta();
      await drawBlindCase();
    } catch (err) {
      $('#view-blind').innerHTML = `<div class="card text-error">初始化失败：${escapeHtml(err.message)}</div>`;
    }
  }

  init();
})();
