/**
 * 实战交易员插件 #2：Niels Kaastrup-Larsen & Charlie McElligott
 * 流派：系统化 CTA 趋势跟踪 × 波动率目标化风控（Systematic CTA Trend & Vol-Control）
 * MacroVoices 代表背景：DUNN Capital（50年老牌纯趋势 CTA）× Nomura 跨资产量化交易台
 *
 * 严格约束：只读取 series[0..anchorIdx]，零前瞻偏差。
 */

function fmtPrice(p, digits = 2) {
  return `$${Number(p).toFixed(digits)}`;
}

function getMoveThreshold(assetId) {
  return (assetId === 'silver' || assetId === 'crude') ? 4.0 : 3.0;
}

function buildStandardOptions(thr, contextHint) {
  return [
    {
      id: 'up',
      direction: 'up',
      tag: `剧本 A · 向上拉升（4周 ≥ +${thr}%）`,
      summary: contextHint.up || '动量延续或空头回补推动价格突破上行。'
    },
    {
      id: 'down',
      direction: 'down',
      tag: `剧本 B · 下杀回调（4周 ≤ -${thr}%）`,
      summary: contextHint.down || '趋势破位或高波去杠杆引发进一步抛压。'
    },
    {
      id: 'chop',
      direction: 'chop',
      tag: `剧本 C · 震荡消化（4周 ±${thr}% 内）`,
      summary: contextHint.chop || '多空均线纠缠或波动率降仓后进入区间拉锯。'
    }
  ];
}

const ctaTrend = {
  id: 'cta-trend',
  name: 'Niels & McElligott (CTA)',
  title: 'DUNN Capital / Nomura · 系统化 CTA 趋势与波动率风控流',
  styleTag: '右侧趋势 · Vol-Control',
  status: 'active',
  supportedAssets: ['gold', 'copper', 'silver', 'crude'],
  methodology: {
    summary: '彻底摒弃基本面主观预测与“便宜抄底”心理，严格按短/中/长三周期均线排列、12周唐奇安通道突破扳机做右侧顺势交易，并用 12 周实现波动率（Vol-Control）动态决定仓位杠杆。',
    coreSteps: [
      '扫描 4周（短线）、13周（季度）、26周（半年）三周期均线趋势得分（-3 到 +3）及 12 周通道突破点',
      '检查 12 周实现年化波动率分位：若波动率冲上 88% 极值区，强制触发 Vol-Control 机械砍仓降杠杆',
      '标定硬性多空翻转止损线（CTA Flip Trigger），未触发翻转前绝不猜测顶部或底部'
    ],
    strengths: [
      '能完整吃透结构性大单边肥尾行情（如黄金主升浪、能源逼空），绝不因“看着太贵”过早下车或逆势摸顶',
      '自带硬性止损与高波机械降仓纪律，从根本上杜绝扛单爆仓'
    ],
    blindSpots: [
      '在宽幅震荡市与 V 型强平反转底存在天然滞后，极易在底部地板追空或在假突破高点站岗（Whipsaw 磨损）',
      '当全市场 CTA 挤在同一条均线触发位时，一旦破位会引发机械式自我踩踏'
    ]
  },

  diagnose(series, anchorIdx, assetMeta) {
    const a = series[anchorIdx];
    const digits = assetMeta.digits ?? 2;
    const thr = getMoveThreshold(assetMeta.id);

    const ma4 = a.ma4 ?? a.p;
    const ma13 = a.ma13 ?? a.p;
    const ma26 = a.ma26 ?? a.p;
    const hi12 = a.hi12 ?? a.p;
    const lo12 = a.lo12 ?? a.p;
    const vol12 = a.vol12 ?? 20;
    const volPct = a.volPct52 ?? 50;

    const s4 = a.p >= ma4 ? 1 : -1;
    const s13 = a.p >= ma13 ? 1 : -1;
    const s26 = a.p >= ma26 ? 1 : -1;
    const trendScore = s4 + s13 + s26; // -3, -1, +1, +3

    const brokeUp12 = anchorIdx >= 12 && a.p > hi12;
    const brokeDn12 = anchorIdx >= 12 && a.p < lo12;
    const extremeVol = volPct >= 88;

    // Volatility-targeted sizing multiplier (target 18% annualized vol, capped 0.3x..1.5x)
    const rawSize = Math.min(1.5, Math.max(0.3, 18 / Math.max(8, vol12)));
    const sizeLabel = `${(rawSize * 100).toFixed(0)}% 标准风险敞口`;

    let regimeId = 'cta_whipsaw_chop';
    let regimeLabel = '均线纠缠震荡';
    let bias = 'neutral';
    let verdictTone = 'neutral';
    let verdict = '';
    let steps = [];
    let tip = '';
    let nemesis = null;

    if (extremeVol && Math.abs(a.dp) >= 3.5) {
      regimeId = 'cta_vol_deleveraging';
      regimeLabel = '高波机械降杠杆';
      bias = 'neutral';
      verdictTone = 'warn';
      verdict = `Vol-Control 警报触发：波动率飙至 ${vol12}%（52周 ${volPct}% 分位），机械砍仓防守`;
      steps = [
        `【第一步 · 波动率风控优先】12 周实现年化波动率升至 ${vol12}%（处于过去一年 ${volPct}% 极值分位），本周单周剧震 ${a.dp >= 0 ? '+' : ''}${a.dp}%。按风险平价与 Vol-Control 铁律，模型强制将敞口压缩至 ${sizeLabel}。`,
        `【第二步 · 扫描三周期信号】现价 ${fmtPrice(a.p, digits)} 对比三线：4周均线 ${fmtPrice(ma4, digits)} / 13周均线 ${fmtPrice(ma13, digits)} / 26周均线 ${fmtPrice(ma26, digits)}（趋势总分 ${trendScore > 0 ? '+' : ''}${trendScore}/3）。`,
        `【第三步 · 交易员执行纪律】Charlie McElligott 反复提示：当波动率突然爆表时，哪怕大趋势未完全翻空，量化基金也会被迫机械卖出降风险——等波动率收敛后再重新加回趋势仓位。`
      ];
      tip = '💡 交易台弹幕：很多散户不理解“为什么基本面没变、价格刚大涨或急跌，机构反而机械砍仓”——因为现代 CTA 买的是“单位波动率风险”，分母（波动率）翻倍，仓位就必须腰斩。';
      nemesis = {
        name: '宿敌拆台 · Ole Hansen / 恐慌洗盘抄底流',
        matchup: '属性克制：CTA 在波动率峰值被迫砍出的带血筹码，往往正是反转派眼里的黄金坑',
        stance: '“你们量化模型在波动率最高点机械割肉，正好把带血筹码喂给左侧猎手！”',
        points: [
          `当前 CFTC 基金净多处于 ${a.pct}% 分位，高波动率触发的机械去杠杆往往在 1–2 周内一次性出清弱手。`,
          '如果本次剧震只是跨资产保证金冲击而非长期基本面逆转，Vol-Control 被迫砍仓的位置很容易砍在阶段性地板或山腰。'
        ]
      };
    } else if (brokeUp12 && trendScore >= 1) {
      regimeId = 'cta_breakout_long';
      regimeLabel = '通道向上突破';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = `12 周通道突破点火（>${fmtPrice(hi12, digits)}）：系统满格顺势做多`;
      steps = [
        `【第一步 · 突破扳机确认】锚点收盘 ${fmtPrice(a.p, digits)} 正式突破前 12 周高点通道 ${fmtPrice(hi12, digits)}，三周期均线得分 ${trendScore > 0 ? '+' : ''}${trendScore}/3（4W ${fmtPrice(ma4, digits)} / 13W ${fmtPrice(ma13, digits)} / 26W ${fmtPrice(ma26, digits)}）。`,
        `【第二步 · 波动率配仓计算】当前 12 周年化波动率 ${vol12}%（52周 ${volPct}% 分位），模型分配仓位：${sizeLabel}，顺势加码多头。`,
        `【第三步 · 明确退出控制律】不设主观止盈上限（让肥尾利润奔跑）；短线减仓线设在 4 周均线 ${fmtPrice(ma4, digits)}，中线多翻空硬止损设在 13 周均线 ${fmtPrice(ma13, digits)}。`
      ];
      tip = '💡 交易台弹幕：Niels Kaastrup-Larsen 的核心生存哲学——趋势跟踪胜率往往只有 40% 左右，但它靠“绝不错过任何一次翻倍大单边 + 跌破均线无脑砍仓”实现正期望。';
      nemesis = {
        name: '宿敌拆台 · 商品均值回归 / COT 拥挤警报流',
        matchup: '属性克制：大宗商品受现货供需约束，高位追突破的假突破率显著高于股指与外汇',
        stance: '“等价格突破 12 周新高才追进去，小心刚好接盘在多头最拥挤的山顶！”',
        points: [
          `此时 CFTC 基金净多已处于 ${a.pct}% 分位（14周 RSI=${a.rsi14}），如果场内杠杆多头已经买满，突破很可能是最后一批动量资金点火。`,
          `一旦下周无法站稳 ${fmtPrice(hi12, digits)} 形成假突破（Failed Breakout），高分位回撤会直接打穿你的 4 周均线止损。`
        ]
      };
    } else if (trendScore === 3) {
      regimeId = 'cta_trend_long';
      regimeLabel = '多头趋势共振';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = `短/中/长三周期多头满格共振（+3/3）：顺势持多，严禁猜顶`;
      steps = [
        `【第一步 · 三线多头排列】现价 ${fmtPrice(a.p, digits)} 稳居 4W（${fmtPrice(ma4, digits)}）、13W（${fmtPrice(ma13, digits)}）、26W（${fmtPrice(ma26, digits)}）三条均线之上，量化趋势信号处于满格多头状态。`,
        `【第二步 · 风险预算与波动率】实现波动率 ${vol12}%（${volPct}% 分位），对应模型头寸 ${sizeLabel}；近 13 周累计动量 ${a.dp13 >= 0 ? '+' : ''}${a.dp13}%。`,
        `【第三步 · 移动止损锚点】只要周收盘不跌破 4W 均线 ${fmtPrice(ma4, digits)} 维持满配；若跌穿 13W 均线 ${fmtPrice(ma13, digits)} 则触发中线 CTA 多头清仓线（Flip Trigger）。`
      ];
      tip = '💡 交易台弹幕：业余选手看到连涨总想“逢高锁利”或摸顶做空，而系统化 CTA 在 +3 满格趋势里只有一个动作：把移动止损往上推，坐稳扶好。';
      nemesis = {
        name: '宿敌拆台 · 交易台超买力竭 / 筹码背离流',
        matchup: '属性克制：均线是滞后指标，顶部反转前总要先回吐一大截浮盈才触发均线死叉',
        stance: '“等跌破 13 周均线才跑，你得把山顶下来 8%–12% 的利润全吐回去！”',
        points: [
          `当前基金净多分位 ${a.pct}%、RSI ${a.rsi14}，若近期总多头停止增长或宏观美元转强，趋势随时可能高位钝化。`,
          '纯趋势策略在区间上沿最容易遭遇“买在高位、止损在低位”的回撤磨损。'
        ]
      };
    } else if (brokeDn12 && trendScore <= -1) {
      regimeId = 'cta_breakdown_short';
      regimeLabel = '破位系统翻空';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `跌穿 12 周通道低点（<${fmtPrice(lo12, digits)}）：CTA 机械翻空追击`;
      steps = [
        `【第一步 · 向下破位触发】锚点价 ${fmtPrice(a.p, digits)} 击穿前 12 周最低点 ${fmtPrice(lo12, digits)}，均线趋势得分降至 ${trendScore}/3，中短期支撑全线失守。`,
        `【第二步 · 顺势空头配仓】波动率 ${vol12}%（${volPct}% 分位），模型执行 ${sizeLabel} 空头配置，严禁以“跌幅已大”为由左侧接刀。`,
        `【第三步 · 空头回补止损线】空头防守线紧扣 4 周均线 ${fmtPrice(ma4, digits)} 与 13 周均线 ${fmtPrice(ma13, digits)}；未重新站回均线上方前维持看空。`
      ];
      tip = '💡 交易台弹幕：当价格击穿关键通道下沿时，CTA 不仅会把残余多单全砍光，还会反手开出新空单——这就是为什么破位初期往往伴随瀑布式加速。';
      nemesis = {
        name: '宿敌拆台 · Ole Hansen 洗盘底 / 实体套保回补流',
        matchup: '属性克制：大宗商品跌穿通道低点且 COT 接近 0% 分位时，往往是最后一跌的空头陷阱',
        stance: '“大跌了十周才来追空？看看 COT 净多是不是已经洗到地板了！”',
        points: [
          `此时 CFTC 基金净多已降至 ${a.pct}% 分位（14周 RSI=${a.rsi14}）。若商业矿商已大幅回补空头停止套保，实体买盘随时会托底反杀。`,
          '在大宗商品市场，追杀 12 周新低是 CTA 最经典的“卖在地板、被空头回补逼爆”亏钱来源。'
        ]
      };
    } else if (trendScore === -3) {
      regimeId = 'cta_trend_short';
      regimeLabel = '空头排列压制';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `三周期均线全面空头压制（-3/3）：右侧严禁抄底，顺势偏空`;
      steps = [
        `【第一步 · 空头趋势确认】现价 ${fmtPrice(a.p, digits)} 被 4W（${fmtPrice(ma4, digits)}）、13W（${fmtPrice(ma13, digits)}）、26W（${fmtPrice(ma26, digits)}）层层压制，近 13 周动量 ${a.dp13}%。`,
        `【第二步 · 仓位与波动率】当前年化波动率 ${vol12}%（${volPct}% 分位），模型按 ${sizeLabel} 持有空头敞口。`,
        `【第三步 · 右侧翻多条件】只有周线放量收复 4W 均线 ${fmtPrice(ma4, digits)} 才启动空头减仓；收复 13W 均线 ${fmtPrice(ma13, digits)} 前拒绝任何抄底诱惑。`
      ];
      tip = '💡 交易台弹幕：趋势交易员的第一戒律——“不要在下跌的电梯里徒手抓钢丝”。就算电梯最终会停在一楼，你也等它停稳开门（站上短期均线）再进去。';
      nemesis = {
        name: '宿敌拆台 · 左侧赔率 / 空头回补突袭流',
        matchup: '属性克制：三线全空且分位极低时，任何一点宏观利好都会引发猛烈的轧空反弹',
        stance: '“等重新站上 13 周均线，底部最肥的 10% 反弹早就被别人吃完了！”',
        points: [
          `当前 COT 净多分位仅 ${a.pct}%，如果价格本周已出现止跌收阳但你仍机械持空，极易被短线空头回补脉冲打穿止损。`,
          '在黄金等有央行长期买盘托底的品种上，纯趋势做空的胜率远低于趋势做多。'
        ]
      };
    } else {
      regimeId = 'cta_whipsaw_chop';
      regimeLabel = '均线分歧震荡';
      bias = 'neutral';
      verdictTone = 'neutral';
      verdict = `多空均线信号打架（得分 ${trendScore > 0 ? '+' : ''}${trendScore}/3）：降低仓位，等待突破裁决`;
      steps = [
        `【第一步 · 识别震荡磨损区】现价 ${fmtPrice(a.p, digits)} 夹在 4W（${fmtPrice(ma4, digits)}）、13W（${fmtPrice(ma13, digits)}）与 26W（${fmtPrice(ma26, digits)}）之间，短中长趋势方向不一致。`,
        `【第二步 · 主动缩减敞口】信号相互抵消，模型将净敞口降至轻仓观望（波动率 ${vol12}%），避免在箱体里反复左右挨巴掌（Whipsaw）。`,
        `【第三步 · 盯紧上下突破边界】上方点火位看前 12 周高点 ${fmtPrice(hi12, digits)}，下方破位线看前 12 周低点 ${fmtPrice(lo12, digits)}。`
      ];
      tip = '💡 交易台弹幕：真正成熟的趋势交易员知道自己 70% 的亏损都出在均线缠绕的垃圾时间——当短线和中线信号互搏时，砍半仓位就是赚钱。';
      nemesis = {
        name: '宿敌拆台 · 区间波段 / 筹码结构流',
        matchup: '属性克制：趋势派最怕的震荡期，恰恰是高抛低吸波段交易员的提款机',
        stance: '“均线纠缠正是蓄力变盘前夜，光等突破就错过了看筹码提前布局的窗口！”',
        points: [
          `虽然均线纠缠，但此时 COT 净多在 ${a.pct}% 分位、RSI 为 ${a.rsi14}，结合商业对手盘动向往往能提前判断蓄力方向。`,
          '等突破 12 周高低点再追，止损距离会比在均线收敛处入场宽得多。'
        ]
      };
    }

    const oleExpectedDirection = bias === 'bullish' ? 'up' : (bias === 'bearish' ? 'down' : 'chop');
    const options = buildStandardOptions(thr, {
      up: `右侧多头占优或突破上沿（>${fmtPrice(ma4, digits)}），未来 4 周走出 ≥ +${thr}% 趋势上涨。`,
      down: `空头均线压制或破位引发机械抛售，未来 4 周走出 ≤ -${thr}% 下跌波段。`,
      chop: `均线纠缠拉锯或高波降杠杆，未来 4 周在 ±${thr}% 区间内宽幅震荡。`
    });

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
    const minAnchor = 26;
    const maxAnchor = series.length - 7;
    if (maxAnchor <= minAnchor) return [];
    const candidates = [];
    let lastPickedIdx = -99;

    for (let i = minAnchor; i <= maxAnchor; i++) {
      const diag = this.diagnose(series, i, assetMeta);
      if (diag.regimeId === 'cta_whipsaw_chop') continue;
      const r = series[i];
      const post4 = series[i + 4];
      const fwd4Pct = Number((((post4.p - r.p) / r.p) * 100).toFixed(2));
      const thr = diag.moveThresholdPct;
      const actualDir = fwd4Pct >= thr ? 'up' : (fwd4Pct <= -thr ? 'down' : 'chop');
      const oleHit = diag.oleExpectedDirection === actualDir;

      let weight = 1;
      if (diag.regimeId === 'cta_breakout_long' || diag.regimeId === 'cta_breakdown_short') weight += 3;
      if (diag.regimeId === 'cta_vol_deleveraging') weight += 2;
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

module.exports = ctaTrend;
