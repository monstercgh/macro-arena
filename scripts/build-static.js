/**
 * Macro Arena · 纯前端静态化打包脚本（纯 Node.js 原生，零外部依赖）
 * 将 analysts/*.js 策略引擎与静态 API 引擎打包至 docs/static-engine.js，
 * 并同步生成可在 GitHub Pages 零后端运行的完整 docs/ 静态站点。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ANALYSTS_DIR = path.join(ROOT, 'analysts');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_FILE = path.join(ROOT, 'data', 'market_data.json');
const DOCS_DIR = path.join(ROOT, 'docs');

const ANALYST_MODULES = [
  'ole-hansen',
  'joseph-wang',
  'darius-dale',
  'cta-trend',
  'tony-greer',
  'registry'
];

function buildModuleBundle() {
  const parts = [];
  for (const modName of ANALYST_MODULES) {
    const filePath = path.join(ANALYSTS_DIR, `${modName}.js`);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Missing analyst module: ${filePath}`);
    }
    const src = fs.readFileSync(filePath, 'utf8');
    parts.push(
      `  __define(${JSON.stringify(modName)}, function (module, exports, require) {\n${src}\n  });`
    );
  }
  return parts.join('\n\n');
}

function buildStaticEngineSource() {
  const bundledModules = buildModuleBundle();

  return `/**
 * Macro Arena · 浏览器纯静态引擎（由 scripts/build-static.js 自动生成，请勿手动修改）
 * 内置五维宏观交易员插件 + 圆桌会诊 + 5年无前瞻审计 + MAE/MFE 路径体检 + localStorage 战绩本
 */
(function (globalScope) {
  'use strict';

  const __modules = {};
  function __define(id, fn) {
    const mod = { exports: {} };
    fn(mod, mod.exports, function (reqId) {
      const norm = String(reqId).replace(/^\\.\\//, '').replace(/\\.js$/, '');
      if (!__modules[norm]) throw new Error('Static bundle module not found: ' + reqId);
      return __modules[norm];
    });
    __modules[id] = mod.exports;
  }

${bundledModules}

  const registry = __modules['registry'];
  const { listAnalysts, getAnalyst, diagnoseCouncil, ACTIVE_ANALYSTS } = registry;

  const STORAGE_KEY = 'macro-arena-journal-v1';
  let memoryFallbackStore = {};

  function getStore() {
    try {
      if (typeof globalScope !== 'undefined' && globalScope.localStorage) {
        return globalScope.localStorage;
      }
    } catch (_) {}
    return {
      getItem: k => (Object.prototype.hasOwnProperty.call(memoryFallbackStore, k) ? memoryFallbackStore[k] : null),
      setItem: (k, v) => { memoryFallbackStore[k] = String(v); },
      removeItem: k => { delete memoryFallbackStore[k]; }
    };
  }

  let marketData = null;
  let loadPromise = null;
  let momentsCache = {};
  let arenaAuditCache = null;

  function computeActualDirection(anchorPrice, targetPrice, thresholdPct) {
    const chgPct = Number((((targetPrice - anchorPrice) / anchorPrice) * 100).toFixed(2));
    const dir = chgPct >= thresholdPct ? 'up' : (chgPct <= -thresholdPct ? 'down' : 'chop');
    return { chgPct, dir };
  }

  function cleanZero(num) {
    const n = Number(num.toFixed(2));
    return Object.is(n, -0) ? 0 : n;
  }

  function computePathMetrics(anchorPrice, postSlice, userPick, userWon, assetId) {
    const win4 = Array.isArray(postSlice) ? postSlice.slice(0, 4) : [];
    if (!anchorPrice || win4.length === 0) {
      return { min4wPct: 0, max4wPct: 0, userMaePct: 0, userMfePct: 0, pathWarning: null };
    }
    const chgs = win4.map(r => ((r.p - anchorPrice) / anchorPrice) * 100);
    const min4wPct = cleanZero(Math.min(...chgs));
    const max4wPct = cleanZero(Math.max(...chgs));

    let userMaePct = 0;
    let userMfePct = 0;
    if (userPick === 'up') {
      userMaePct = cleanZero(Math.min(0, min4wPct));
      userMfePct = cleanZero(Math.max(0, max4wPct));
    } else if (userPick === 'down') {
      userMaePct = cleanZero(Math.min(0, -max4wPct));
      userMfePct = cleanZero(Math.max(0, -min4wPct));
    } else {
      userMaePct = cleanZero(-Math.max(Math.abs(min4wPct), Math.abs(max4wPct)));
      userMfePct = 0;
    }

    const maeThreshold = (assetId === 'silver' || assetId === 'crude') ? -5 : -4;
    let pathWarning = null;
    if (userWon && userMaePct <= maeThreshold) {
      pathWarning = '⚠️ 终局虽中，但途中曾现 ' + userMaePct + '% 不利回撤——高杠杆可能已先触发止损！';
    } else if (!userWon && userMfePct >= 3) {
      pathWarning = '中途曾有 +' + userMfePct + '% 浮盈窗口，需复盘止盈与时间窗口假设';
    }

    return { min4wPct, max4wPct, userMaePct, userMfePct, pathWarning };
  }

  function computeArenaFiveYearAudit() {
    const leaderboardMap = {};
    for (const a of ACTIVE_ANALYSTS) {
      leaderboardMap[a.id] = {
        analystId: a.id,
        name: a.name,
        styleTag: a.styleTag,
        activeCalls: 0,
        activeHits: 0,
        bullCalls: 0,
        bullSum4w: 0,
        bullPositive: 0,
        bearCalls: 0,
        bearSum4w: 0,
        bearPositive: 0,
        perAsset: {}
      };
    }

    const councilBuckets = {
      strong_bull_consensus: { label: '🔥 五维强烈看涨共振 (≥3多 : 0空)', count: 0, sum4w: 0, dirWin: 0 },
      lean_bull:             { label: '📈 偏多占优 (≥2多 : 0空)', count: 0, sum4w: 0, dirWin: 0 },
      sharp_clash:           { label: '⚡ 多空流派正面交锋 (快慢变量互搏)', count: 0, sum4w: 0, oleBeatCta: 0, ctaBeatOle: 0, clashSamples: 0, fedBeatOle: 0, oleBeatFed: 0, fedClashSamples: 0 },
      lean_bear:             { label: '📉 偏空防守 (0多 : ≥2空)', count: 0, sum4w: 0, dirWin: 0 },
      strong_bear_consensus: { label: '❄️ 五维强烈看跌共振 (0多 : ≥3空)', count: 0, sum4w: 0, dirWin: 0 }
    };

    for (const [assetId, assetObj] of Object.entries(marketData.assets || {})) {
      const series = assetObj.series || [];
      const thr = (assetId === 'silver' || assetId === 'crude') ? 4.0 : 3.0;
      for (let i = 26; i <= series.length - 5; i++) {
        const cur = series[i];
        const post4 = series[i + 4];
        const res4 = computeActualDirection(cur.p, post4.p, thr);
        const council = diagnoseCouncil(series, i, assetObj.meta);

        for (const m of council.members) {
          const st = leaderboardMap[m.analystId];
          if (!st.perAsset[assetId]) st.perAsset[assetId] = { calls: 0, dirWins: 0 };
          if (m.expectedDir === 'up') {
            st.activeCalls++;
            st.bullCalls++;
            st.bullSum4w += res4.chgPct;
            if (res4.dir === 'up') st.activeHits++;
            if (res4.chgPct > 0) { st.bullPositive++; st.perAsset[assetId].dirWins++; }
            st.perAsset[assetId].calls++;
          } else if (m.expectedDir === 'down') {
            st.activeCalls++;
            st.bearCalls++;
            st.bearSum4w += res4.chgPct;
            if (res4.dir === 'down') st.activeHits++;
            if (res4.chgPct < 0) { st.bearPositive++; st.perAsset[assetId].dirWins++; }
            st.perAsset[assetId].calls++;
          }
        }

        const b = councilBuckets[council.stateType];
        if (b) {
          b.count++;
          b.sum4w += res4.chgPct;
          if (council.stateType === 'strong_bull_consensus' || council.stateType === 'lean_bull') {
            if (res4.chgPct > 0) b.dirWin++;
          } else if (council.stateType === 'strong_bear_consensus' || council.stateType === 'lean_bear') {
            if (res4.chgPct < 0) b.dirWin++;
          } else if (council.stateType === 'sharp_clash') {
            const oleDir = council.members.find(x => x.analystId === 'ole-hansen')?.expectedDir;
            const ctaDir = council.members.find(x => x.analystId === 'cta-trend')?.expectedDir;
            const fedDir = council.members.find(x => x.analystId === 'joseph-wang')?.expectedDir;
            const actualSign = res4.chgPct > 0 ? 'up' : (res4.chgPct < 0 ? 'down' : 'flat');
            if ((oleDir === 'up' && ctaDir === 'down') || (oleDir === 'down' && ctaDir === 'up')) {
              b.clashSamples++;
              if (actualSign === oleDir) b.oleBeatCta++;
              else if (actualSign === ctaDir) b.ctaBeatOle++;
            }
            if ((fedDir === 'up' && oleDir === 'down') || (fedDir === 'down' && oleDir === 'up')) {
              b.fedClashSamples++;
              if (actualSign === fedDir) b.fedBeatOle++;
              else if (actualSign === oleDir) b.oleBeatFed++;
            }
          }
        }
      }
    }

    const leaderboard = Object.values(leaderboardMap).map(st => {
      const dirWins = st.bullPositive + st.bearPositive;
      let bestAsset = '—', bestRate = -1;
      for (const [aid, pa] of Object.entries(st.perAsset)) {
        if (pa.calls >= 8) {
          const r = (pa.dirWins / pa.calls) * 100;
          if (r > bestRate) {
            bestRate = r;
            bestAsset = (marketData.assets[aid]?.meta?.shortName || aid) + ' (' + r.toFixed(0) + '%)';
          }
        }
      }
      return {
        analystId: st.analystId,
        name: st.name,
        styleTag: st.styleTag,
        activeCalls: st.activeCalls,
        strictHitRatePct: st.activeCalls ? Number(((st.activeHits / st.activeCalls) * 100).toFixed(1)) : 0,
        directionalWinRatePct: st.activeCalls ? Number(((dirWins / st.activeCalls) * 100).toFixed(1)) : 0,
        bullCalls: st.bullCalls,
        avgBull4wPct: st.bullCalls ? Number((st.bullSum4w / st.bullCalls).toFixed(2)) : 0,
        bearCalls: st.bearCalls,
        avgBear4wPct: st.bearCalls ? Number((st.bearSum4w / st.bearCalls).toFixed(2)) : 0,
        bestAsset
      };
    });

    const councilStats = Object.entries(councilBuckets).map(([key, b]) => ({
      stateType: key,
      label: b.label,
      count: b.count,
      avgFwd4Pct: b.count ? Number((b.sum4w / b.count).toFixed(2)) : 0,
      directionalWinPct: (key !== 'sharp_clash' && b.count) ? Number(((b.dirWin / b.count) * 100).toFixed(1)) : null,
      clashDetail: key === 'sharp_clash' && (b.clashSamples || b.fedClashSamples)
        ? [
            b.clashSamples ? 'Ole vs CTA (' + b.clashSamples + '次)：Ole胜 ' + ((b.oleBeatCta / b.clashSamples) * 100).toFixed(0) + '% / CTA胜 ' + ((b.ctaBeatOle / b.clashSamples) * 100).toFixed(0) + '%' : '',
            b.fedClashSamples ? 'Joseph管道 vs Ole筹码 (' + b.fedClashSamples + '次)：管道胜 ' + ((b.fedBeatOle / b.fedClashSamples) * 100).toFixed(0) + '% / 筹码胜 ' + ((b.oleBeatFed / b.fedClashSamples) * 100).toFixed(0) + '%' : ''
          ].filter(Boolean).join(' ｜ ')
        : null
    }));

    return { leaderboard, councilStats };
  }

  function rebuildCaches() {
    momentsCache = {};
    for (const analyst of ACTIVE_ANALYSTS) {
      const perAsset = {};
      for (const [assetId, assetObj] of Object.entries(marketData.assets || {})) {
        perAsset[assetId] = analyst.scanInterestingMoments(assetObj.series, assetObj.meta);
      }
      momentsCache[analyst.id] = perAsset;
    }
    arenaAuditCache = computeArenaFiveYearAudit();
  }

  function initWithData(data) {
    marketData = data;
    rebuildCaches();
  }

  async function ensureLoaded() {
    if (marketData) return marketData;
    if (!loadPromise) {
      loadPromise = fetch('./market_data.json')
        .then(res => {
          if (!res.ok) throw new Error('无法加载静态行情数据 market_data.json (HTTP ' + res.status + ')');
          return res.json();
        })
        .then(data => {
          initWithData(data);
          return marketData;
        })
        .catch(err => {
          loadPromise = null;
          throw err;
        });
    }
    return loadPromise;
  }

  function loadJournal() {
    const store = getStore();
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (!raw) return { version: 1, entries: [] };
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        entries: Array.isArray(parsed.entries) ? parsed.entries : []
      };
    } catch (_) {
      return { version: 1, entries: [] };
    }
  }

  function saveJournal(j) {
    const store = getStore();
    store.setItem(STORAGE_KEY, JSON.stringify({ version: 1, entries: j.entries || [] }));
  }

  function enrichLiveJournalEntry(entry) {
    if (entry.mode !== 'live') return entry;
    const assetObj = marketData?.assets?.[entry.assetId];
    if (!assetObj || !assetObj.series.length) return entry;

    const series = assetObj.series;
    const anchorIdx = series.findIndex(r => r.d === entry.anchorDate);
    const latest = series[series.length - 1];
    const weeksElapsed = anchorIdx >= 0 ? (series.length - 1 - anchorIdx) : 0;
    const currentChgPct = entry.anchorPrice
      ? Number((((latest.p - entry.anchorPrice) / entry.anchorPrice) * 100).toFixed(2))
      : 0;
    const thr = (entry.assetId === 'silver' || entry.assetId === 'crude') ? 4.0 : 3.0;

    const progress = {
      latestDate: latest.d,
      latestPrice: latest.p,
      latestMmNet: latest.mn,
      latestPct52: latest.pct,
      weeksElapsed,
      currentChgPct,
      thresholdPct: thr,
      settled: false,
      actualDir: null,
      userWon: null,
      oleWon: null
    };

    if (anchorIdx >= 0 && anchorIdx + 4 < series.length) {
      const settleRow = series[anchorIdx + 4];
      const res4 = computeActualDirection(entry.anchorPrice, settleRow.p, thr);
      const userWon = entry.userPick === res4.dir;
      const pathStats = computePathMetrics(
        entry.anchorPrice,
        series.slice(anchorIdx + 1, anchorIdx + 5),
        entry.userPick,
        userWon,
        entry.assetId
      );
      progress.settled = true;
      progress.settleDate = settleRow.d;
      progress.settlePrice = settleRow.p;
      progress.settleChgPct = res4.chgPct;
      progress.actualDir = res4.dir;
      progress.userWon = userWon;
      progress.oleWon = entry.olePick === res4.dir;
      Object.assign(progress, pathStats);
    }

    return { ...entry, liveProgress: progress };
  }

  function computeHistoricalRegimeStats(analystId) {
    const perAsset = momentsCache[analystId] || {};
    const byRegime = {};
    let total = 0, totalHit = 0;

    for (const list of Object.values(perAsset)) {
      for (const m of list) {
        total++;
        if (m.oleHit) totalHit++;
        if (!byRegime[m.regimeId]) {
          byRegime[m.regimeId] = {
            regimeId: m.regimeId,
            regimeLabel: m.regimeLabel,
            count: 0,
            hits: 0,
            sumFwd4: 0
          };
        }
        byRegime[m.regimeId].count++;
        if (m.oleHit) byRegime[m.regimeId].hits++;
        byRegime[m.regimeId].sumFwd4 += m.fwd4Pct;
      }
    }

    const rows = Object.values(byRegime).map(r => ({
      regimeId: r.regimeId,
      regimeLabel: r.regimeLabel,
      count: r.count,
      hits: r.hits,
      hitRatePct: r.count ? Number(((r.hits / r.count) * 100).toFixed(1)) : 0,
      avgFwd4Pct: r.count ? Number((r.sumFwd4 / r.count).toFixed(2)) : 0
    })).sort((a, b) => b.count - a.count);

    return {
      analystId,
      totalMoments: total,
      overallHitRatePct: total ? Number(((totalHit / total) * 100).toFixed(1)) : 0,
      byRegime: rows
    };
  }

  function buildJournalSummary(entries) {
    const blindEntries = entries.filter(e => e.mode === 'blind' && e.outcome);
    let userHits = 0, oleHits = 0;
    const tagMap = {};
    for (const e of blindEntries) {
      if (e.outcome.userWon) userHits++;
      if (e.outcome.oleWon) oleHits++;
      const tags = Array.isArray(e.logicTags) ? e.logicTags : [];
      for (const t of tags) {
        if (!tagMap[t]) tagMap[t] = { tag: t, count: 0, wins: 0 };
        tagMap[t].count++;
        if (e.outcome.userWon) tagMap[t].wins++;
      }
    }
    const byLogicTag = Object.values(tagMap)
      .map(x => ({ ...x, hitRatePct: x.count ? Number(((x.wins / x.count) * 100).toFixed(1)) : 0 }))
      .sort((a, b) => b.count - a.count);

    return {
      totalEntries: entries.length,
      blindCount: blindEntries.length,
      liveCount: entries.filter(e => e.mode === 'live').length,
      userHitRatePct: blindEntries.length ? Number(((userHits / blindEntries.length) * 100).toFixed(1)) : 0,
      oleHitRatePct: blindEntries.length ? Number(((oleHits / blindEntries.length) * 100).toFixed(1)) : 0,
      userHits,
      oleHits,
      byLogicTag
    };
  }

  function exportJournalMarkdown(entries) {
    const enriched = entries.map(enrichLiveJournalEntry);
    const summary = buildJournalSummary(enriched);
    const lines = [
      '# Macro Arena · 个人历史复盘与实战战绩本',
      '',
      '> 导出时间：' + new Date().toLocaleString('zh-CN'),
      '> 盲盒累计：' + summary.blindCount + ' 局（你的胜率 ' + summary.userHitRatePct + '% vs 主视角大神胜率 ' + summary.oleHitRatePct + '%） | 实战押注：' + summary.liveCount + ' 笔',
      '',
      '---',
      ''
    ];

    for (const e of enriched) {
      const modeTag = e.mode === 'live' ? '📡 实战押注' : '🎲 历史盲盒';
      const analystObj = getAnalyst(e.analystId || 'ole-hansen');
      lines.push('## ' + modeTag + ' | ' + e.assetName + ' @ ' + e.anchorDate + ' （主视角：' + analystObj.name + '）');
      lines.push('- **锚点状态**：价格 $' + e.anchorPrice + ' | MM 净多 ' + e.mmNet + '（52周 ' + e.pct52 + '% 分位）| 分型：**' + e.regimeLabel + '**');
      lines.push('- **你的押注**：' + (e.userPickLabel || e.userPick) + ' | **主视角倾向**：' + e.olePick);
      if (Array.isArray(e.logicTags) && e.logicTags.length > 0) {
        lines.push('- **押注逻辑标签**：' + e.logicTags.join('、'));
      }
      if (e.invalidation) {
        lines.push('- **改判/证伪条件**：' + e.invalidation);
      }
      if (e.outcome) {
        lines.push('- **4周开奖结果**：' + (e.outcome.fwd4Pct >= 0 ? '+' : '') + e.outcome.fwd4Pct + '%（实测方向：' + e.outcome.actualDir + '） | 你：' + (e.outcome.userWon ? '✅ 命中' : '❌ 复盘') + ' | 主视角：' + (e.outcome.oleWon ? '✅ 命中' : '❌ 打脸'));
        if (e.outcome.userMaePct !== undefined) {
          lines.push('- **期内路径体检 (1–4周)**：MAE ' + e.outcome.userMaePct + '% / MFE +' + e.outcome.userMfePct + '%（4周区间 ' + e.outcome.min4wPct + '% ~ ' + (e.outcome.max4wPct >= 0 ? '+' : '') + e.outcome.max4wPct + '%）' + (e.outcome.pathWarning ? ' ｜ ' + e.outcome.pathWarning : ''));
        }
      } else if (e.liveProgress) {
        const lp = e.liveProgress;
        lines.push('- **最新追踪（' + lp.latestDate + '，已走 ' + lp.weeksElapsed + ' 周）**：现价 $' + lp.latestPrice + '（' + (lp.currentChgPct >= 0 ? '+' : '') + lp.currentChgPct + '%），MM 净多 ' + lp.latestMmNet + '（' + lp.latestPct52 + '% 分位）');
        if (lp.settled && lp.userMaePct !== undefined) {
          lines.push('- **期内路径体检 (1–4周)**：MAE ' + lp.userMaePct + '% / MFE +' + lp.userMfePct + '%' + (lp.pathWarning ? ' ｜ ' + lp.pathWarning : ''));
        }
      }
      if (e.note) lines.push('- **复盘笔记**：' + e.note);
      lines.push('');
    }
    return lines.join('\\n');
  }

  async function handle(method, urlStr, body = {}) {
    await ensureLoaded();
    const parsedUrl = new URL(urlStr, 'https://macro-arena.static');
    const pathname = parsedUrl.pathname;
    const upperMethod = String(method || 'GET').toUpperCase();

    if (pathname === '/api/bootstrap' && upperMethod === 'GET') {
      const analystId = parsedUrl.searchParams.get('analyst') || 'ole-hansen';
      const analyst = getAnalyst(analystId);
      const assetsSummary = Object.values(marketData.assets || {}).map(a => {
        const latest = a.series[a.series.length - 1];
        const moments = momentsCache[analyst.id]?.[a.meta.id] || [];
        return {
          ...a.meta,
          priceSource: a.priceSource,
          count: a.count,
          range: a.range,
          latest,
          momentCount: moments.length
        };
      });

      const regimeStatsByAnalyst = {};
      for (const act of ACTIVE_ANALYSTS) {
        regimeStatsByAnalyst[act.id] = computeHistoricalRegimeStats(act.id);
      }

      const journal = loadJournal();
      const enrichedEntries = journal.entries.map(enrichLiveJournalEntry);
      return {
        updatedAt: marketData.updatedAt,
        source: marketData.source,
        isRefreshing: false,
        isStatic: true,
        analysts: listAnalysts(),
        assets: assetsSummary,
        historicalStats: regimeStatsByAnalyst[analyst.id],
        regimeStatsByAnalyst,
        arenaAudit: arenaAuditCache,
        journalSummary: buildJournalSummary(enrichedEntries)
      };
    }

    if (pathname.startsWith('/api/asset/') && pathname.endsWith('/series') && upperMethod === 'GET') {
      const assetId = pathname.split('/')[3];
      const assetObj = marketData.assets?.[assetId];
      if (!assetObj) throw new Error('Asset not found');
      const analystId = parsedUrl.searchParams.get('analyst') || 'ole-hansen';
      const analyst = getAnalyst(analystId);
      const moments = momentsCache[analyst.id]?.[assetId] || [];
      return {
        meta: assetObj.meta,
        range: assetObj.range,
        count: assetObj.count,
        series: assetObj.series,
        moments: moments.map(m => ({
          anchorIdx: m.anchorIdx,
          date: m.date,
          price: m.price,
          pct: m.pct,
          regimeId: m.regimeId,
          regimeLabel: m.regimeLabel,
          fwd4Pct: m.fwd4Pct,
          oleHit: m.oleHit
        }))
      };
    }

    if (pathname === '/api/diagnose' && upperMethod === 'GET') {
      const assetId = parsedUrl.searchParams.get('asset') || 'copper';
      const analystId = parsedUrl.searchParams.get('analyst') || 'ole-hansen';
      const assetObj = marketData.assets?.[assetId];
      if (!assetObj) throw new Error('Asset not found');
      let anchorIdx = parseInt(parsedUrl.searchParams.get('anchorIdx') || String(assetObj.series.length - 1), 10);
      if (Number.isNaN(anchorIdx) || anchorIdx < 0 || anchorIdx >= assetObj.series.length) {
        anchorIdx = assetObj.series.length - 1;
      }
      const analyst = getAnalyst(analystId);
      const diagnosis = analyst.diagnose(assetObj.series, anchorIdx, assetObj.meta);
      const council = diagnoseCouncil(assetObj.series, anchorIdx, assetObj.meta);
      return {
        asset: assetObj.meta,
        anchorIdx,
        anchor: assetObj.series[anchorIdx],
        diagnosis,
        council
      };
    }

    if (pathname === '/api/blind/draw' && upperMethod === 'GET') {
      const assetFilter = parsedUrl.searchParams.get('asset') || 'all';
      const regimeFilter = parsedUrl.searchParams.get('regime') || 'all';
      const analystId = parsedUrl.searchParams.get('analyst') || 'ole-hansen';
      const analyst = getAnalyst(analystId);
      const excludeParam = parsedUrl.searchParams.get('exclude') || '';
      const excludeSet = new Set(excludeParam ? excludeParam.split(',') : []);

      const perAsset = momentsCache[analyst.id] || {};
      const pool = [];
      for (const [aid, list] of Object.entries(perAsset)) {
        if (assetFilter !== 'all' && aid !== assetFilter) continue;
        for (const m of list) {
          if (regimeFilter !== 'all' && m.regimeId !== regimeFilter) continue;
          pool.push(m);
        }
      }

      if (pool.length === 0) {
        throw new Error('当前筛选条件下没有符合的历史切片，请切换分型或品种。');
      }

      const freshPool = pool.filter(m => !excludeSet.has(m.assetId + ':' + m.anchorIdx));
      const pickPool = freshPool.length > 0 ? freshPool : pool;

      const totalW = pickPool.reduce((s, m) => s + (m.weight || 1), 0);
      let r = Math.random() * totalW;
      let picked = pickPool[0];
      for (const m of pickPool) {
        r -= (m.weight || 1);
        if (r <= 0) { picked = m; break; }
      }

      const assetObj = marketData.assets[picked.assetId];
      const preStart = Math.max(0, picked.anchorIdx - 17);
      const preBlind = assetObj.series.slice(preStart, picked.anchorIdx + 1).map((row, idx, arr) => ({
        ...row,
        d: idx === arr.length - 1 ? 'W0' : 'W' + (idx - (arr.length - 1))
      }));

      const diagnosis = analyst.diagnose(assetObj.series, picked.anchorIdx, assetObj.meta);
      const council = diagnoseCouncil(assetObj.series, picked.anchorIdx, assetObj.meta);

      return {
        caseKey: picked.assetId + ':' + picked.anchorIdx,
        poolSize: pool.length,
        asset: assetObj.meta,
        anchorIdx: picked.anchorIdx,
        postWeeksCount: Math.min(6, assetObj.series.length - 1 - picked.anchorIdx),
        pre: preBlind,
        diagnosis,
        council
      };
    }

    if (pathname === '/api/blind/reveal' && upperMethod === 'POST') {
      const { assetId, anchorIdx, analystId = 'ole-hansen', userPick, userPickLabel, logicTags = [], invalidation = '', note = '', saveToJournal = true } = body || {};
      const assetObj = marketData.assets?.[assetId];
      if (!assetObj) throw new Error('Asset not found');
      if (anchorIdx < 0 || anchorIdx >= assetObj.series.length) throw new Error('Invalid anchorIdx');
      const cleanInvalidation = String(invalidation || '').trim().slice(0, 300);
      if (saveToJournal && cleanInvalidation.length < 6) {
        throw new Error('写下一句可观测的改判条件（≥6字）即可解锁开奖');
      }

      const analyst = getAnalyst(analystId);
      const diagnosis = analyst.diagnose(assetObj.series, anchorIdx, assetObj.meta);
      const council = diagnoseCouncil(assetObj.series, anchorIdx, assetObj.meta);

      const preStart = Math.max(0, anchorIdx - 17);
      const preReal = assetObj.series.slice(preStart, anchorIdx + 1);
      const postReal = assetObj.series.slice(anchorIdx + 1, Math.min(assetObj.series.length, anchorIdx + 7));
      const anchorRow = assetObj.series[anchorIdx];
      const row4 = postReal[Math.min(3, postReal.length - 1)];
      const row6 = postReal[postReal.length - 1];

      const res4 = computeActualDirection(anchorRow.p, row4.p, diagnosis.moveThresholdPct);
      const fwd6Pct = Number((((row6.p - anchorRow.p) / anchorRow.p) * 100).toFixed(2));
      const userWon = userPick === res4.dir;
      const oleWon = diagnosis.oleExpectedDirection === res4.dir;
      const pathMetrics = computePathMetrics(anchorRow.p, postReal.slice(0, 4), userPick, userWon, assetId);

      const councilResults = council.members.map(m => ({
        analystId: m.analystId,
        analystName: m.analystName,
        regimeLabel: m.regimeLabel,
        expectedDir: m.expectedDir,
        won: m.expectedDir === res4.dir
      }));

      const outcome = {
        anchorDate: anchorRow.d,
        anchorPrice: anchorRow.p,
        price4w: row4.p,
        date4w: row4.d,
        fwd4Pct: res4.chgPct,
        fwd6Pct,
        thresholdPct: diagnosis.moveThresholdPct,
        actualDir: res4.dir,
        userWon,
        oleWon,
        netChange4w: row4.mn - anchorRow.mn,
        ...pathMetrics,
        councilResults
      };

      let savedEntry = null;
      if (saveToJournal) {
        const journal = loadJournal();
        savedEntry = {
          id: 'blind-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          mode: 'blind',
          createdAt: new Date().toISOString(),
          analystId: analyst.id,
          analystName: analyst.name,
          assetId,
          assetName: assetObj.meta.name,
          anchorIdx,
          anchorDate: anchorRow.d,
          anchorPrice: anchorRow.p,
          mmNet: anchorRow.mn,
          pct52: anchorRow.pct,
          regimeId: diagnosis.regimeId,
          regimeLabel: diagnosis.regimeLabel,
          userPick,
          userPickLabel: userPickLabel || userPick,
          logicTags: Array.isArray(logicTags) ? logicTags.slice(0, 8) : [],
          invalidation: cleanInvalidation,
          olePick: diagnosis.oleExpectedDirection,
          councilState: council.stateLabel,
          note: String(note || '').trim().slice(0, 500),
          status: 'settled',
          outcome
        };
        journal.entries.unshift(savedEntry);
        saveJournal(journal);
      }

      return {
        pre: preReal,
        post: postReal,
        outcome,
        diagnosis,
        council,
        savedEntry
      };
    }

    if (pathname === '/api/live' && upperMethod === 'GET') {
      const analystId = parsedUrl.searchParams.get('analyst') || 'ole-hansen';
      const analyst = getAnalyst(analystId);
      const liveCards = {};
      for (const [assetId, assetObj] of Object.entries(marketData.assets || {})) {
        const idx = assetObj.series.length - 1;
        const pre = assetObj.series.slice(Math.max(0, idx - 17), idx + 1);
        liveCards[assetId] = {
          asset: assetObj.meta,
          anchorIdx: idx,
          anchor: assetObj.series[idx],
          pre,
          diagnosis: analyst.diagnose(assetObj.series, idx, assetObj.meta),
          council: diagnoseCouncil(assetObj.series, idx, assetObj.meta)
        };
      }
      const journal = loadJournal();
      const liveBets = journal.entries
        .filter(e => e.mode === 'live')
        .map(enrichLiveJournalEntry);
      return {
        updatedAt: marketData.updatedAt,
        liveCards,
        liveBets
      };
    }

    if (pathname === '/api/journal' && upperMethod === 'GET') {
      const journal = loadJournal();
      const enriched = journal.entries.map(enrichLiveJournalEntry);
      return {
        summary: buildJournalSummary(enriched),
        entries: enriched
      };
    }

    if (pathname === '/api/journal' && upperMethod === 'POST') {
      const { assetId, analystId = 'ole-hansen', userPick, userPickLabel, logicTags = [], invalidation = '', note = '' } = body || {};
      const assetObj = marketData.assets?.[assetId];
      if (!assetObj) throw new Error('Asset not found');
      const cleanInvalidation = String(invalidation || '').trim().slice(0, 300);
      if (cleanInvalidation.length < 6) {
        throw new Error('写下一句可观测的改判条件（≥6字）即可解锁入账');
      }
      const idx = assetObj.series.length - 1;
      const anchor = assetObj.series[idx];
      const analyst = getAnalyst(analystId);
      const diag = analyst.diagnose(assetObj.series, idx, assetObj.meta);
      const council = diagnoseCouncil(assetObj.series, idx, assetObj.meta);

      const dt = new Date(anchor.d + 'T00:00:00Z');
      dt.setUTCDate(dt.getUTCDate() + 28);
      const targetReviewDate = dt.toISOString().slice(0, 10);

      const journal = loadJournal();
      const entry = {
        id: 'live-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        mode: 'live',
        createdAt: new Date().toISOString(),
        analystId: analyst.id,
        analystName: analyst.name,
        assetId,
        assetName: assetObj.meta.name,
        anchorDate: anchor.d,
        anchorPrice: anchor.p,
        mmNet: anchor.mn,
        pct52: anchor.pct,
        regimeId: diag.regimeId,
        regimeLabel: diag.regimeLabel,
        userPick,
        userPickLabel: userPickLabel || userPick,
        logicTags: Array.isArray(logicTags) ? logicTags.slice(0, 8) : [],
        invalidation: cleanInvalidation,
        olePick: diag.oleExpectedDirection,
        councilState: council.stateLabel,
        note: String(note || '').trim().slice(0, 500),
        targetReviewDate,
        status: 'open',
        outcome: null
      };
      journal.entries.unshift(entry);
      saveJournal(journal);
      return { entry: enrichLiveJournalEntry(entry) };
    }

    if (pathname === '/api/journal/import' && upperMethod === 'POST') {
      const incoming = Array.isArray(body?.entries) ? body.entries : (Array.isArray(body) ? body : null);
      if (!incoming) throw new Error('无效的战绩 JSON 格式（需包含 entries 数组）');
      const journal = loadJournal();
      const seen = new Set(journal.entries.map(e => e.id));
      let added = 0;
      for (const item of incoming) {
        if (item && item.id && item.assetId && !seen.has(item.id)) {
          journal.entries.push(item);
          seen.add(item.id);
          added++;
        }
      }
      journal.entries.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      saveJournal(journal);
      return { ok: true, added, total: journal.entries.length };
    }

    if (pathname.startsWith('/api/journal/') && pathname !== '/api/journal/export.md' && upperMethod === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/journal/'.length));
      const journal = loadJournal();
      const before = journal.entries.length;
      journal.entries = journal.entries.filter(e => e.id !== id);
      saveJournal(journal);
      return { deleted: before - journal.entries.length };
    }

    if (pathname === '/api/journal/export.md' && upperMethod === 'GET') {
      const journal = loadJournal();
      return {
        filename: 'macro-arena-journal.md',
        markdown: exportJournalMarkdown(journal.entries)
      };
    }

    throw new Error('StaticApiEngine unsupported route: ' + upperMethod + ' ' + pathname);
  }

  const engine = {
    STORAGE_KEY,
    initWithData,
    ensureLoaded,
    handle,
    loadJournal,
    saveJournal,
    computePathMetrics
  };

  if (typeof globalScope !== 'undefined') {
    globalScope.MACRO_ARENA_STATIC_ENGINE = engine;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
`;
}

function buildDocsIndexHtml() {
  const srcHtmlPath = path.join(PUBLIC_DIR, 'index.html');
  let html = fs.readFileSync(srcHtmlPath, 'utf8');

  // Ensure relative asset paths for subpath GitHub Pages deployments
  html = html
    .replace(/href="\/styles\.css"/g, 'href="./styles.css"')
    .replace(/src="\/app\.js"/g, 'src="./app.js"');

  // Inject static-engine.js before ./app.js
  if (!html.includes('./static-engine.js')) {
    html = html.replace(
      '<script src="./app.js"></script>',
      '  <script src="./static-engine.js"></script>\n  <script src="./app.js"></script>'
    );
  }
  return html;
}

function main() {
  if (!fs.existsSync(DATA_FILE)) {
    throw new Error(`Missing market data file: ${DATA_FILE}. Run "node scripts/fetch-data.js" first.`);
  }

  fs.mkdirSync(DOCS_DIR, { recursive: true });

  const staticEngineJs = buildStaticEngineSource();
  fs.writeFileSync(path.join(DOCS_DIR, 'static-engine.js'), staticEngineJs, 'utf8');

  fs.copyFileSync(path.join(PUBLIC_DIR, 'styles.css'), path.join(DOCS_DIR, 'styles.css'));
  fs.copyFileSync(path.join(PUBLIC_DIR, 'app.js'), path.join(DOCS_DIR, 'app.js'));
  fs.copyFileSync(DATA_FILE, path.join(DOCS_DIR, 'market_data.json'));

  const docsHtml = buildDocsIndexHtml();
  fs.writeFileSync(path.join(DOCS_DIR, 'index.html'), docsHtml, 'utf8');
  fs.writeFileSync(path.join(DOCS_DIR, '.nojekyll'), '', 'utf8');

  const sizeMb = (fs.statSync(path.join(DOCS_DIR, 'market_data.json')).size / (1024 * 1024)).toFixed(2);
  console.log(`[build-static] Built static site in ${DOCS_DIR}`);
  console.log(`  - docs/static-engine.js (${(Buffer.byteLength(staticEngineJs) / 1024).toFixed(1)} KB)`);
  console.log(`  - docs/index.html, docs/styles.css, docs/app.js, docs/.nojekyll`);
  console.log(`  - docs/market_data.json (${sizeMb} MB)`);
}

main();
