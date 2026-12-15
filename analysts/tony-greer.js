/**
 * 实战交易员插件 #4：Tony Greer & Brent Donnelly
 * 流派：机构交易台战术量价 × 叙事/筹码证伪流（Desk Tactical Price Action & Positioning Failure）
 * MacroVoices 代表背景：TG Macro（前高盛/摩根大通商品点位交易员）× Spectra Markets（前汇丰/野村外汇宏观交易台主管）
 *
 * 核心杀招：不接飞刀、不死扛信仰，专打「拥挤筹码被价格反走证伪（Failed Move）」与「顶着强美元逆势走强的真内生 Alpha」，每笔必带紧止损锚。
 * 严格约束：只读取 series[0..anchorIdx]，零前瞻偏差。
 */

function fmtNum(n, sign = false) {
  if (n === null || n === undefined || Number.isNaN(n)) return '0';
  const s = Math.abs(Math.round(n)).toLocaleString('en-US');
  if (n > 0) return sign ? `+${s}` : s;
  if (n < 0) return `-${s}`;
  return '0';
}

function fmtPrice(p, digits = 2) {
  return `$${Number(p).toFixed(digits)}`;
}

function getMoveThreshold(assetId) {
  return (assetId === 'silver' || assetId === 'crude') ? 4.0 : 3.0;
}

const tonyGreer = {
  id: 'tony-greer',
  name: 'Greer & Donnelly (Desk)',
  title: 'TG Macro / Spectra · 交易台战术量价与叙事证伪流',
  styleTag: '战术证伪 · RSI/相对美元强弱',
  status: 'active',
  supportedAssets: ['gold', 'copper', 'silver', 'crude'],
  methodology: {
    summary: '典型一线自营交易台（Prop Desk）打法：不替三年后的宏大叙事买单，专门猎杀“市场共识/筹码站在一边，但价格拒绝配合甚至反走”的证伪瞬间（Failed Breakdown / Exhaustion Fade），以及顶着强美元逆势上涨的内生强势品种，进场即卡死紧止损位。',
    coreSteps: [
      '检测「价格对筹码的证伪」：空头猛加或分位极低但周线收阳企稳（空头陷阱），或高分位 + RSI>68 超买掉头（多头力竭）',
      '测算相对美元指数（DXY）的内生 Alpha：当美元大涨都砸不动的商品，一旦美元喘息就是领涨龙头',
      '没有清晰的非对称止损锚点时一律保持空仓（Flat），拒绝在垃圾时间硬凑交易'
    ],
    strengths: [
      '兼顾左侧的高赔率与右侧的价格确认（等价格止跌收阳才扣扳机，大幅降低左侧接飞刀阵亡率）',
      '擅长捕捉“美元压不住”的品种内生强弱切换，战术盈亏比极清晰'
    ],
    blindSpots: [
      '止损卡得紧，在突发新闻毛刺（Stop-hunting 扫止损）行情里容易被震出局后看着行情按原方向起飞',
      '在钝化逼空的超级单边行情里，过早因为 RSI 超买拐头而平仓或反手容易错失最后一段加速浪'
    ]
  },

  diagnose(series, anchorIdx, assetMeta) {
    const a = series[anchorIdx];
    const prev = anchorIdx > 0 ? series[anchorIdx - 1] : a;
    const m = a.macro || { dxy: 100, dxy1w: 0, dxy4w: 0, vix: 18 };
    const digits = assetMeta.digits ?? 2;
    const thr = getMoveThreshold(assetMeta.id);

    const rsi = a.rsi14 ?? 50;
    const prevRsi = a.prevRsi14 ?? 50;
    const ma4 = a.ma4 ?? a.p;
    const ma13 = a.ma13 ?? a.p;
    const lo2w = Math.min(a.p, prev.p) * 0.985;
    const hi2w = Math.max(a.p, prev.p) * 1.015;

    // 相对美元内生强度：商品涨% + 美元涨%（正常负相关之和≈0；若 > +2.5% 说明显著逆美元走强）
    const alphaVsUsd1w = Number((a.dp + m.dxy1w).toFixed(2));
    const alphaVsUsd4w = Number((a.dp4 + m.dxy4w).toFixed(2));

    // 战术证伪扳机判定：真正的空头陷阱反包（Failed Breakdown）需收复 4W 枢轴或拉出 >=2% 阳线吞没前阴线，绝非下跌途中的微弱死猫跳
    const reclaimedPivot = a.p >= ma4 || (prev.dp < -1.5 && a.dp >= Math.max(2.0, Math.abs(prev.dp) * 0.75));
    const isFailedBreakdownSqueeze =
      (a.pct <= 25 || prevRsi <= 36) &&
      a.dp >= 1.6 &&
      reclaimedPivot &&
      (a.dms > 0 || a.dms < -1000 || prev.dp <= -1.5 || alphaVsUsd1w >= 2.0);

    const isExhaustionFade =
      (rsi >= 68 || prevRsi >= 70) &&
      a.pct >= 78 &&
      (a.dp <= 0.4 || rsi < prevRsi - 1.2 || a.dml < 0);

    const isUsdDefyingIgnition =
      m.dxy4w >= 0.6 &&
      a.dp4 >= 2.5 &&
      a.p >= ma4 &&
      rsi >= 50 &&
      rsi < 70;

    const isTacticalBreakdown =
      a.p < ma4 &&
      a.p < ma13 &&
      a.dp <= -2.0 &&
      alphaVsUsd4w <= -2.5 &&
      rsi > 33;

    let regimeId = 'desk_flat_wait';
    let regimeLabel = '交易台空仓待机';
    let bias = 'neutral';
    let verdictTone = 'neutral';
    let verdict = '';
    let steps = [];
    let tip = '';
    let nemesis = null;

    if (isFailedBreakdownSqueeze) {
      regimeId = 'desk_failed_breakdown';
      regimeLabel = '空头陷阱证伪反击';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = `战术做多扳机触发：低位拒绝下跌 + 周线反包（+${a.dp}%），紧卡前低打空头止损`;
      steps = [
        `【第一步 · 捕捉看空共识证伪】筹码处于 ${a.pct}% 低分位、14周 RSI=${rsi}（前值 ${prevRsi}），${a.dms > 0 ? `本周甚至还有 ${fmtNum(a.dms, true)} 手滞后空头追进来，` : ''}但价格非但没继续崩，反而拉出 +${a.dp}% 企稳阳线！`,
        `【第二步 · 校验对美元内生韧性】当周美元指数 ${m.dxy1w >= 0 ? '+' : ''}${m.dxy1w}%（DXY=${m.dxy}），本品种相对美元超额强度 ${alphaVsUsd1w >= 0 ? '+' : ''}${alphaVsUsd1w}%——卖盘动能已被实质性吸收。`,
        `【第三步 · 交易台执行与止损锚】现价 ${fmtPrice(a.p, digits)} 右侧第一枪进场做多；硬止损死卡在近期低点下方 ${fmtPrice(lo2w, digits)}（破新低无条件认输），上方第一目标看 13 周均线 ${fmtPrice(ma13, digits)}。`
      ];
      tip = '💡 交易台弹幕：Brent Donnelly 最推崇的教科书买点——“Bad news / bearish positioning + price up = 市场已经没有卖家了”。等这根阳线出来再买，比闭眼左侧抄底安全十倍。';
      nemesis = {
        name: '宿敌拆台 · 系统化空头趋势 / 死猫跳猎杀流',
        matchup: '属性克制：熊市下跌中继经常出现单周 2%–3% 的空头回补死猫跳，随后再创新低扫穿紧止损',
        stance: '“大均线还在头上压着，一根单周反弹阳线90%是骗炮的死猫跳！”',
        points: [
          `目前价格 ${fmtPrice(a.p, digits)} 对比 13 周均线 ${fmtPrice(ma13, digits)} 仍处弱势，单周阳线可能只是空头周末前落袋平仓。`,
          `把止损卡在 ${fmtPrice(lo2w, digits)} 这么紧的位置，下周随便一根洗盘下影线就能把你扫出局。`
        ]
      };
    } else if (isExhaustionFade) {
      regimeId = 'desk_exhaustion_fade';
      regimeLabel = '超买力竭战术反手';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `多头力竭警报（RSI ${rsi} + COT ${a.pct}% 分位滞涨）：锁利平多 / 轻仓战术摸顶`;
      steps = [
        `【第一步 · 动量超买钝化拐头】14 周 RSI 冲至 ${rsi}（前周 ${prevRsi}）超买警戒带，同时 CFTC 净多挤在 ${a.pct}% 高分位，本周价格变化 ${a.dp >= 0 ? '+' : ''}${a.dp}% 已显露推升乏力。`,
        `【第二步 · 盘口筹码松动核查】当周基金多头变动 ${fmtNum(a.dml, true)} 手，4周相对美元表现 ${alphaVsUsd4w >= 0 ? '+' : ''}${alphaVsUsd4w}%——好故事已经全在价格里，边际买盘开始枯竭。`,
        `【第三步 · 战术风控纪律】多单果断减半锁利；激进反手空单止损严格设在近期高点上方 ${fmtPrice(hi2w, digits)}（若放量再创新高立刻止损不死扛），回撤目标看 4W/13W 均线 ${fmtPrice(ma4, digits)} ~ ${fmtPrice(ma13, digits)}。`
      ];
      tip = '💡 交易台弹幕：Tony Greer 的交易台信条——当全世界都在电视上喊同一个做多故事、RSI 飙过 70 且价格推不动时，先把利润揣进口袋的人才能活过下一轮暴跌。';
      nemesis = {
        name: '宿敌拆台 · 肥尾趋势动量 / 实物逼空流',
        matchup: '属性克制：真正的历史级逼空行情可以在 RSI>70 的超买区连续钝化一两个月',
        stance: '“牛市里看 RSI 超买就去摸顶做空，是交易台老手最经典的踏空方式！”',
        points: [
          '大宗商品一旦发生现货逼仓或央行抢筹，RSI 从 70 涨到 85 的那一段往往是斜率最陡的主升浪。',
          `虽然你设了 ${fmtPrice(hi2w, digits)} 的紧止损不会爆仓，但连续摸顶被扫止损三次同样会严重磨损心态。`
        ]
      };
    } else if (isUsdDefyingIgnition) {
      regimeId = 'desk_usd_defying_alpha';
      regimeLabel = '逆强美元真强势';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = `顶着强美元（DXY 4周 +${m.dxy4w}%）逆势走强 +${a.dp4}%：锁定领涨真龙头`;
      steps = [
        `【第一步 · 识别跨市场超额韧性】近 4 周美元指数上涨 +${m.dxy4w}%（DXY=${m.dxy}），按常规负相关商品本该下跌，但 ${assetMeta.shortName} 反而逆势拉升 +${a.dp4}%（超额 Alpha +${alphaVsUsd4w}%）！`,
        `【第二步 · 确认技术甜点区】现价 ${fmtPrice(a.p, digits)} 站稳 4 周均线 ${fmtPrice(ma4, digits)} 之上，14 周 RSI=${rsi} 处于 50–70 强势且未极端透支的黄金区间。`,
        `【第三步 · 战术跟随与止损】顺势跟进多头，以 4 周均线 ${fmtPrice(ma4, digits)} 作为移动防守位——一旦后续美元高位回落，该品种大概率迎来加速补涨。`
      ];
      tip = '💡 交易台弹幕：Tony Greer 最爱找的盘面信号——“当美元拎着铁锤砸盘都砸不绿某个商品时，说明水下有巨大的实物或主权买盘在吸筹”。';
      nemesis = {
        name: '宿敌拆台 · 宏观补跌 / 流动性终极重力流',
        matchup: '属性克制：如果美元继续加速暴冲突破临界点，前期抗跌品种往往在最后阶段发生剧烈补跌',
        stance: '“强美元初期抗跌，不代表美元涨上天还能一直独善其身！”',
        points: [
          `当前 10Y 美债 ${m.ust10y}%、VIX ${m.vix}，若宏观紧缩升级引发跨资产流动性抽水，前期获利丰厚的抗跌强势品种反而会被基金优先卖出变现。`,
          `同时留意 COT 分位已达 ${a.pct}%，需谨防补跌踩踏。`
        ]
      };
    } else if (isTacticalBreakdown) {
      regimeId = 'desk_tactical_short';
      regimeLabel = '破位弱势顺空';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `失守双均线 + 相对美元显著跑输（${alphaVsUsd4w}%）：战术顺势做空`;
      steps = [
        `【第一步 · 量价破位确认】锚点周大跌 ${a.dp}% 至 ${fmtPrice(a.p, digits)}，跌穿 4W（${fmtPrice(ma4, digits)}）与 13W（${fmtPrice(ma13, digits)}）均线支撑，盘口多头承接溃散。`,
        `【第二步 · 下行空间评估】近 4 周相对美元超额表现 ${alphaVsUsd4w}%，明显弱于大盘；且 14 周 RSI=${rsi} 尚未进入 <33 极端超卖区，惯性杀跌空间仍在。`,
        `【第三步 · 空单止损纪律】空单防守线压在 4 周均线 ${fmtPrice(ma4, digits)}；若后续 RSI 砸破 32 且出现单周放量阳线反包则立刻平空走人。`
      ];
      tip = '💡 交易台弹幕：破位第一枪敢顺手做空、到底部超卖反包时绝不恋战——战术交易员赚的是“多头被迫止损出逃”那三四周最流畅的钱。';
      nemesis = {
        name: '宿敌拆台 · 价值支撑 / 突发利好轧空流',
        matchup: '属性克制：破位后追空一旦撞上政策救市或供给中断头条，反弹打脸极快',
        stance: '“大阴线砸完才去追空，盈亏比已经没有刚破位那天舒服了！”',
        points: [
          `经过本周 ${a.dp}% 急跌后，基金净多分位已降至 ${a.pct}%，短线乖离率明显拉大。`,
          '如果下周美元回落或出现产业减产消息，追在阴线尾巴上的空单很容易挨一记反抽耳光。'
        ]
      };
    } else {
      regimeId = 'desk_flat_wait';
      regimeLabel = '交易台空仓观望';
      bias = 'neutral';
      verdictTone = 'neutral';
      verdict = `无高赔率证伪扳机（RSI ${rsi} / 分位 ${a.pct}%）：交易台保持 Flat 空仓，拒绝硬做`;
      steps = [
        `【第一步 · 扫描证伪条件】现价 ${fmtPrice(a.p, digits)}（本周 ${a.dp >= 0 ? '+' : ''}${a.dp}%），COT 分位 ${a.pct}%、14周 RSI=${rsi}——既无极端洗盘后的阳线反包，也无极端超买后的滞涨力竭。`,
        `【第二步 · 相对美元比价】当周相对美元强度 ${alphaVsUsd1w >= 0 ? '+' : ''}${alphaVsUsd1w}%（4周 ${alphaVsUsd4w >= 0 ? '+' : ''}${alphaVsUsd4w}%），未见显著跨市场异常定价。`,
        `【第三步 · 严守自营交易员纪律】Brent Donnelly 铁律：当盘面给不出“窄止损、高赔率”的非对称入场点时，空仓（Flat）等待市场犯错就是最高级的策略。`
      ];
      tip = '💡 交易台弹幕：分析师每周都必须写出看涨或看跌观点交差，但真拿自己钱下注的交易员一年有一半时间在说“这周没我的牌，不打”。';
      nemesis = {
        name: '宿敌拆台 · 长线趋势配置 / 底仓持有流',
        matchup: '属性克制：只抓极端战术拐点的交易员，经常在温和慢牛里一直空仓看着价格慢慢爬高',
        stance: '“总想等最完美的极值证伪买点，小心一路温水煮青蛙慢牛踏空到底！”',
        points: [
          `当前 13 周均线在 ${fmtPrice(ma13, digits)}，如果行情以低波动小碎步沿着均线稳步推升，永远不会给你极端超卖抄底信号。`,
          '战术交易台适合抓波段拐点，但需要配合趋势底仓才不会错失慢牛主菜。'
        ]
      };
    }

    const oleExpectedDirection = bias === 'bullish' ? 'up' : (bias === 'bearish' ? 'down' : 'chop');
    const options = [
      {
        id: 'up',
        direction: 'up',
        tag: `剧本 A · 向上拉升（4周 ≥ +${thr}%）`,
        summary: '空头陷阱证伪轧空或内生强势延续，未来 4 周走出显著上行波段。'
      },
      {
        id: 'down',
        direction: 'down',
        tag: `剧本 B · 下杀回调（4周 ≤ -${thr}%）`,
        summary: '超买力竭回吐或均线破位惯性发酵，未来 4 周走出显著回调。'
      },
      {
        id: 'chop',
        direction: 'chop',
        tag: `剧本 C · 震荡消化（4周 ±${thr}% 内）`,
        summary: '缺乏极端错配催化剂，未来 4 周在区间内拉锯换手。'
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
      if (diag.regimeId === 'desk_flat_wait') continue;
      const r = series[i];
      const post4 = series[i + 4];
      const fwd4Pct = Number((((post4.p - r.p) / r.p) * 100).toFixed(2));
      const thr = diag.moveThresholdPct;
      const actualDir = fwd4Pct >= thr ? 'up' : (fwd4Pct <= -thr ? 'down' : 'chop');
      const oleHit = diag.oleExpectedDirection === actualDir;

      let weight = 1;
      if (diag.regimeId === 'desk_failed_breakdown' || diag.regimeId === 'desk_exhaustion_fade') weight += 3;
      if (diag.regimeId === 'desk_usd_defying_alpha') weight += 2;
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

module.exports = tonyGreer;
