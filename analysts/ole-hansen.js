/**
 * 大神插件 #1：Ole Hansen（Saxo Bank 大宗商品策略主管）
 * 核心方法论：CFTC Disaggregated COT 筹码结构 × 多空拆解 × 总持仓 OI × 商业/掉期对手盘
 *
 * 严格约束：diagnose(series, anchorIdx, assetMeta) 绝对禁止读取 series[anchorIdx + 1 ..]
 * 以杜绝任何形式的前瞻偏差（Look-ahead Bias）。
 */

function fmtNum(n, sign = false) {
  if (n === null || n === undefined || Number.isNaN(n)) return '0';
  const s = Math.abs(Math.round(n)).toLocaleString('en-US');
  if (n > 0) return sign ? `+${s}` : s;
  if (n < 0) return `-${s}`;
  return '0';
}

function fmtPrice(p, digits) {
  return `$${Number(p).toFixed(digits)}`;
}

function getMoveThreshold(assetId) {
  // 黄金/铜 4 周趋势阈值 ±3.0%，高波动白银/原油 ±4.0%
  return (assetId === 'silver' || assetId === 'crude') ? 4.0 : 3.0;
}

const oleHansen = {
  id: 'ole-hansen',
  name: 'Ole Hansen',
  title: 'Saxo Bank 大宗商品策略主管',
  styleTag: '商品筹码流 · CFTC COT',
  status: 'active',
  supportedAssets: ['gold', 'copper', 'silver', 'crude'],
  methodology: {
    summary: '将 Managed Money（CTA / 对冲基金）持仓视作市场情绪温度计与脆弱度雷达，通过拆分总多/总空、总持仓 OI 与对手盘套保动向，分辨“健康趋势”“空壳拥挤顶部”与“强平洗盘黄金坑”。',
    coreSteps: [
      '先看 Managed Money 净头寸 52 周分位，定位当前是否处于极端拥挤或极端洗盘区',
      '立刻拆分净头寸变化：分辨新增多头进攻（Fresh Longs）、空头回补（Short Covering）、多头平仓（Long Liquidation）还是新增空头砸盘',
      '叠加总持仓 OI 扩张/去杠杆，并扫描 Producer 矿商/炼厂套保与 Swap Dealer 投行暗池对冲方向'
    ],
    strengths: [
      '极擅长提前识别高杠杆拥挤后的不对称脆弱度（Accident Waiting to Happen）',
      '能清晰区分跨资产 Margin Call 强平洗盘与基本面趋势转熊'
    ],
    blindSpots: [
      'CFTC 只覆盖美国交易所衍生品，看不见伦敦 LBMA 现货、央行主权暗池购金或亚洲盘面边际定价权转移',
      '政策/地缘突变（关税、OPEC+ 突袭）可以在高分位下继续逼空，而强美元压制也能把低分位按在地板数月'
    ]
  },

  diagnose(series, anchorIdx, assetMeta) {
    // 严格切片：只使用 0..anchorIdx
    const a = series[anchorIdx];
    const prev = anchorIdx > 0 ? series[anchorIdx - 1] : a;
    const w4 = series[Math.max(0, anchorIdx - 4)];
    const w8 = series[Math.max(0, anchorIdx - 8)];
    const digits = assetMeta.digits ?? 2;
    const thr = getMoveThreshold(assetMeta.id);

    const oiChgPct = prev.oi > 0 ? ((a.doi / prev.oi) * 100) : 0;
    const mlToPeak = a.maxMl16 > 0 ? (a.ml / a.maxMl16) : 1;
    const mnDrawdown = a.maxMn16 > 0 ? ((a.mn - a.maxMn16) / a.maxMn16) * 100 : 0;
    const pmShift8 = a.pm - w8.pm;
    const swShift4 = a.sw - w4.sw;
    const isGoldOrSilver = assetMeta.id === 'gold' || assetMeta.id === 'silver';
    const isCopper = assetMeta.id === 'copper';

    // 计算 4 周新增多/空累计
    let sumDml4 = 0, sumDms4 = 0, sumDoi4 = 0;
    for (let k = Math.max(1, anchorIdx - 3); k <= anchorIdx; k++) {
      sumDml4 += series[k].dml;
      sumDms4 += series[k].dms;
      sumDoi4 += series[k].doi;
    }

    // ---- 7 种微观结构分型识别 ----
    let regimeId = 'balanced_regime';
    let regimeLabel = '筹码中性过渡';
    let bias = 'neutral'; // 'bullish' | 'bearish' | 'neutral'
    let verdictTone = 'neutral'; // 'warn' | 'bull' | 'bear' | 'neutral'
    let verdict = '';
    let steps = [];
    let tip = '';
    let nemesis = null;

    const isHollowTop =
      a.pct >= 84 && (
        (prev.dml < 0 && prev.dms < 0 && prev.dmn > 0) ||
        (a.dml < 0 && a.dms < 0) ||
        (mlToPeak < 0.88) ||
        (a.dp > 0.5 && a.dmn <= 0) ||
        (a.doi < 0 && a.dp > 0)
      );

    const isMarginCallWashout =
      a.dp <= -2.2 &&
      oiChgPct <= -3.2 &&
      a.dml < 0 &&
      a.dms <= 0 &&
      a.pct <= 38;

    const isLateShortTrap =
      a.pct <= 18 &&
      a.dp >= 0.4 &&
      a.dms > 0 &&
      a.dmn < 0;

    const isSpecWashout =
      a.pct <= 15 || (mnDrawdown <= -55 && a.pct <= 25);

    const isMomentumBreakout =
      a.pct >= 80 &&
      a.dml > 0 &&
      a.doi > 0 &&
      a.dp > 0;

    const isFreshBear =
      a.dp <= -1.6 &&
      a.dml < 0 &&
      a.dms > 0 &&
      a.pct > 16 &&
      a.pct < 82;

    const isShortCoverRally =
      a.dp >= 1.5 &&
      a.dmn > 0 &&
      a.dms < 0 &&
      Math.abs(a.dms) > Math.max(0, a.dml);

    if (isHollowTop) {
      regimeId = 'hollow_crowded_top';
      regimeLabel = '空壳拥挤顶部';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = '极高脆弱度预警：典型的 “Accident Waiting to Happen”';
      steps = [
        `【第一步 · 拆净多水分】基金净多头达 ${fmtNum(a.mn)} 手（52 周 ${a.pct}% 极高分位），但总多头仅 ${fmtNum(a.ml)} 手（占近 16 周峰值 ${(mlToPeak * 100).toFixed(0)}%）。当周多头变动 ${fmtNum(a.dml, true)}、空头变动 ${fmtNum(a.dms, true)}，净多高悬却缺乏强势新多头推升。`,
        `【第二步 · 查盘面动能与 OI】锚点价 ${fmtPrice(a.p, digits)}（本周 ${a.dp >= 0 ? '+' : ''}${a.dp}%，近 4 周 ${a.dp4 >= 0 ? '+' : ''}${a.dp4}%），但总持仓 OI 本周 ${fmtNum(a.doi, true)}（上周 ${fmtNum(prev.doi, true)}），边际追多燃料已在衰减。`,
        `【第三步 · 看对手盘定力】商业盘 Producer 净空头维持 ${fmtNum(a.pm)} 手（近 8 周变动 ${fmtNum(pmShift8, true)}），实体乐于在高位逢高套保；当前总空头仅 ${fmtNum(a.ms)} 手，空头燃料偏薄，一旦触发技术破位极易引发多头踩踏。`
      ];
      tip = '💡 机制弹幕：COT 无法预知黑天鹅导火索哪天引爆，但“高分位 + 总多头缩水/滞涨”提前亮起了红灯——船上满载高杠杆多头且没有空头可逼，一根针就能扎出踩踏。';
      nemesis = {
        name: isCopper ? '宿敌拆台 · 关税 / 跨市实物套利流' : (isGoldOrSilver ? '宿敌拆台 · 央行主权买盘 / 伦敦暗池流' : '宿敌拆台 · 地缘供给冲击 / 现货紧缺流'),
        matchup: '属性克制：场外现货与政策溢价常在短线碾压纯期货拥挤警报',
        stance: '“高分位不等于立刻见顶——如果边际买盘在场外，左侧做空极易被轧穿！”',
        points: [
          `CFTC 报告只统计美国期货交易所筹码，抓不住${assetMeta.structuralAnchor}在现货与 OTC 市场的实时紧缺度。`,
          `历史上高分位并非总是一触即溃：只要宏观催化剂或跨市溢价还在，拥挤头寸可以在 90%+ 分位继续悬空甚至逼出最后一段疯狂拉升。`
        ]
      };
    } else if (isMarginCallWashout) {
      regimeId = 'margin_call_washout';
      regimeLabel = '强平洗盘黄金坑';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = '跨资产 “Margin Call Washout”：去杠杆强平，而非趋势转熊';
      steps = [
        `【第一步 · 辨别暴跌本质】锚点周价格急杀 ${a.dp}% 至 ${fmtPrice(a.p, digits)}，Managed Money 多头狂砍 ${fmtNum(a.dml, true)} 手；但最关键的是空头不仅没趁机加仓砸盘，反而同步大减 ${fmtNum(a.dms, true)} 手！`,
        `【第二步 · 读懂 OI 骤降】全市场总持仓 OI 一周蒸发 ${fmtNum(a.doi, true)} 手（${oiChgPct.toFixed(1)}%），多空双双被迫离场——这是典型的波动率飙升或跨资产补保证金式去杠杆，不是基本面翻空。`,
        `【第三步 · 评估赔率重置】净多头已快速出清至 ${fmtNum(a.mn)} 手（52 周 ${a.pct}% 低位），弱手筹码被一把洗净；商业盘 Producer 净空回补 ${fmtNum(a.dpm, true)} 手，一旦恐慌平息，轻盘面极易暴力反抽。`
      ];
      tip = '💡 机制弹幕：记住 Ole Hansen 分辨暴跌的黄金口诀——“多头砍仓 + 空头猛增”是真转熊；“多头砍仓 + 空头一起跑路 + OI 骤降”则是纯粹强平洗盘，常常砸出高赔率黄金坑。';
      nemesis = {
        name: '宿敌拆台 · 跨资产通缩 / 现金为王流',
        matchup: '属性克制：系统性流动性抽水期，商品避险属性会阶段性失效',
        stance: '“全市场都在卖流动资产补保证金，现在伸手接飞刀太早了！”',
        points: [
          '当股票、债市、商品同步触发 VaR 强制降杠杆，市场会无差别抛售高流动性品种换美元现金，洗盘可能持续不止一周。',
          '即便杠杆清干净，如果期货基金元气大伤不敢立刻加回多头，单靠场内资金很难瞬间 V 型反转。'
        ]
      };
    } else if (isLateShortTrap) {
      regimeId = 'late_short_trap';
      regimeLabel = '滞后追空陷阱';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = '洗盘地板区出现滞后追空：空头开始变得“拥挤而脆弱”';
      steps = [
        `【第一步 · 确认筹码地板】基金净多头已降至 ${fmtNum(a.mn)} 手（52 周 ${a.pct}% 极低分位，较 16 周峰值回撤 ${mnDrawdown.toFixed(1)}%），总持仓 OI 压至 ${fmtNum(a.oi)} 手，前期追高杠杆大幅出清。`,
        `【第二步 · 盯反常逆势加空】锚点周价格明明已经止跌反弹 +${a.dp}% 至 ${fmtPrice(a.p, digits)}，基金却还在逆势减多（${fmtNum(a.dml, true)}）并猛加空头（${fmtNum(a.dms, true)} 手，总空头升至 ${fmtNum(a.ms)} 手）——典型的滞后型 CTA 追空行为。`,
        `【第三步 · 对照商业盘与 Swap】矿商/商业盘净仓 ${fmtNum(a.pm)} 手（近 8 周大幅回补 ${fmtNum(pmShift8, true)} 手），实体已拒绝在低位继续逢低套保；一旦价格站稳关键位，这批新进空头将沦为轧空燃料。`
      ];
      tip = '💡 机制弹幕：当净多已经趴在 52 周地板、价格开始企稳反弹，而趋势基金反而还在惯性加空时，向下空间往往已经被榨干，空头回补的不对称赔率正在快速放大。';
      nemesis = {
        name: '宿敌拆台 · 强美元 & 实际利率宏观压制流',
        matchup: '属性克制：专克“分位见底 = 立刻反转”教条，紧盯美元与利率周期',
        stance: '“筹码轻只代表‘跌得慢’，不代表宏观资金愿意马上买回来！”',
        points: [
          `切到「多空拆解」细看存量厚度：总多头仍有 ${fmtNum(a.ml)} 手留在车上，如果美元走强或美债实际利率维持高位，这批存量多头仍有继续被动止损的外溢风险。`,
          '历史上大宗商品完全可以把净多头按在 0%–10% 地板上摩擦一两个月，价格阴跌 10% 以上——左侧接盘必须留足时间与仓位缓冲。'
        ]
      };
    } else if (isSpecWashout) {
      regimeId = 'spec_washout_base';
      regimeLabel = '深度投机洗盘';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = '深度 “Spec Washout”：杠杆泡沫已清，进入高赔率观察带';
      steps = [
        `【第一步 · 量化清洗深度】基金净多头已降至 ${fmtNum(a.mn)} 手（52 周 ${a.pct}% 分位，较 16 周峰值大幅缩水 ${mnDrawdown.toFixed(1)}%），过去 4 周累计多头减仓 ${fmtNum(sumDml4, true)} 手，拥挤风险已基本解除。`,
        `【第二步 · 查空头与总盘压力】本周总空头 ${fmtNum(a.ms)} 手（周变动 ${fmtNum(a.dms, true)}），总持仓 OI 为 ${fmtNum(a.oi)} 手（本周 ${fmtNum(a.doi, true)}）；盘面已从“拥挤做多”切换为“防守偏空”。`,
        `【第三步 · 看实体与暗池承接】商业盘 Producer 净仓 ${fmtNum(a.pm)} 手（近 8 周变动 ${fmtNum(pmShift8, true)}），Swap Dealer 净仓 ${fmtNum(a.sw)} 手（近 4 周 ${fmtNum(swShift4, true)}）——一旦价格止跌触发空头回补，上行弹性远大于下行。`
      ];
      tip = '💡 机制弹幕：Ole Hansen 常把深度投机洗盘称作“健康的清理事件”——只要底层结构性逻辑（${assetMeta.structuralAnchor}）没崩，洗掉杠杆弱手恰恰为下一轮上涨腾出了筹码空间。'.replace('${assetMeta.structuralAnchor}', assetMeta.structuralAnchor);
      nemesis = {
        name: '宿敌拆台 · 强美元 & 宏观周期下行流',
        matchup: '属性克制：宏观需求转弱或流动性收紧时，低分位会“低上加低”',
        stance: '“别把‘洗完盘’直接当成‘立刻涨’——没有宏观催化剂，低位可以磨死左侧多头！”',
        points: [
          `锚点近 4 周价格下跌 ${a.dp4}%，如果全球制造业周期或利率预期尚未拐头，CTA 趋势模型仍处在空头/观望状态，短期缺乏增量买盘。`,
          '用 COT 抄底最常见的翻车方式，就是在分位刚跌到 10% 时满仓进场，结果扛不住最后一段恐慌性二次下杀。'
        ]
      };
    } else if (isMomentumBreakout) {
      regimeId = 'momentum_breakout';
      regimeLabel = '放量主升突破';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = '放量真多头突破：分位虽高，但增量资金结构依然健康';
      steps = [
        `【第一步 · 拒绝机械看空高分位】净多头虽升至 ${fmtNum(a.mn)} 手（52 周 ${a.pct}% 高分位），但拆开看并非空壳：本周新增多头 Fresh Longs 达 ${fmtNum(a.dml, true)} 手（近 4 周累计 ${fmtNum(sumDml4, true)} 手），是真金白银主动进攻。`,
        `【第二步 · 印证总盘子 OI 扩张】锚点价放量上涨 +${a.dp}% 至 ${fmtPrice(a.p, digits)}，同时总持仓 OI 强劲扩张 ${fmtNum(a.doi, true)} 手（近 4 周 ${fmtNum(sumDoi4, true)} 手），说明新资金正持续涌入而非存量互砍。`,
        `【第三步 · 跟踪对手盘对冲压力】商业盘净仓 ${fmtNum(a.pm)} 手、Swap 净仓 ${fmtNum(a.sw)} 手（近 4 周 ${fmtNum(swShift4, true)}）。结构仍偏多，但高分位意味着短线波动率放大，宜顺势持有而非加满杠杆追高。`
      ];
      tip = '💡 机制弹幕：千万别死背“COT 到 90% 分位 = 闭眼做空”！在真突破初期，“Fresh Longs 狂冲 + OI 同步暴增”是趋势加速特征，盲目左侧摸顶会被动量碾碎。';
      nemesis = {
        name: '宿敌拆台 · 逆向拥挤警报 / 均值回归流',
        matchup: '属性克制：趋势末端一旦动量熄火，高杠杆多头回撤速度远超想象',
        stance: '“所有人都在车上了，接下来谁来接最后一棒？”',
        points: [
          `基金净多已处 ${a.pct}% 极高区间，而空头仅剩 ${fmtNum(a.ms)} 手，这意味着盘面高度依赖增量宏观叙事续命。`,
          '只要美元突然反弹或核心数据不及预期导致跌破短期均线，高分位上的顺势 CTA 会集体反手砍仓，把“放量突破”瞬间变成“假突破陷阱”。'
        ]
      };
    } else if (isFreshBear) {
      regimeId = 'fresh_bear_breakdown';
      regimeLabel = '空头主动进攻';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = '真转空信号：多头止损 + 新增空头主动发力，切忌盲目接刀';
      steps = [
        `【第一步 · 确认空头不是被动看戏】价格单周下挫 ${a.dp}% 至 ${fmtPrice(a.p, digits)}，拆解内部持仓：基金不仅砍掉 ${fmtNum(a.dml, true)} 手多头，还同步主动新开 ${fmtNum(a.dms, true)} 手空头，形成双边抛压。`,
        `【第二步 · 筹码尚未洗净】净多头仍停留在 ${fmtNum(a.mn)} 手（52 周 ${a.pct}% 中位区），远未到极限洗盘地板，意味着车上还有大量犹豫多头可能在继续下跌时被动止损。`,
        `【第三步 · 观察 OI 与对手盘】本周总持仓 OI 变动 ${fmtNum(a.doi, true)} 手，商业盘 Producer 净仓 ${fmtNum(a.pm)} 手。在新增空头动能耗尽、或分位跌入 15% 以下之前，右侧防守优先于左侧抄底。`
      ];
      tip = '💡 机制弹幕：Ole Hansen 判断回调会不会演变成趋势下跌，最盯的就是有没有“Fresh Shorting（新增空头）”——空头敢主动开仓，说明基金对宏观逆风的定力很强。';
      nemesis = {
        name: '宿敌拆台 · 实物成本支撑 / 供给刚性流',
        matchup: '属性克制：大宗商品有刚性生产成本与库存底线，跌过头会触发实体抢货',
        stance: '“期货基金在追着情绪做空，但实体矿商和现货买家不会配合到底！”',
        points: [
          `一旦期货价格砸穿实体边际成本或触发下游补库，矿商套保意愿会迅速消失（Producer 净空收缩），形成坚硬的现货买盘托底。`,
          '如果后续突发供给端干扰或宏观数据反转，中位区猛加的空头很容易被迫迅速平仓。'
        ]
      };
    } else if (isShortCoverRally) {
      regimeId = 'short_covering_rally';
      regimeLabel = '空头回补脉冲';
      bias = 'neutral';
      verdictTone = 'neutral';
      verdict = '空头回补驱动的脉冲反弹：爆发力强，但尚缺新多头接力';
      steps = [
        `【第一步 · 拆开反弹成色】锚点周价格拉升 +${a.dp}% 至 ${fmtPrice(a.p, digits)}，净多增加 ${fmtNum(a.dmn, true)} 手；但拆解后发现，主要是空头止损平仓（${fmtNum(a.dms, true)} 手）贡献了主要买盘，新增多头仅 ${fmtNum(a.dml, true)} 手。`,
        `【第二步 · 查杠杆扩张】总持仓 OI 变动 ${fmtNum(a.doi, true)} 手，净多处于 52 周 ${a.pct}% 分位。没有新多头持续接力的纯回补行情，往往来得猛、去得快。`,
        `【第三步 · 看下一步确认点】接下来 1–2 周最需要观察 Fresh Longs 能否接棒放大；若空头平完后新多不进场，价格极易回到宽幅震荡或重新回落。`
      ];
      tip = '💡 机制弹幕：同样是“价格大涨 + 净多增加”，空头回补（Short Covering）像打肾上腺素，能迅速点燃短线行情，但能否走成大波段，必须看 Fresh Longs 后续能不能跟上。';
      nemesis = {
        name: '宿敌拆台 · 趋势反转右侧确认流',
        matchup: '属性克制：大底部反转的最初 1–2 周几乎总是先由空头回补点燃',
        stance: '“几乎所有大趋势启动的第一步都是空头认输，别太早嫌弃回补买盘！”',
        points: [
          '当空头被迫平仓把价格推过 20 日/50 日均线后，原本观望的量化 CTA 模型才会触发右侧买点，下一周的 COT 才会陆续出现 Fresh Longs。',
          '过度苛求“第一周就看到新多头大增”，往往会让你错过反转初期赔率最好的一段。'
        ]
      };
    } else {
      regimeId = 'balanced_regime';
      regimeLabel = '筹码中性拉锯';
      bias = 'neutral';
      verdictTone = 'neutral';
      verdict = '筹码处于中性带：COT 无极端赔率信号，主导权交还宏观与技术面';
      steps = [
        `【第一步 · 定位中性水位】基金净多头 ${fmtNum(a.mn)} 手，位于 52 周 ${a.pct}% 分位，既没有拥挤踩踏的极端脆弱度，也未进入深度洗盘的错杀地板区。`,
        `【第二步 · 扫描边际流向】本周价格 ${a.dp >= 0 ? '+' : ''}${a.dp}%（${fmtPrice(a.p, digits)}），多头变动 ${fmtNum(a.dml, true)}、空头变动 ${fmtNum(a.dms, true)}，总持仓 OI 变动 ${fmtNum(a.doi, true)}，多空博弈相对均衡。`,
        `【第三步 · 严守工具边界】商业盘净仓 ${fmtNum(a.pm)} 手、Swap 净仓 ${fmtNum(a.sw)} 手。Ole Hansen 强调 COT 并非每周都有交易信号——中性期硬用筹码做方向判断，纯属过度交易。`
      ];
      tip = '💡 机制弹幕：成熟投研框架最重要的能力之一，就是坦诚说出“此刻我的传感器没有极端读数”——中性分位里，方向由美元、实际利率与实物供需主导，而非持仓结构。';
      nemesis = {
        name: '宿敌拆台 · 宏观事件 / 技术破位触发流',
        matchup: '属性克制：中性筹码意味着正反两面都有充足加仓空间，破位后会快速单边',
        stance: '“恰恰因为现在仓位不拥挤，一旦宏观消息引爆方向，资金有的是弹药顺势推一波！”',
        points: [
          '极端分位里市场像拉满的弓，容易反杀；而中性分位里基金弹药充足，一旦宏观数据或央行表态打破平衡，第一波顺势推动往往走得极其流畅。',
          '此时更应切换到宏观管道或价格结构视角，盯紧下一根放量突破的方向。'
        ]
      };
    }

    // 构造 3 个客观可裁决的盲盒下注选项（严格对应未来 4 周涨跌幅：>= +thr / <= -thr / 区间震荡）
    const options = [
      {
        id: 'up',
        direction: 'up',
        tag: `剧本 A · 向上拉升（4周 ≥ +${thr}%）`,
        summary: isMarginCallWashout || isSpecWashout || isLateShortTrap
          ? '弱手洗净或空头追空入瓮，未来 4 周向上修复/轧空走强。'
          : (isMomentumBreakout ? '增量资金与现货/宏观共振，无视高分位继续主升突破。' : '买盘接力或场外暗池承接占优，未来 4 周突破上行。')
      },
      {
        id: 'down',
        direction: 'down',
        tag: `剧本 B · 下杀回调（4周 ≤ -${thr}%）`,
        summary: isHollowTop || isMomentumBreakout
          ? '高杠杆筹码过于拥挤或动能枯竭，未来 4 周触发多头平仓踩踏。'
          : (isFreshBear ? '新增空头掌握主导权，多头尚未出清，继续惯性下挫。' : '宏观逆风压制，低分位或中性位下继续破位走低。')
      },
      {
        id: 'chop',
        direction: 'chop',
        tag: `剧本 C · 震荡消化（4周 ±${thr}% 内）`,
        summary: '多空力量阶段性拉锯，未来 4 周以宽幅换手、横盘磨底或消化筹码为主，未走出大单边。'
      }
    ];

    // Ole 的预期方向映射，用于战绩客观结算
    const oleExpectedDirection = bias === 'bullish' ? 'up' : (bias === 'bearish' ? 'down' : 'chop');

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

  /**
   * 扫描 5 年真实序列中的所有高戏份经典复盘节点（用于历史盲盒抽题 & 时间轴星标跳转）
   */
  scanInterestingMoments(series, assetMeta) {
    const minAnchor = 17;
    const maxAnchor = series.length - 7; // 至少留 6 周后置用于开奖
    if (maxAnchor <= minAnchor) return [];

    const candidates = [];
    let lastPickedIdx = -99;

    for (let i = minAnchor; i <= maxAnchor; i++) {
      const diag = this.diagnose(series, i, assetMeta);
      if (diag.regimeId === 'balanced_regime') continue;
      // 计算客观重要性评分（高戏份 = 极端分位 + 显著多空/OI异动）
      const r = series[i];
      const post4 = series[i + 4];
      const fwd4Pct = Number((((post4.p - r.p) / r.p) * 100).toFixed(2));
      const thr = diag.moveThresholdPct;
      const actualDir = fwd4Pct >= thr ? 'up' : (fwd4Pct <= -thr ? 'down' : 'chop');
      const oleHit = diag.oleExpectedDirection === actualDir;

      let weight = 1;
      if (diag.regimeId === 'hollow_crowded_top' || diag.regimeId === 'margin_call_washout') weight += 3;
      if (diag.regimeId === 'late_short_trap' || diag.regimeId === 'momentum_breakout') weight += 2;
      if (Math.abs(fwd4Pct) >= thr * 2) weight += 2;
      if (r.pct >= 95 || r.pct <= 5) weight += 1;

      // 去重聚类：4 周内只留最具代表性的 1 个点
      if (i - lastPickedIdx < 4) {
        const prevCand = candidates[candidates.length - 1];
        if (weight > prevCand.weight) {
          candidates[candidates.length - 1] = {
            assetId: assetMeta.id,
            assetName: assetMeta.name,
            anchorIdx: i,
            date: r.d,
            price: r.p,
            pct: r.pct,
            regimeId: diag.regimeId,
            regimeLabel: diag.regimeLabel,
            oleExpectedDirection: diag.oleExpectedDirection,
            actualDir,
            oleHit,
            fwd4Pct,
            weight
          };
          lastPickedIdx = i;
        }
        continue;
      }

      candidates.push({
        assetId: assetMeta.id,
        assetName: assetMeta.name,
        anchorIdx: i,
        date: r.d,
        price: r.p,
        pct: r.pct,
        regimeId: diag.regimeId,
        regimeLabel: diag.regimeLabel,
        oleExpectedDirection: diag.oleExpectedDirection,
        actualDir,
        oleHit,
        fwd4Pct,
        weight
      });
      lastPickedIdx = i;
    }
    return candidates;
  }
};

module.exports = oleHansen;
