/**
 * 实战交易员插件 #3：Darius Dale（42 Macro 创始人，前 Hedgeye 董事总经理）
 * 流派：跨资产 GIP 四象限宏观体制 × 波动率调整动量（Market-Implied Regime & VAMS）
 * MacroVoices 代表期数：#468, #489, #514, #546
 *
 * 核心数据驱动：实时对齐当周 DXY 美元指数、10Y 美债收益率、S&P 500、VIX、铜金比与原油通胀脉冲
 * 严格约束：只读取 series[0..anchorIdx]，零前瞻偏差。
 */

function fmtPrice(p, digits = 2) {
  return `$${Number(p).toFixed(digits)}`;
}

function getMoveThreshold(assetId) {
  return (assetId === 'silver' || assetId === 'crude') ? 4.0 : 3.0;
}

const dariusDale = {
  id: 'darius-dale',
  name: 'Darius Dale (42 Macro)',
  title: '42 Macro 创始人 · 跨资产四象限体制与 VAMS 风控流',
  styleTag: '跨资产四象限 · DXY/利率/VIX',
  status: 'active',
  supportedAssets: ['gold', 'copper', 'silver', 'crude'],
  methodology: {
    summary: '不听媒体叙事，用跨资产市场价格投票（标普500、铜金比、美元 DXY、10Y 美债、VIX）实时标定全球宏观所处象限（再通胀 Reflation / 滞胀 Stagflation / 通缩紧缩 Deflation / 金发姑娘 Goldilocks），再叠加本品种波动率调整动量（VAMS）做开火准入控制。',
    coreSteps: [
      '用 SPX 风险偏好 + 铜金比变化测算市场隐含增长脉冲（Growth Impulse），用原油/美债利率测算通胀脉冲',
      '检查美元指数（DXY）4 周动量与 VIX 恐慌水位：识别是否处于跨资产流动性抽水（Deflation / Risk-Off）一票否决期',
      '计算本品种波动率调整动量分（VAMS）：只在「宏观象限顺风 × VAMS 同向确认」时重仓出击'
    ],
    strengths: [
      '彻底解决“单看商品 COT 很便宜，结果撞上强美元和跨资产流动性紧缩被一路埋死”的系统性盲区',
      '能清晰区分黄金（滞胀/主权信用压力受益）与铜/原油（强依赖增长与再通胀顺风）的宏观分化'
    ],
    blindSpots: [
      '当单一品种发生极端微观供给冲击或关税挤仓（如局部库存枯竭）时，顶层宏观象限反应偏慢',
      '宏观体制切换拐点的最初 1–2 周，VAMS 信号需要等待价格确认而略晚于纯左侧筹码派'
    ]
  },

  diagnose(series, anchorIdx, assetMeta) {
    const a = series[anchorIdx];
    const m = a.macro || {
      dxy: 100, dxy1w: 0, dxy4w: 0, dxy13w: 0,
      ust10y: 4.0, ust10y4wBps: 0, spx: 5000, spx4w: 0, spx13w: 0,
      vix: 18, vix4wDiff: 0, cuAuRatio: 1.5, cuAu4w: 0, crude13w: 0, auAgRatio: 80
    };
    const digits = assetMeta.digits ?? 2;
    const thr = getMoveThreshold(assetMeta.id);
    const vol12 = Math.max(8, a.vol12 || 18);

    // 1. VAMS (Volatility-Adjusted Momentum Score): combine 4w & 13w momentum normalized by weekly/quarter vol
    const qVol = vol12 / 2; // ~quarter vol%
    const vams = Number((((a.dp4 * 0.55 + a.dp13 * 0.45) / Math.max(4, qVol))).toFixed(2));
    const vamsState = vams >= 0.35 ? '正向多头 (+1)' : (vams <= -0.35 ? '负向空头 (-1)' : '中性震荡 (0)');

    // 2. Market-Implied GIP Regime classification
    const liquidityCrunch = (m.vix >= 24 && m.spx4w <= -2.0) || (m.dxy4w >= 1.8 && m.spx4w <= -1.5) || (m.vix >= 28);
    const strongUsdHeadwind = m.dxy4w >= 1.3 && m.ust10y4wBps >= 15;
    const growthUp = (m.spx4w >= 0.8 && m.cuAu4w >= -0.5) || (m.spx13w >= 3.5 && m.cuAu4w > 0.5);
    const inflationUp = (m.ust10y4wBps >= 12) || (m.crude13w >= 5.0);

    const isPrecious = assetMeta.id === 'gold' || assetMeta.id === 'silver';
    const isGold = assetMeta.id === 'gold';

    let quadName = '';
    let regimeId = 'macro_neutral_transition';
    let regimeLabel = '宏观体制过渡';
    let bias = 'neutral';
    let verdictTone = 'neutral';
    let verdict = '';

    if (liquidityCrunch || (strongUsdHeadwind && !growthUp && vams < 0.2)) {
      quadName = 'Quad 4 · Deflation（通缩去杠杆 / 美元流动性抽水）';
      regimeId = 'macro_deflation_crunch';
      regimeLabel = 'Quad 4 通缩紧缩';
      if (isGold && vams > 0.45 && m.ust10y4wBps <= 0) {
        // 避险买美债+买黄金的罕见避险共振
        bias = 'bullish';
        verdictTone = 'bull';
        verdict = `Quad 4 避险特例：股市恐慌（VIX ${m.vix}）但美债收益率回落（${m.ust10y4wBps}bps），黄金 VAMS（${vams}）独强`;
      } else {
        bias = 'bearish';
        verdictTone = 'warn';
        verdict = `Quad 4 流动性逆风警报（DXY 4周 ${m.dxy4w >= 0 ? '+' : ''}${m.dxy4w}% / VIX ${m.vix}）：风控一票否决盲目抄底`;
      }
    } else if (growthUp && (inflationUp || m.dxy4w <= 0.6)) {
      quadName = 'Quad 2 · Reflation（再通胀扩张顺风）';
      regimeId = 'macro_reflation_tailwind';
      regimeLabel = 'Quad 2 再通胀顺风';
      if (vams >= -0.15) {
        bias = 'bullish';
        verdictTone = 'bull';
        verdict = `Quad 2 再通胀顺风确认 + VAMS（${vams}）共振：跨资产风险偏好支持做多`;
      } else {
        bias = 'neutral';
        verdictTone = 'neutral';
        verdict = `宏观处于 Quad 2 再通胀顺风，但本品种自身 VAMS（${vams}）掉队负向，暂缓重仓等转正`;
      }
    } else if (!growthUp && inflationUp) {
      quadName = 'Quad 3 · Stagflation（滞胀 / 利率与通胀粘性）';
      regimeId = 'macro_stagflation_split';
      regimeLabel = 'Quad 3 滞胀分化';
      if (isPrecious && vams >= 0.15 && m.dxy4w <= 1.2) {
        bias = 'bullish';
        verdictTone = 'bull';
        verdict = `Quad 3 滞胀/主权债务焦虑期：风险资产承压，但贵金属 VAMS（+${vams}）获避险顺风`;
      } else if (!isPrecious && vams <= -0.2) {
        bias = 'bearish';
        verdictTone = 'warn';
        verdict = `Quad 3 滞胀压制增长需求（铜金比 4周 ${m.cuAu4w >= 0 ? '+' : ''}${m.cuAu4w}%）+ VAMS 走负：周期品防守偏空`;
      } else {
        bias = 'neutral';
        verdictTone = 'neutral';
        verdict = `Quad 3 滞胀拉锯（10Y 美债 ${m.ust10y}%，4周 ${m.ust10y4wBps >= 0 ? '+' : ''}${m.ust10y4wBps}bps）：跨资产信号分化，严控敞口`;
      }
    } else {
      quadName = 'Quad 1 · Goldilocks（低波温和增长 / 美元利率平稳）';
      if (vams >= 0.45 && m.dxy4w <= 0.5) {
        regimeId = 'macro_goldilocks_vams_bull';
        regimeLabel = '低波顺风 + VAMS 强势';
        bias = 'bullish';
        verdictTone = 'bull';
        verdict = `宏观低波平稳（VIX ${m.vix} / DXY ${m.dxy}）+ 本品种 VAMS 强劲（+${vams}）：允许顺势配置多头`;
      } else if (vams <= -0.45 && m.dxy4w >= 0.5) {
        regimeId = 'macro_usd_squeeze_bear';
        regimeLabel = '美元压制 + VAMS 走弱';
        bias = 'bearish';
        verdictTone = 'warn';
        verdict = `美元边际走强（DXY 4周 +${m.dxy4w}%）叠加本品种 VAMS 恶化（${vams}）：系统维持空头/回避配置`;
      } else {
        regimeId = 'macro_neutral_transition';
        regimeLabel = '跨资产中性切换';
        bias = 'neutral';
        verdictTone = 'neutral';
        verdict = `跨资产宏观处于 ${quadName.split(' ')[0]} 温和期，VAMS=${vams} 未达强趋势阈值，保持轻仓纪律`;
      }
    }

    const steps = [
      `【第一步 · 跨资产市场隐含象限】标普500 4周 ${m.spx4w >= 0 ? '+' : ''}${m.spx4w}%（VIX=${m.vix}），铜金比 4周 ${m.cuAu4w >= 0 ? '+' : ''}${m.cuAu4w}%，原油13周 ${m.crude13w >= 0 ? '+' : ''}${m.crude13w}% → 当前市场投票定位于「${quadName}」。`,
      `【第二步 · 美元与美债分母端审计】美元指数 DXY 报 ${m.dxy}（4周 ${m.dxy4w >= 0 ? '+' : ''}${m.dxy4w}%），10Y 美债收益率 ${m.ust10y}%（4周 ${m.ust10y4wBps >= 0 ? '+' : ''}${m.ust10y4wBps}bps）——${m.dxy4w > 1.0 ? '美元走强对大宗商品构成显著估值逆风' : (m.dxy4w < -1.0 ? '弱美元正在为商品提供流动性顺风' : '汇率与利率分母端相对中性')}。`,
      `【第三步 · VAMS 波动率调整动量准入】${assetMeta.name} 现价 ${fmtPrice(a.p, digits)}（4周 ${a.dp4 >= 0 ? '+' : ''}${a.dp4}% / 13周 ${a.dp13 >= 0 ? '+' : ''}${a.dp13}%，年化波动率 ${vol12}%），算得 VAMS = ${vams}（${vamsState}）。42 Macro 铁律：绝不逆着 VAMS 和流动性象限硬扛重仓。`
    ];

    const tip = '💡 42 Macro 弹幕：Darius Dale 著名的 “KISS 风控法则”——宏观叙事谁都会讲，但只要美元（DXY）和恐慌指数（VIX）同时向上破位进入 Quad 4，先砍风险敞口保命，等 VAMS 重新翻正再买回来永远不迟。';

    const nemesis = {
      name: '宿敌拆台 · 微观实物紧缺 / 左侧筹码极值流',
      matchup: '属性克制：顶层跨资产象限在商品自身发生极端洗盘或局部逼仓时会滞后半拍',
      stance: bias === 'bearish'
        ? '“盯着标普、VIX 和美元看空商品，小心漏掉商品自身已经洗无可洗的微观反转！”'
        : '“宏观顺风再漂亮，如果期货盘子里全是多头杠杆，照样会先来一波残暴洗盘！”',
      points: [
        `当前该品种自身 CFTC 基金净多处于 52 周 ${a.pct}% 分位（金银比 ${m.auAgRatio}），微观筹码拥挤度与顶层宏观象限并非总是同步。`,
        bias === 'bearish'
          ? '2025 年 4 月关税风暴等经典案例里，跨资产 VIX 爆表砸出 Quad 4 恐慌极值当天，恰恰是黄金和铜被强平错杀的绝佳左侧买点。'
          : '在再通胀共识最强烈的阶段，往往也是所有宏观基金扎堆买满商品的时候，一旦美元意外反弹极易触发集体止损。'
      ]
    };

    const oleExpectedDirection = bias === 'bullish' ? 'up' : (bias === 'bearish' ? 'down' : 'chop');
    const options = [
      {
        id: 'up',
        direction: 'up',
        tag: `剧本 A · 向上拉升（4周 ≥ +${thr}%）`,
        summary: '再通胀/弱美元顺风或避险买盘发力，未来 4 周走出显著上涨波段。'
      },
      {
        id: 'down',
        direction: 'down',
        tag: `剧本 B · 下杀回调（4周 ≤ -${thr}%）`,
        summary: 'Quad 4 流动性紧缩或强美元/高利率压制发酵，未来 4 周承压下挫。'
      },
      {
        id: 'chop',
        direction: 'chop',
        tag: `剧本 C · 震荡消化（4周 ±${thr}% 内）`,
        summary: '宏观象限与品种自身动量相互牵制，未来 4 周维持区间宽幅整理。'
      }
    ];

    return {
      analystId: this.id,
      analystName: this.name,
      analystTitle: this.title,
      regimeId,
      regimeLabel,
      bias,
      oleExpectedDirection,
      moveThresholdPct: thr,
      verdictTone,
      verdict,
      steps,
      tip,
      nemesis,
      options
    };
  },

  scanInterestingMoments(series, assetMeta) {
    const minAnchor = 20;
    const maxAnchor = series.length - 7;
    if (maxAnchor <= minAnchor) return [];
    const candidates = [];
    let lastPickedIdx = -99;

    for (let i = minAnchor; i <= maxAnchor; i++) {
      const diag = this.diagnose(series, i, assetMeta);
      if (diag.regimeId === 'macro_neutral_transition') continue;
      const r = series[i];
      const post4 = series[i + 4];
      const fwd4Pct = Number((((post4.p - r.p) / r.p) * 100).toFixed(2));
      const thr = diag.moveThresholdPct;
      const actualDir = fwd4Pct >= thr ? 'up' : (fwd4Pct <= -thr ? 'down' : 'chop');
      const oleHit = diag.oleExpectedDirection === actualDir;

      let weight = 1;
      if (diag.regimeId === 'macro_deflation_crunch' || diag.regimeId === 'macro_reflation_tailwind') weight += 3;
      if (Math.abs(fwd4Pct) >= thr * 2) weight += 2;

      if (i - lastPickedIdx < 4) {
        const prev = candidates[candidates.length - 1];
        if (weight > prev.weight) {
          candidates[candidates.length - 1] = {
            assetId: assetMeta.id, assetName: assetMeta.name, anchorIdx: i, date: r.d, price: r.p, pct: r.pct,
            regimeId: diag.regimeId, regimeLabel: diag.regimeLabel,
            oleExpectedDirection: diag.oleExpectedDirection, actualDir, oleHit, fwd4Pct, weight
          };
          lastPickedIdx = i;
        }
        continue;
      }
      candidates.push({
        assetId: assetMeta.id, assetName: assetMeta.name, anchorIdx: i, date: r.d, price: r.p, pct: r.pct,
        regimeId: diag.regimeId, regimeLabel: diag.regimeLabel,
        oleExpectedDirection: diag.oleExpectedDirection, actualDir, oleHit, fwd4Pct, weight
      });
      lastPickedIdx = i;
    }
    return candidates;
  }
};

module.exports = dariusDale;
