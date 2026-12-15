/**
 * Macro Arena · 数据拉取与特征工程管道（纯 Node.js 原生实现，零外部依赖）
 * 一手官方数据源：
 *  1. 美联储官网 H.4.1 官方 DDP CSV（周三口径：联储总供应资产、银行准备金、财政部 TGA、ON RRP）
 *  2. 美国财政部官网每日 TIPS 真实收益率曲线 CSV（2021–2026 10Y 真实利率）
 *  3. 纽约联储公开市场交易台官方 JSON API（每日 SOFR、EFFR、联邦基金目标区间 / IORB）
 *  4. CFTC Disaggregated Futures Only Open Data (72hh-3qpy) - 最近 ~280 周
 *  5. Yahoo Finance 5 年日线收盘价（四大商品 + DXY / 10Y UST / S&P 500 / VIX）
 *  严格无前瞻（<= 锚点周二的最新已公布读数）对齐！
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const DATA_DIR = path.join(__dirname, '..', 'data');
const OUT_FILE = path.join(DATA_DIR, 'market_data.json');

const ASSETS = [
  {
    id: 'gold',
    name: 'COMEX 黄金',
    shortName: '黄金',
    symbol: 'GC=F',
    stooqSymbol: 'gc.f',
    cftcCode: '088691',
    unit: '$/oz',
    digits: 1,
    sector: '贵金属',
    structuralAnchor: '法币信任短缺 / 央行购金 / 10Y 真实利率'
  },
  {
    id: 'copper',
    name: 'COMEX 铜',
    shortName: '铜',
    symbol: 'HG=F',
    stooqSymbol: 'hg.f',
    cftcCode: '085692',
    unit: '$/lb',
    digits: 2,
    sector: '工业金属',
    structuralAnchor: '电网电气化供需缺口 / 全球制造周期 / 跨市套利'
  },
  {
    id: 'silver',
    name: 'COMEX 白银',
    shortName: '白银',
    symbol: 'SI=F',
    stooqSymbol: 'si.f',
    cftcCode: '084691',
    unit: '$/oz',
    digits: 2,
    sector: '贵金属',
    structuralAnchor: '黄金高贝塔衍生 + 光伏/工业需求 + 高杠杆资金踩踏'
  },
  {
    id: 'crude',
    name: 'NYMEX WTI 原油',
    shortName: 'WTI 原油',
    symbol: 'CL=F',
    stooqSymbol: 'cl.f',
    cftcCode: '067651',
    unit: '$/bbl',
    digits: 2,
    sector: '能源',
    structuralAnchor: 'OPEC+ 供给纪律 / 地缘溢价 / 库存与裂解价差'
  }
];

const MACRO_SERIES = [
  { id: 'dxy', name: '美元指数 DXY', symbols: ['DX-Y.NYB', 'DX=F'], stooqSymbol: 'dx.f', digits: 2 },
  { id: 'ust10y', name: '10Y 美债收益率', symbols: ['^TNX'], stooqSymbol: '10usy.b', digits: 2 },
  { id: 'spx', name: '标普 500', symbols: ['^GSPC'], stooqSymbol: '^spx', digits: 1 },
  { id: 'vix', name: 'VIX 恐慌指数', symbols: ['^VIX'], stooqSymbol: 'vi.f', digits: 2 }
];

function execFileText(bin, args) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 40 * 1024 * 1024, timeout: 40000 }, (err, stdout, stderr) => {
      if (err) return reject(new Error(`${bin} failed: ${stderr || err.message}`));
      resolve(stdout);
    });
  });
}

async function httpGetText(url) {
  const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  const fetchWithNode = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': ua, 'Accept': 'application/json,text/csv,text/plain,*/*' },
        signal: controller.signal
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  };

  if (process.platform === 'win32') {
    try {
      const psCmd = `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; (Invoke-WebRequest -UseBasicParsing -Uri '${url.replace(/'/g, "''")}' -Headers @{'User-Agent'='${ua}'} -TimeoutSec 30).Content`;
      return await execFileText('powershell.exe', ['-NoProfile', '-Command', psCmd]);
    } catch (_) {
      try {
        return await fetchWithNode();
      } catch (_) {
        return await execFileText('curl.exe', ['-fsSL', '--max-time', '30', '-A', ua, url]);
      }
    }
  }

  try {
    return await fetchWithNode();
  } catch (_) {
    return await execFileText('curl', ['-fsSL', '--max-time', '30', '-A', ua, url]);
  }
}

async function httpGetJson(url) {
  const txt = await httpGetText(url);
  return JSON.parse(txt);
}

function formatUtcDate(sec) {
  return new Date(sec * 1000).toISOString().slice(0, 10);
}

function getCloseOnOrBefore(priceMap, targetDate, maxBackDays = 10) {
  if (!priceMap) return null;
  if (priceMap.has(targetDate)) return priceMap.get(targetDate);
  const dt = new Date(targetDate + 'T00:00:00Z');
  for (let k = 1; k <= maxBackDays; k++) {
    dt.setUTCDate(dt.getUTCDate() - 1);
    const key = dt.toISOString().slice(0, 10);
    if (priceMap.has(key)) return priceMap.get(key);
  }
  return null;
}

function parseCsvLine(line) {
  const out = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/**
 * 1. 拉取美联储官网 H.4.1 官方周报 CSV（2021-06-01 至今，周三口径，百万美元）
 */
async function fetchFedH41() {
  const url = 'https://www.federalreserve.gov/datadownload/Output.aspx?rel=H41&series=f52e72511be65e16f71d4f5858951312&lastobs=300&from=&to=&filetype=csv&label=include&layout=seriescolumn';
  const csv = await httpGetText(url);
  const lines = csv.trim().split(/\r?\n/);

  // Row 5 (0-indexed) has short IDs: Time Period, ..., RESH4R_N.WW, ..., RESH4S_N.WW, ..., RESPPLLDT_N.WW, ..., RESPPLLRD_N.WW
  let idRowIdx = -1;
  for (let i = 0; i < Math.min(10, lines.length); i++) {
    if (lines[i].startsWith('"Time Period"') || lines[i].startsWith('Time Period')) {
      idRowIdx = i;
      break;
    }
  }
  if (idRowIdx < 0) throw new Error('Unexpected Federal Reserve H.4.1 CSV header');

  const cols = parseCsvLine(lines[idRowIdx]);
  const idxAssets = cols.indexOf('RESH4S_N.WW');
  const idxReserves = cols.indexOf('RESH4R_N.WW');
  const idxTga = cols.indexOf('RESPPLLDT_N.WW');
  const idxRrp = cols.indexOf('RESPPLLRD_N.WW');
  if (idxAssets < 0 || idxReserves < 0 || idxTga < 0 || idxRrp < 0) {
    throw new Error(`Missing H.4.1 columns: assets=${idxAssets}, res=${idxReserves}, tga=${idxTga}, rrp=${idxRrp}`);
  }

  const walcl = new Map(), reserves = new Map(), tga = new Map(), rrp = new Map();
  for (let i = idRowIdx + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const row = parseCsvLine(lines[i]);
    const d = row[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const vAssets = parseFloat(row[idxAssets]);
    const vRes = parseFloat(row[idxReserves]);
    const vTga = parseFloat(row[idxTga]);
    const vRrp = parseFloat(row[idxRrp]);
    if (Number.isFinite(vAssets)) walcl.set(d, vAssets);
    if (Number.isFinite(vRes)) reserves.set(d, vRes);
    if (Number.isFinite(vTga)) tga.set(d, vTga);
    if (Number.isFinite(vRrp)) rrp.set(d, vRrp / 1000); // H.4.1 百万美元 -> 十亿美元
  }
  return { walcl, reserves, tga, rrp };
}

/**
 * 2. 拉取美国财政部官方每日 TIPS 真实收益率曲线（2021 至今，10 YR 列）
 */
async function fetchTreasuryRealYields() {
  const real10y = new Map();
  const curYear = new Date().getUTCFullYear();
  const years = [];
  for (let y = 2021; y <= curYear; y++) years.push(y);

  const results = await Promise.all(years.map(async y => {
    const url = `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_real_yield_curve&field_tdr_date_value=${y}&page&_format=csv`;
    try {
      return await httpGetText(url);
    } catch (_) {
      return '';
    }
  }));

  for (const csv of results) {
    if (!csv) continue;
    const lines = csv.trim().split(/\r?\n/);
    if (lines.length < 2) continue;
    const hdr = parseCsvLine(lines[0]);
    const idx10 = hdr.findIndex(h => h.replace(/\s+/g, ' ').toUpperCase() === '10 YR');
    if (idx10 < 0) continue;
    for (let i = 1; i < lines.length; i++) {
      const row = parseCsvLine(lines[i]);
      const rawDate = row[0]; // MM/DD/YYYY
      const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(rawDate);
      if (!m) continue;
      const iso = `${m[3]}-${m[1]}-${m[2]}`;
      const val = parseFloat(row[idx10]);
      if (Number.isFinite(val)) real10y.set(iso, val);
    }
  }
  if (real10y.size < 200) throw new Error(`Treasury real yield obs too few: ${real10y.size}`);
  return real10y;
}

/**
 * 3. 拉取纽约联储官方 SOFR & EFFR（含联邦基金目标区间 -> 精准计算 IORB）
 */
async function fetchNyFedRates() {
  const [sofrJson, effrJson] = await Promise.all([
    httpGetJson('https://markets.newyorkfed.org/api/rates/secured/sofr/search.json?startDate=2021-06-01'),
    httpGetJson('https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=2021-06-01')
  ]);

  const sofr = new Map();
  for (const r of (sofrJson.refRates || [])) {
    if (r.effectiveDate && Number.isFinite(Number(r.percentRate))) {
      sofr.set(r.effectiveDate, Number(r.percentRate));
    }
  }

  const iorb = new Map();
  const effr = new Map();
  for (const r of (effrJson.refRates || [])) {
    if (!r.effectiveDate) continue;
    if (Number.isFinite(Number(r.percentRate))) effr.set(r.effectiveDate, Number(r.percentRate));
    // 美联储利率走廊操作规则：2021-07 以来 IORB 精确设定在联邦基金目标上限下方 10bps（若为 0-0.25% 零利率期则为 0.15%）
    if (Number.isFinite(Number(r.targetRateTo))) {
      const top = Number(r.targetRateTo);
      const calcIorb = top <= 0.25 ? 0.15 : Number((top - 0.10).toFixed(2));
      iorb.set(r.effectiveDate, calcIorb);
    } else if (Number.isFinite(Number(r.percentRate))) {
      iorb.set(r.effectiveDate, Number((Number(r.percentRate) + 0.02).toFixed(2)));
    }
  }
  return { sofr, iorb, effr };
}

async function fetchYahooOrStooqMap(symbols, stooqSymbol, digits = 2) {
  const symList = Array.isArray(symbols) ? symbols : [symbols];
  for (const sym of symList) {
    const yUrls = [
      `https://query1.finance.yahoo.com/v8/finance/chart/${sym}?range=5y&interval=1d`,
      `https://query2.finance.yahoo.com/v8/finance/chart/${sym}?range=5y&interval=1d`
    ];
    for (const u of yUrls) {
      try {
        const raw = await httpGetJson(u);
        const result = raw?.chart?.result?.[0];
        const timestamps = result?.timestamp || [];
        const closes = result?.indicators?.quote?.[0]?.close || [];
        const map = new Map();
        for (let i = 0; i < timestamps.length; i++) {
          const c = closes[i];
          if (c !== null && c !== undefined && Number.isFinite(c)) {
            map.set(formatUtcDate(timestamps[i]), Number(c.toFixed(digits)));
          }
        }
        if (map.size > 100) return { map, priceSource: `Yahoo (${sym})` };
      } catch (_) {}
    }
  }

  if (stooqSymbol) {
    const stooqUrl = `https://stooq.com/q/d/l/?s=${stooqSymbol}&i=d`;
    const csv = await httpGetText(stooqUrl);
    const lines = csv.trim().split(/\r?\n/);
    const map = new Map();
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',');
      if (cols.length >= 5) {
        const d = cols[0].trim();
        const close = parseFloat(cols[4]);
        if (d && Number.isFinite(close)) map.set(d, Number(close.toFixed(digits)));
      }
    }
    if (map.size > 100) return { map, priceSource: `Stooq (${stooqSymbol})` };
  }
  throw new Error(`Failed to fetch daily series for ${symList.join('/')}`);
}

function calcSma(rows, endIdx, len) {
  const start = Math.max(0, endIdx - len + 1);
  let sum = 0, cnt = 0;
  for (let i = start; i <= endIdx; i++) { sum += rows[i].p; cnt++; }
  return cnt ? sum / cnt : rows[endIdx].p;
}

function calcRsiSeries(rows, period = 14) {
  const rsi = new Array(rows.length).fill(50);
  if (rows.length < 2) return rsi;
  let avgGain = 0, avgLoss = 0;
  for (let i = 1; i < rows.length; i++) {
    const diff = rows[i].p - rows[i - 1].p;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
      if (i === period) {
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        rsi[i] = Number((100 - 100 / (1 + rs)).toFixed(1));
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi[i] = Number((100 - 100 / (1 + rs)).toFixed(1));
    }
  }
  return rsi;
}

function calcAnnualizedVol(rows, endIdx, windowWeeks = 12) {
  const start = Math.max(1, endIdx - windowWeeks + 1);
  const rets = [];
  for (let i = start; i <= endIdx; i++) {
    if (rows[i - 1].p > 0) rets.push(Math.log(rows[i].p / rows[i - 1].p));
  }
  if (rets.length < 3) return 18.0;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((s, r) => s + (r - mean) ** 2, 0) / (rets.length - 1);
  return Number((Math.sqrt(variance) * Math.sqrt(52) * 100).toFixed(1));
}

function pctChangeFromMap(map, dates, idx, lag) {
  const cur = getCloseOnOrBefore(map, dates[idx]);
  const prev = getCloseOnOrBefore(map, dates[Math.max(0, idx - lag)]);
  if (cur === null || prev === null || prev === 0) return 0;
  return Number((((cur - prev) / prev) * 100).toFixed(2));
}

function diffFromMap(map, dates, idx, lag) {
  const cur = getCloseOnOrBefore(map, dates[idx]);
  const prev = getCloseOnOrBefore(map, dates[Math.max(0, idx - lag)]);
  if (cur === null || prev === null) return 0;
  return Number((cur - prev).toFixed(2));
}

function maxSofrSpreadLast28Days(sofrMap, iorbMap, targetDate) {
  let peak = -999;
  const dt = new Date(targetDate + 'T00:00:00Z');
  for (let k = 0; k <= 28; k++) {
    const key = dt.toISOString().slice(0, 10);
    if (sofrMap.has(key)) {
      const s = sofrMap.get(key);
      const io = getCloseOnOrBefore(iorbMap, key, 14);
      if (io !== null) {
        const bps = Math.round((s - io) * 100);
        if (bps > peak) peak = bps;
      }
    }
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return peak === -999 ? 0 : peak;
}

async function fetchRawAsset(asset) {
  const cotUrl = `https://publicreporting.cftc.gov/resource/72hh-3qpy.json?cftc_contract_market_code=${asset.cftcCode}&$order=report_date_as_yyyy_mm_dd%20DESC&$limit=280`;
  const [cotRaw, priceInfo] = await Promise.all([
    httpGetJson(cotUrl),
    fetchYahooOrStooqMap([asset.symbol], asset.stooqSymbol, asset.digits)
  ]);

  const seen = new Set();
  const sorted = cotRaw
    .filter(r => r.report_date_as_yyyy_mm_dd)
    .sort((a, b) => a.report_date_as_yyyy_mm_dd.localeCompare(b.report_date_as_yyyy_mm_dd))
    .filter(r => {
      const d = r.report_date_as_yyyy_mm_dd.slice(0, 10);
      if (seen.has(d)) return false;
      seen.add(d);
      return true;
    });

  const rawRows = [];
  for (const r of sorted) {
    const d = r.report_date_as_yyyy_mm_dd.slice(0, 10);
    const p = getCloseOnOrBefore(priceInfo.map, d);
    if (p === null) continue;
    const ml = parseInt(r.m_money_positions_long_all || '0', 10);
    const ms = parseInt(r.m_money_positions_short_all || '0', 10);
    const mn = ml - ms;
    const pmL = parseInt(r.prod_merc_positions_long || '0', 10);
    const pmS = parseInt(r.prod_merc_positions_short || '0', 10);
    const swL = parseInt(r.swap_positions_long_all || '0', 10);
    const swS = parseInt(r.swap__positions_short_all || '0', 10);
    const oi = parseInt(r.open_interest_all || '0', 10);
    rawRows.push({ d, p, oi, ml, ms, mn, pm: pmL - pmS, sw: swL - swS });
  }
  return { rawRows, priceMap: priceInfo.map, priceSource: priceInfo.priceSource };
}

function buildPlumbingSnapshot(plumbMaps, dates, i) {
  const d = dates[i];
  // 严格 <= 周二（H.4.1 为周三口径，所以此处拿到的是前一周三已公布的官方 H.4.1，零前瞻！）
  const walclM = getCloseOnOrBefore(plumbMaps.walcl, d, 14) ?? 7000000;
  const tgaM = getCloseOnOrBefore(plumbMaps.tga, d, 14) ?? 500000;
  const rrpB = getCloseOnOrBefore(plumbMaps.rrp, d, 14) ?? 0;
  const resM = getCloseOnOrBefore(plumbMaps.reserves, d, 14) ?? 3200000;

  const netLiqB = (walclM - tgaM) / 1000 - rrpB;
  const walclB = walclM / 1000;
  const tgaB = tgaM / 1000;
  const resB = resM / 1000;

  const real10y = getCloseOnOrBefore(plumbMaps.real10y, d, 10) ?? 1.8;
  const sofr = getCloseOnOrBefore(plumbMaps.sofr, d, 10) ?? 4.5;
  const iorb = getCloseOnOrBefore(plumbMaps.iorb, d, 14) ?? 4.5;
  const sofrIorbBps = Math.round((sofr - iorb) * 100);
  const sofrPeak4wBps = maxSofrSpreadLast28Days(plumbMaps.sofr, plumbMaps.iorb, d);

  return {
    walclT: Number((walclB / 1000).toFixed(3)),
    netLiqT: Number((netLiqB / 1000).toFixed(3)),
    netLiqB: Math.round(netLiqB),
    reservesT: Number((resB / 1000).toFixed(3)),
    reservesB: Math.round(resB),
    tgaB: Math.round(tgaB),
    rrpB: Math.round(rrpB),
    real10y: Number(real10y.toFixed(2)),
    sofr: Number(sofr.toFixed(2)),
    iorb: Number(iorb.toFixed(2)),
    sofrIorbBps,
    sofrPeak4wBps
  };
}

function enrichAssetSeries(asset, rawRows, macroMaps, plumbMaps, peerPriceMaps) {
  const rsiArr = calcRsiSeries(rawRows, 14);
  const volArr = rawRows.map((_, i) => calcAnnualizedVol(rawRows, i, 12));
  const dates = rawRows.map(r => r.d);
  const rawPlumb = rawRows.map((_, i) => buildPlumbingSnapshot(plumbMaps, dates, i));

  return rawRows.map((cur, i) => {
    const prev = i > 0 ? rawRows[i - 1] : null;
    const winStart = Math.max(0, i - 51);
    let min52 = cur.mn, max52 = cur.mn;
    let minVol52 = volArr[i], maxVol52 = volArr[i];
    for (let k = winStart; k <= i; k++) {
      if (rawRows[k].mn < min52) min52 = rawRows[k].mn;
      if (rawRows[k].mn > max52) max52 = rawRows[k].mn;
      if (volArr[k] < minVol52) minVol52 = volArr[k];
      if (volArr[k] > maxVol52) maxVol52 = volArr[k];
    }

    let maxMl16 = cur.ml, maxMn16 = cur.mn;
    for (let k = Math.max(0, i - 16); k <= i; k++) {
      if (rawRows[k].ml > maxMl16) maxMl16 = rawRows[k].ml;
      if (rawRows[k].mn > maxMn16) maxMn16 = rawRows[k].mn;
    }

    let hi12 = cur.p, lo12 = cur.p;
    if (i >= 2) {
      hi12 = -Infinity; lo12 = Infinity;
      for (let k = Math.max(0, i - 12); k <= i - 1; k++) {
        if (rawRows[k].p > hi12) hi12 = rawRows[k].p;
        if (rawRows[k].p < lo12) lo12 = rawRows[k].p;
      }
    }

    const pct = max52 > min52 ? Number((((cur.mn - min52) / (max52 - min52)) * 100).toFixed(1)) : 50;
    const volPct52 = maxVol52 > minVol52 ? Number((((volArr[i] - minVol52) / (maxVol52 - minVol52)) * 100).toFixed(1)) : 50;

    const dp = prev && prev.p ? Number((((cur.p - prev.p) / prev.p) * 100).toFixed(2)) : 0;
    const p4 = rawRows[Math.max(0, i - 4)].p;
    const p13 = rawRows[Math.max(0, i - 13)].p;
    const dp4 = p4 ? Number((((cur.p - p4) / p4) * 100).toFixed(2)) : 0;
    const dp13 = p13 ? Number((((cur.p - p13) / p13) * 100).toFixed(2)) : 0;

    const ma4 = Number(calcSma(rawRows, i, 4).toFixed(asset.digits));
    const ma13 = Number(calcSma(rawRows, i, 13).toFixed(asset.digits));
    const ma26 = Number(calcSma(rawRows, i, 26).toFixed(asset.digits));

    const dxy = getCloseOnOrBefore(macroMaps.dxy, cur.d) ?? 100;
    const dxy1w = pctChangeFromMap(macroMaps.dxy, dates, i, 1);
    const dxy4w = pctChangeFromMap(macroMaps.dxy, dates, i, 4);
    const dxy13w = pctChangeFromMap(macroMaps.dxy, dates, i, 13);
    const ust10y = getCloseOnOrBefore(macroMaps.ust10y, cur.d) ?? 4.0;
    const ust10y4wDiff = diffFromMap(macroMaps.ust10y, dates, i, 4);
    const spx = getCloseOnOrBefore(macroMaps.spx, cur.d) ?? 5000;
    const spx4w = pctChangeFromMap(macroMaps.spx, dates, i, 4);
    const spx13w = pctChangeFromMap(macroMaps.spx, dates, i, 13);
    const vix = getCloseOnOrBefore(macroMaps.vix, cur.d) ?? 18;
    const vix4wDiff = diffFromMap(macroMaps.vix, dates, i, 4);

    const pGold = getCloseOnOrBefore(peerPriceMaps.gold, cur.d);
    const pCopper = getCloseOnOrBefore(peerPriceMaps.copper, cur.d);
    const pSilver = getCloseOnOrBefore(peerPriceMaps.silver, cur.d);
    const cuAu4w = pctChangeFromMap(peerPriceMaps.copper, dates, i, 4) - pctChangeFromMap(peerPriceMaps.gold, dates, i, 4);
    const crude13w = pctChangeFromMap(peerPriceMaps.crude, dates, i, 13);
    const auAgRatio = (pGold && pSilver) ? Number((pGold / pSilver).toFixed(1)) : 80;
    const cuAuRatio = (pCopper && pGold) ? Number(((pCopper / pGold) * 1000).toFixed(3)) : 1.5;

    const pl = rawPlumb[i];
    const pl4 = rawPlumb[Math.max(0, i - 4)];
    const pl13 = rawPlumb[Math.max(0, i - 13)];
    const plumbing = {
      ...pl,
      netLiq4wB: pl.netLiqB - pl4.netLiqB,
      netLiq13wB: pl.netLiqB - pl13.netLiqB,
      reserves4wB: pl.reservesB - pl4.reservesB,
      reserves13wB: pl.reservesB - pl13.reservesB,
      tga4wB: pl.tgaB - pl4.tgaB,
      rrp4wB: pl.rrpB - pl4.rrpB,
      real10y4wBps: Math.round((pl.real10y - pl4.real10y) * 100),
      real10y13wBps: Math.round((pl.real10y - pl13.real10y) * 100),
      breakeven10y: Number((ust10y - pl.real10y).toFixed(2))
    };

    return {
      ...cur,
      dp,
      dp4,
      dp13,
      doi: prev ? cur.oi - prev.oi : 0,
      dml: prev ? cur.ml - prev.ml : 0,
      dms: prev ? cur.ms - prev.ms : 0,
      dmn: prev ? cur.mn - prev.mn : 0,
      dpm: prev ? cur.pm - prev.pm : 0,
      dsw: prev ? cur.sw - prev.sw : 0,
      pct,
      min52,
      max52,
      maxMl16,
      maxMn16,
      ma4,
      ma13,
      ma26,
      hi12,
      lo12,
      rsi14: rsiArr[i],
      prevRsi14: i > 0 ? rsiArr[i - 1] : 50,
      vol12: volArr[i],
      volPct52,
      macro: {
        dxy,
        dxy1w,
        dxy4w,
        dxy13w,
        ust10y,
        ust10y4wBps: Math.round(ust10y4wDiff * 100),
        spx,
        spx4w,
        spx13w,
        vix,
        vix4wDiff,
        cuAuRatio,
        cuAu4w: Number(cuAu4w.toFixed(2)),
        crude13w,
        auAgRatio
      },
      plumbing
    };
  });
}

async function fetchAllData(log = console.log) {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  log('=== 1/3 拉取美联储官方 H.4.1 / 财政部 TIPS 真实利率 / 纽约联储 SOFR & EFFR ===');
  const [h41, real10y, nyRates] = await Promise.all([
    fetchFedH41(),
    fetchTreasuryRealYields(),
    fetchNyFedRates()
  ]);
  log(`  -> Fed H.4.1: ${h41.walcl.size} weeks | Treasury 10Y Real Yield: ${real10y.size} days | NY Fed SOFR: ${nyRates.sofr.size} days`);
  const plumbMaps = { ...h41, real10y, sofr: nyRates.sofr, iorb: nyRates.iorb };

  log('=== 2/3 拉取跨资产宏观锚 (DXY / 10Y UST / S&P 500 / VIX) ===');
  const macroMaps = {};
  const macroMeta = {};
  for (const m of MACRO_SERIES) {
    log(`Fetching ${m.name} (${m.symbols.join('/')})...`);
    const info = await fetchYahooOrStooqMap(m.symbols, m.stooqSymbol, m.digits);
    macroMaps[m.id] = info.map;
    macroMeta[m.id] = { name: m.name, source: info.priceSource, days: info.map.size };
    log(`  -> ${info.map.size} trading days [${info.priceSource}]`);
  }

  log('=== 3/3 拉取四大商品 CFTC COT 与日线收盘价 ===');
  const rawAssets = {};
  const peerPriceMaps = {};
  for (const asset of ASSETS) {
    log(`Fetching ${asset.name} (${asset.cftcCode} / ${asset.symbol})...`);
    rawAssets[asset.id] = await fetchRawAsset(asset);
    peerPriceMaps[asset.id] = rawAssets[asset.id].priceMap;
  }

  const assetsOut = {};
  for (const asset of ASSETS) {
    const raw = rawAssets[asset.id];
    const series = enrichAssetSeries(asset, raw.rawRows, macroMaps, plumbMaps, peerPriceMaps);
    assetsOut[asset.id] = {
      meta: asset,
      priceSource: raw.priceSource,
      count: series.length,
      range: series.length ? [series[0].d, series[series.length - 1].d] : [],
      series
    };
    const latest = series[series.length - 1];
    const pl = latest?.plumbing;
    log(`  -> Enriched ${asset.name}: ${series.length}w (${series[0]?.d}..${latest?.d}), close=${latest?.p}, NetLiq=$${pl?.netLiqT}T, Res=$${pl?.reservesT}T, TGA=$${pl?.tgaB}B, RRP=$${pl?.rrpB}B, Real10Y=${pl?.real10y}%, SOFR-IORB=${pl?.sofrIorbBps}bps`);
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    source: 'CFTC COT × Yahoo Cross-Asset × Federal Reserve H.4.1 × US Treasury TIPS × NY Fed SOFR/EFFR',
    macroMeta,
    plumbingMeta: {
      h41Weeks: h41.walcl.size,
      real10yDays: real10y.size,
      sofrDays: nyRates.sofr.size
    },
    assets: assetsOut
  };
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload), 'utf8');
  log(`Saved enriched dataset with Official Fed Plumbing to ${OUT_FILE}`);
  return payload;
}

if (require.main === module) {
  fetchAllData().catch(err => {
    console.error('Fetch failed:', err);
    process.exit(1);
  });
}

module.exports = { ASSETS, MACRO_SERIES, fetchAllData, OUT_FILE };
