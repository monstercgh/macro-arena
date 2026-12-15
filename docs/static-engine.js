/**
 * Macro Arena · 浏览器纯静态引擎（由 scripts/build-static.js 自动生成，请勿手动修改）
 * 内置五维宏观交易员插件 + 圆桌会诊 + 5年无前瞻审计 + MAE/MFE 路径体检 + localStorage 战绩本
 */
(function (globalScope) {
  'use strict';

  const __modules = {};
  function __define(id, fn) {
    const mod = { exports: {} };
    fn(mod, mod.exports, function (reqId) {
      const norm = String(reqId).replace(/^\.\//, '').replace(/\.js$/, '');
      if (!__modules[norm]) throw new Error('Static bundle module not found: ' + reqId);
      return __modules[norm];
    });
    __modules[id] = mod.exports;
  }

  __define("ole-hansen", function (module, exports, require) {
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

  });

  __define("joseph-wang", function (module, exports, require) {
/**
 * 实战交易员/央行交易台专家插件 #5：Joseph Wang（The Fed Guy）
 * 背景：前纽约联储公开市场交易台（SOMA）资深交易员，《Central Banking 101》作者，MacroVoices 常驻货币管道专家
 * 流派：美联储 H.4.1 资产负债表管道（WALCL / TGA / ON RRP / 银行准备金）× SOFR-IORB 融资压力 × 10Y TIPS 真实利率
 *
 * 严格约束：只读取 series[0..anchorIdx]（FRED 数据已严格按 <= 周二对齐），零前瞻偏差。
 */

function fmtSigned(n, unit = '') {
  if (n === null || n === undefined || Number.isNaN(n)) return '0' + unit;
  const r = Math.round(n);
  return `${r >= 0 ? '+' : ''}${r}${unit}`;
}

function getMoveThreshold(assetId) {
  return (assetId === 'silver' || assetId === 'crude') ? 4.0 : 3.0;
}

const josephWang = {
  id: 'joseph-wang',
  name: 'Joseph Wang (Fed Plumbing)',
  title: '前纽约联储 SOMA 交易台 · 货币市场管道与真实利率流',
  styleTag: '货币管道 · H.4.1 / TIPS / SOFR',
  status: 'active',
  supportedAssets: ['gold', 'copper', 'silver', 'crude'],
  methodology: {
    summary: '不听联储官员嘴上的前瞻指引，直接拆解每周四美联储 H.4.1 资产负债表会计恒等式（WALCL = 银行准备金 + 财政部 TGA + 隔夜逆回购 ON RRP + 现金），叠加 SOFR-IORB 回购市场压力温度计与 10Y TIPS 真实利率，追踪美元基础流动性水龙头的真实松紧。',
    coreSteps: [
      '审计联储负债端三大水池：看 QT/扩表与财政部 TGA 发债抽水，究竟是由 ON RRP 蓄水池吸收（无害），还是直接扣减商业银行准备金（危险）',
      '紧盯 SOFR − IORB 利差（bps）：一旦隔夜回购融资利率击穿准备金利率，说明一级交易商资产负债表拥挤或准备金逼近充裕临界线',
      '核对 10Y TIPS 真实利率（DFII10）与盈亏平衡通胀预期，判断无息硬资产（尤以黄金/白银）估值分母是在解放还是遭压杀'
    ],
    strengths: [
      '直接看穿“联储嘴上喊紧缩 QT，但 ON RRP 泄洪或 BTFP 扩表让净流动性实际在放水”的叙事骗局',
      '精准定位跨资产流动性危机前夜的回购管道摩擦与真实利率分母剧变，补齐慢变量宏观水龙头视角'
    ],
    blindSpots: [
      '货币管道属于中慢变量（4–13 周传导），对单一商品的短期库存挤仓、关税突袭或 CTA 单周踩踏并不敏感',
      '当回购压力触发联储突然介入救市（如 2023.3 SVB 扩表 / 叫停 QT）时，管道信号会在极短时间内从极度利空翻转为史诗级利多'
    ]
  },

  diagnose(series, anchorIdx, assetMeta) {
    const a = series[anchorIdx];
    const pl = a.plumbing || {
      walclT: 7.0, netLiqT: 6.0, netLiqB: 6000, reservesT: 3.2, reservesB: 3200,
      tgaB: 500, rrpB: 100, real10y: 1.8, sofr: 4.5, iorb: 4.5,
      sofrIorbBps: 0, sofrPeak4wBps: 0,
      netLiq4wB: 0, netLiq13wB: 0, reserves4wB: 0, reserves13wB: 0,
      tga4wB: 0, rrp4wB: 0, real10y4wBps: 0, real10y13wBps: 0, breakeven10y: 2.3
    };
    const thr = getMoveThreshold(assetMeta.id);
    const isPrecious = assetMeta.id === 'gold' || assetMeta.id === 'silver';

    // 货币管道 7 大机制分型判定（按联储 H.4.1 / TIPS / SOFR 自身历史 ~10–15% 尾部严格标定，过滤常规月末微小波动）
    const isRepoStress =
      (pl.sofrIorbBps >= 4 && pl.rrpB < 250) ||
      (pl.sofrPeak4wBps >= 14 && pl.reserves4wB <= -50) ||
      (pl.rrpB < 100 && pl.reserves4wB <= -120 && pl.tga4wB >= 80);

    const isStealthQe =
      pl.netLiq13wB >= 180 && pl.real10y4wBps <= 15;

    const isRealYieldDrop =
      (pl.real10y4wBps <= -20 || pl.real10y13wBps <= -35) && pl.netLiq4wB > -130;

    const isRealYieldSpike =
      pl.real10y4wBps >= 25 || pl.real10y13wBps >= 50;

    const isLiquidityDrain =
      pl.netLiq13wB <= -200 || (pl.netLiq4wB <= -120 && pl.tga4wB >= 90);

    const isRrpBuffer =
      pl.rrpB >= 300 && pl.rrp4wB <= -80 && pl.reserves4wB >= -30;

    let regimeId = 'plumbing_balanced';
    let regimeLabel = '货币管道平稳';
    let bias = 'neutral';
    let verdictTone = 'neutral';
    let verdict = '';
    let steps = [];
    let tip = '';
    let nemesis = null;

    if (isRepoStress) {
      regimeId = 'plumbing_repo_stress';
      regimeLabel = '回购管道摩擦告警';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `货币管道亮黄/红灯：SOFR−IORB 近月尖刺达 ${fmtSigned(pl.sofrPeak4wBps, 'bps')}，RRP 仅剩 $${pl.rrpB}B，准备金面临失血压力`;
      steps = [
        `【第一步 · 回购压力温度计】SOFR 报 ${pl.sofr}% vs IORB ${pl.iorb}%（当前利差 ${fmtSigned(pl.sofrIorbBps, 'bps')}，近 4 周峰值 ${fmtSigned(pl.sofrPeak4wBps, 'bps')}）。回购利率击穿准备金利率，说明一级交易商资产负债表趋紧、资金面不再无痛充裕。`,
        `【第二步 · 审计联储负债三大池】ON RRP 蓄水池仅剩 $${pl.rrpB}B（缓冲垫所剩无几），财政部 TGA 报 $${pl.tgaB}B（4周 ${fmtSigned(pl.tga4wB, 'B')}），导致银行准备金降至 $${pl.reservesT}T（4周 ${fmtSigned(pl.reserves4wB, 'B')}）。`,
        `【第三步 · 真实利率与资产传导】10Y TIPS 真实利率报 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')}）。短期管道摩擦容易引发跨资产去杠杆抛压，但也需时刻防备联储被迫出手扩表/停 QT 引发的剧烈反转。`
      ];
      tip = '💡 Fed Guy 弹幕：Joseph Wang 反复强调——准备金的临界线不是拍脑袋算出来的，而是“市场自己喊疼”喊出来的；SOFR 持续飙破 IORB 就是银行间资金池在喊疼！';
      nemesis = {
        name: '宿敌拆台 · 联储救市反转（Fed Put / 央行避险买盘）流',
        matchup: '属性克制：管道压力一到极致，联储往往立刻放风停 QT 或启用 SRF 流动性工具，黄金反而率先抢跑大涨',
        stance: '“管道越疼，离联储被迫打开水龙头就越近——千万别在救市前夜追空黄金！”',
        points: [
          '回顾 2019 年 9 月回购危机与 2023 年 3 月硅谷银行事件：管道压力见顶的瞬间，往往是美联储紧急扩表、黄金与商品暴力反转的起爆点。',
          `当前 ${assetMeta.shortName} 的 CFTC 筹码处于 ${a.pct}% 分位，若市场已提前定价恐慌，管道告警反而容易沦为滞后指标。`
        ]
      };
    } else if (isStealthQe) {
      regimeId = 'plumbing_stealth_qe';
      regimeLabel = '隐性放水 / 净流动性扩张';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = `基础美元净流动性大幅扩张（13周 ${fmtSigned(pl.netLiq13wB, 'B')}）：无论口头鹰鸽，水龙头实质在放水`;
      steps = [
        `【第一步 · 核对净流动性账本】美联储净流动性（WALCL − TGA − RRP）升至 $${pl.netLiqT}T，近 13 周净释放 ${fmtSigned(pl.netLiq13wB, 'B')}（4周 ${fmtSigned(pl.netLiq4wB, 'B')}），商业银行准备金达 $${pl.reservesT}T（13周 ${fmtSigned(pl.reserves13wB, 'B')}）。`,
        `【第二步 · 拆解放水来源】联储总资产 $${pl.walclT}T，财政部 TGA $${pl.tgaB}B（4周 ${fmtSigned(pl.tga4wB, 'B')}），ON RRP 余额 $${pl.rrpB}B（4周 ${fmtSigned(pl.rrp4wB, 'B')}）——资金正从财政账户或逆回购池子持续回流私营银行体系。`,
        `【第三步 · 真实利率配合度】10Y TIPS 真实利率报 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')}，隐含通胀预期 ${pl.breakeven10y}%），SOFR−IORB 稳定在 ${fmtSigned(pl.sofrIorbBps, 'bps')}——货币底水对大宗商品构成硬顺风。`
      ];
      tip = '💡 Fed Guy 弹幕：别听官员演讲，要看 H.4.1 资产负债表！财政部花掉 TGA 或货币基金把钱从 ON RRP 搬回市场，效果等同于隐性 QE，源源不断给硬资产托底。';
      nemesis = {
        name: '宿敌拆台 · 实体需求衰退 / 筹码超买流',
        matchup: '属性克制：流动性放水先利好金融资产与黄金，但工业品（铜/原油）若遇实体需求塌方或期货过挤仍会大跌',
        stance: '“印钞水龙头开着，不代表仓库爆满的原油或过度拥挤的铜就不会回调！”',
        points: [
          `虽然基础流动性在扩张，但当前 ${assetMeta.shortName} 的 CFTC 净多处于 ${a.pct}% 分位、RSI=${a.rsi14}，短线仍可能先经历一轮筹码清洗。`,
          '如果这波净流动性扩张源于银行危机紧急救助（如 2023 年春），工业金属在初期往往先交易衰退担忧再交易放水。'
        ]
      };
    } else if (isRealYieldDrop) {
      regimeId = 'plumbing_real_yield_drop';
      regimeLabel = 'TIPS 真实利率急降';
      bias = 'bullish';
      verdictTone = 'bull';
      verdict = `10Y 真实利率显著下台阶（4周 ${fmtSigned(pl.real10y4wBps, 'bps')} / 13周 ${fmtSigned(pl.real10y13wBps, 'bps')}）：${isPrecious ? '贵金属估值分母大解放' : '商品金融条件明显转松'}`;
      steps = [
        `【第一步 · 紧盯估值真分母】10Y TIPS 真实利率（DFII10）降至 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')}，13周 ${fmtSigned(pl.real10y13wBps, 'bps')}），同时 10Y 隐含通胀预期（Breakeven）报 ${pl.breakeven10y}%。`,
        `【第二步 · 校验货币管道不拖后腿】美联储净流动性报 $${pl.netLiqT}T（4周 ${fmtSigned(pl.netLiq4wB, 'B')}），银行准备金 $${pl.reservesT}T，SOFR−IORB 为 ${fmtSigned(pl.sofrIorbBps, 'bps')}，未见融资挤兑摩擦。`,
        `【第三步 · 映射至品种机制】持有${assetMeta.shortName}不产生票息，真实无风险利率急降直接压低持有机会成本，对贵金属形成最强顺风、对工业品缓解融资与估值压制。`
      ];
      tip = '💡 Fed Guy 弹幕：黄金真正的宿敌不是名义美债利率，而是「10Y TIPS 真实利率（名义利率 − 通胀预期）」——只要真实利率拐头往下，机构资金回补黄金 ETF 与期货的阻力瞬间消失。';
      nemesis = {
        name: '宿敌拆台 · 通缩衰退型利率下行流',
        matchup: '属性克制：如果真实利率下降是因为经济硬着陆/危机避险，工业金属和原油往往会和利率一起暴跌',
        stance: '“先分清真实利率是因为‘联储鸽派放松’而跌，还是因为‘经济要崩了’而跌！”',
        points: [
          isPrecious
            ? '即使真实利率下行利好黄金，若同步伴随短期股市 Margin Call 强平，贵金属短线也可能先跟跌一周再反转。'
            : `对于 ${assetMeta.shortName} 这类强周期商品，如果真实利率急降伴随 VIX（当前 ${a.macro?.vix ?? '—'}）飙升与股市下跌，需求坍塌会彻底压倒利率利好。`,
          '真实利率 4 周骤降后容易出现数据超预期引发的技术性反抽，不宜在极度超买位追涨。'
        ]
      };
    } else if (isRealYieldSpike) {
      regimeId = 'plumbing_real_yield_spike';
      regimeLabel = 'TIPS 真实利率飙升压制';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `估值分母遭重击：10Y TIPS 真实利率冲至 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')} / 13周 ${fmtSigned(pl.real10y13wBps, 'bps')}），金融条件剧烈收紧`;
      steps = [
        `【第一步 · 量化分母杀伤力】10Y TIPS 真实利率飙升至 ${pl.real10y}%（4周暴涨 ${fmtSigned(pl.real10y4wBps, 'bps')}，13周 ${fmtSigned(pl.real10y13wBps, 'bps')}），无风险真实回报骤增，强力吸走无息商品配置资金。`,
        `【第二步 · 追踪联储资产负债表】净流动性报 $${pl.netLiqT}T（13周 ${fmtSigned(pl.netLiq13wB, 'B')}），TGA $${pl.tgaB}B，银行准备金 $${pl.reservesT}T，联储暂未释放宽松对冲。`,
        `【第三步 · 交易风控提示】历史经验表明，当 DFII10 在数周内急升 20bps 以上时，逆势做多黄金与大宗商品的胜率大幅走低，须待真实利率动能钝化。`
      ];
      tip = '💡 Fed Guy 弹幕：高真实利率就是悬在一切长久期与无息资产头顶的重力加速度——除非央行现货购金或地缘供给冲击极其猛烈，否则很难顶着飙升的真实利率轻松拉升。';
      nemesis = {
        name: '宿敌拆台 · 财政主导 / 主权购金脱钩流',
        matchup: '属性克制：2022–2025 年间，当美债供应泛滥触发“主权信用溢价”推高真实利率时，黄金多次与真实利率脱钩同涨',
        stance: '“老教科书说真实利率涨黄金必跌，但如果是因为美债信用出问题才推高利率呢？”',
        points: [
          '当美债真实利率走高并非源于“经济过热 + 联储强势”，而是源于“财政赤字失控 + 期限溢价失控”时，黄金反而充当法币替代品逆势上涨！',
          `留意盘面是否已经出现“顶着高真实利率和强美元不跌反涨”的脱钩信号（当前 4 周涨跌 ${a.dp4 >= 0 ? '+' : ''}${a.dp4}%）。`
        ]
      };
    } else if (isLiquidityDrain) {
      regimeId = 'plumbing_liquidity_drain';
      regimeLabel = 'TGA/QT 管道净抽水';
      bias = 'bearish';
      verdictTone = 'warn';
      verdict = `美元水龙头收紧：联储净流动性 13 周抽水 ${fmtSigned(pl.netLiq13wB, 'B')}（4周 ${fmtSigned(pl.netLiq4wB, 'B')}），财政与 QT 形成逆风`;
      steps = [
        `【第一步 · 定位抽水泵】联储净流动性降至 $${pl.netLiqT}T（13周变动 ${fmtSigned(pl.netLiq13wB, 'B')}），主因财政部 TGA 升至 $${pl.tgaB}B（4周 ${fmtSigned(pl.tga4wB, 'B')}）叠加总资产缩减（当前 $${pl.walclT}T）。`,
        `【第二步 · 观测准备金承压】银行准备金报 $${pl.reservesT}T（4周 ${fmtSigned(pl.reserves4wB, 'B')}），ON RRP 仅剩 $${pl.rrpB}B，回购利差 SOFR−IORB 为 ${fmtSigned(pl.sofrIorbBps, 'bps')}。`,
        `【第三步 · 宏观风控纪律】10Y 真实利率 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')}）。在财政集中发债抽干银行体系美元流动性的窗口期，商品普遍难走出顺畅单边多头。`
      ];
      tip = '💡 Fed Guy 弹幕：每逢税季（4月）或债务上限解决后财政部狂发国债补 TGA，市场就会莫名其妙进入“流动性干旱期”——看懂 H.4.1 就能提前两周躲开这波抽水坑。';
      nemesis = {
        name: '宿敌拆台 · 商品微观洗盘 / 实物独立周期流',
        matchup: '属性克制：TGA 抽水对美股和高估值资产杀伤最直接，对已完成 70%+ 去杠杆的商品影响可能边际钝化',
        stance: '“大池子抽水确实压情绪，但如果品种自身筹码已经洗空或现货缺货，照样能独立走强！”',
        points: [
          `当前 ${assetMeta.shortName} 的 CFTC 净多分位为 ${a.pct}%，若早已处于地板区间，宏观抽水未必能砸出更深空间。`,
          '一旦财政部发债节奏放缓、TGA 停止上升，抽水压力往往会突然解除并引发空头回补。'
        ]
      };
    } else if (isRrpBuffer) {
      regimeId = 'plumbing_rrp_buffer_active';
      regimeLabel = 'ON RRP 蓄水池缓冲吸震';
      bias = pl.real10y4wBps <= 8 ? 'bullish' : 'neutral';
      verdictTone = bias === 'bullish' ? 'bull' : 'neutral';
      verdict = `名义缩表但实则无害：ON RRP 蓄水池仍有 $${pl.rrpB}B（4周流出 ${fmtSigned(pl.rrp4wB, 'B')}），完美替银行准备金挡住 QT 冲击`;
      steps = [
        `【第一步 · 戳破“名义 QT 恐慌”】虽然美联储总资产（$${pl.walclT}T）在缩表，但 ON RRP 余额高达 $${pl.rrpB}B 且近 4 周释放了 ${fmtSigned(pl.rrp4wB, 'B')} 回流市场，财政发债冲击全被过剩资金池吸收。`,
        `【第二步 · 银行准备金毫发无损】商业银行准备金稳居 $${pl.reservesT}T（4周 ${fmtSigned(pl.reserves4wB, 'B')}），SOFR−IORB 保持充裕水平（${fmtSigned(pl.sofrIorbBps, 'bps')}），银行放贷与做市能力毫无萎缩。`,
        `【第三步 · 真实利率核验】10Y TIPS 真实利率报 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')}）。此时顺着“QT 必崩盘”的宏大空头叙事做空商品，极易被充裕的隐性流动性反杀。`
      ];
      tip = '💡 Fed Guy 弹幕：这是 Joseph Wang 2023–2024 年一战封神的管道洞察——只要 ON RRP 蓄水池里还有几千亿美元可抽，QT 缩表根本伤不到商业银行准备金，风险资产照样能走牛。';
      nemesis = {
        name: '宿敌拆台 · 利率滞后紧缩 / 需求走弱流',
        matchup: '属性克制：银行准备金充裕不代表实体经济耐得住 5% 政策利率的持续高息挤压',
        stance: '“银行体系不缺水，但实体企业和消费者借不起 5%+ 的高息贷款！”',
        points: [
          `当前准备金利率 IORB 高达 ${pl.iorb}%、真实利率 ${pl.real10y}%，即便 RRP 缓冲了准备金，高利率对实体建筑与制造需求的拖累仍会周期性打压工业商品。`,
          '此外，一旦 RRP 余额加速逼近零线，这种“无痛缩表”的保护罩将彻底消失。'
        ]
      };
    } else {
      regimeId = 'plumbing_balanced';
      regimeLabel = '货币管道平稳充裕';
      bias = 'neutral';
      verdictTone = 'neutral';
      verdict = `货币管道处于平稳巡航态：净流动性 $${pl.netLiqT}T、准备金 $${pl.reservesT}T、真实利率 ${pl.real10y}%，无极端松紧冲击`;
      steps = [
        `【第一步 · H.4.1 三池体检】联储总资产 $${pl.walclT}T，财政部 TGA $${pl.tgaB}B（4周 ${fmtSigned(pl.tga4wB, 'B')}），ON RRP $${pl.rrpB}B，银行准备金 $${pl.reservesT}T（4周 ${fmtSigned(pl.reserves4wB, 'B')}），净流动性 13 周变动 ${fmtSigned(pl.netLiq13wB, 'B')}。`,
        `【第二步 · 隔夜融资温度计】SOFR ${pl.sofr}% vs IORB ${pl.iorb}%（利差 ${fmtSigned(pl.sofrIorbBps, 'bps')}，近月峰值 ${fmtSigned(pl.sofrPeak4wBps, 'bps')}），货币市场管道润滑正常。`,
        `【第三步 · 估值分母定位】10Y TIPS 真实利率 ${pl.real10y}%（4周 ${fmtSigned(pl.real10y4wBps, 'bps')}，通胀预期 ${pl.breakeven10y}%）。当货币慢变量处于温和巡航时，未来 4 周主导权交给商品自身筹码（Ole）与趋势量价（CTA/Desk）。`
      ];
      tip = '💡 Fed Guy 弹幕：货币市场管道像人体的血压——血压正常时决定表现的是技术与体能（筹码与趋势），你不需要每周都硬给联储编故事；但一旦血压飙高（SOFR 破 IORB 或真实利率急跳），它拥有全场最高一票否决权。';
      nemesis = {
        name: '宿敌拆台 · 快变量筹码踩踏 / 趋势点火流',
        matchup: '属性克制：管道平稳期正是大宗商品走出剧烈微观独立行情（逼仓或洗盘）的温床',
        stance: '“联储水龙头没动静，不代表期货盘子里不会一周暴涨暴跌 10%！”',
        points: [
          `当货币管道不构成宏观逆风时，商品期货的 COT 筹码分位（当前 ${a.pct}%）和 CTA 通道突破往往能走出最纯粹的微观波段。`,
          '此时建议把目光切换回 Ole Hansen、CTA 与 Greer 交易台三位快变量选手。'
        ]
      };
    }

    const oleExpectedDirection = bias === 'bullish' ? 'up' : (bias === 'bearish' ? 'down' : 'chop');
    const options = [
      {
        id: 'up',
        direction: 'up',
        tag: `剧本 A · 向上拉升（4周 ≥ +${thr}%）`,
        summary: '美元净流动性扩张、RRP 回流缓冲或 10Y 真实利率下行打开商品上行空间。'
      },
      {
        id: 'down',
        direction: 'down',
        tag: `剧本 B · 下杀回调（4周 ≤ -${thr}%）`,
        summary: '真实利率飙升、TGA/QT 净抽水或回购管道压力压制商品价格走低。'
      },
      {
        id: 'chop',
        direction: 'chop',
        tag: `剧本 C · 震荡消化（4周 ±${thr}% 内）`,
        summary: '货币管道平稳无极端冲击，未来 4 周区间换手等待新催化剂。'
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
      if (diag.regimeId === 'plumbing_balanced') continue;
      const r = series[i];
      const post4 = series[i + 4];
      const fwd4Pct = Number((((post4.p - r.p) / r.p) * 100).toFixed(2));
      const thr = diag.moveThresholdPct;
      const actualDir = fwd4Pct >= thr ? 'up' : (fwd4Pct <= -thr ? 'down' : 'chop');
      const oleHit = diag.oleExpectedDirection === actualDir;

      let weight = 1;
      if (diag.regimeId === 'plumbing_repo_stress' || diag.regimeId === 'plumbing_stealth_qe') weight += 3;
      if (diag.regimeId === 'plumbing_real_yield_drop' || diag.regimeId === 'plumbing_real_yield_spike') weight += 2;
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

module.exports = josephWang;

  });

  __define("darius-dale", function (module, exports, require) {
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

  });

  __define("cta-trend", function (module, exports, require) {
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

  });

  __define("tony-greer", function (module, exports, require) {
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

  });

  __define("registry", function (module, exports, require) {
/**
 * Macro Arena · 分析师与实战交易员插件注册中心 & 五维圆桌共振引擎
 *
 * 当前已满血激活的 5 位正交 MacroVoices 实战高手（慢变量管道 × 跨资产体制 × 左侧筹码 × 右侧趋势 × 交易台战术）：
 *  1. ole-hansen    : Ole Hansen (Saxo Bank) · 商品筹码微观流 (CFTC COT)
 *  2. joseph-wang   : Joseph Wang (Fed Plumbing) · 前纽约联储 SOMA 货币市场管道与真实利率流 (FRED H.4.1 / TIPS / SOFR)
 *  3. darius-dale   : Darius Dale (42 Macro) · 跨资产 GIP 四象限体制与 VAMS 风控流
 *  4. cta-trend     : Niels Kaastrup-Larsen & Charlie McElligott · 系统化 CTA 趋势与波动率风控流
 *  5. tony-greer    : Tony Greer & Brent Donnelly · 机构交易台战术量价与叙事证伪流
 */
const oleHansen = require('./ole-hansen');
const josephWang = require('./joseph-wang');
const dariusDale = require('./darius-dale');
const ctaTrend = require('./cta-trend');
const tonyGreer = require('./tony-greer');

const PLANNED_ANALYSTS = [
  {
    id: 'harley-bassman',
    name: 'Harley Bassman (Convexity)',
    title: 'MOVE 指数发明人 / Simplify · 利率波动率与期权凸性流',
    styleTag: '期权凸性 · MOVE/期限溢价',
    status: 'planned',
    supportedAssets: ['gold', 'silver', 'copper'],
    methodology: {
      summary: '前美林衍生品负责人（MV #449/#550），专注债市隐含波动率（MOVE 指数）、MBS 负凸性对冲与美债期限溢价失控时的非线性尾部期权结构。',
      coreSteps: ['监测 MOVE / VIX 跨资产波动率比值极值', '识别长端美债期限溢价走阔引发的法币对冲需求', '用不对称期权凸性替代高杠杆期货线性硬扛'],
      strengths: ['极擅长危机前夜低成本布局尾部大行情，彻底免疫穿仓风险'],
      blindSpots: ['需要期权隐含波动率曲面（IV Skew）数据，纯线性期货回测无法完全体现其赔率优势']
    }
  },
  {
    id: 'kuppy-praetorian',
    name: 'Harris Kupperman ("Kuppy")',
    title: 'Praetorian Capital 对冲基金经理 · 极端实物供给赤字流',
    styleTag: '资本开支枯竭 · 1-3年重仓',
    status: 'planned',
    supportedAssets: ['crude', 'copper', 'gold', 'silver'],
    methodology: {
      summary: '实战派多头对冲基金经理，专找长达十年资本开支不足（Capex Starvation）导致的硬资产结构性短缺（如铀、油服、铜矿），在无人问津时左侧重仓死拿数年。',
      coreSteps: ['审计上游矿山/油田十年资本开支与新产能投产周期', '寻找激励价格远高于当前现货价的品种', '容忍 25%+ 中途回撤，不做四周级别短线进出'],
      strengths: ['一旦抓住供给赤字拐点能吃下数倍大周期收益'],
      blindSpots: ['持仓周期以年为单位，不适用 4 周战术胜率考核']
    }
  }
];

const ACTIVE_ANALYSTS = [oleHansen, josephWang, dariusDale, ctaTrend, tonyGreer];

function listAnalysts() {
  return [...ACTIVE_ANALYSTS, ...PLANNED_ANALYSTS].map(a => ({
    id: a.id,
    name: a.name,
    title: a.title,
    styleTag: a.styleTag,
    status: a.status,
    supportedAssets: a.supportedAssets,
    methodology: a.methodology
  }));
}

function getAnalyst(id) {
  return ACTIVE_ANALYSTS.find(a => a.id === id) || oleHansen;
}

/**
 * 五大神圆桌会诊引擎（5-Master Council Cross-Validation）
 * 覆盖：货币管道慢变量（Joseph Wang）× 跨资产宏观（Darius）× 商品筹码（Ole）× 系统 CTA × 交易台战术（Greer/Donnelly）
 */
function diagnoseCouncil(series, anchorIdx, assetMeta) {
  const members = ACTIVE_ANALYSTS.map(analyst => {
    const d = analyst.diagnose(series, anchorIdx, assetMeta);
    return {
      analystId: analyst.id,
      analystName: analyst.name,
      styleTag: analyst.styleTag,
      regimeId: d.regimeId,
      regimeLabel: d.regimeLabel,
      bias: d.bias,
      expectedDir: d.oleExpectedDirection,
      verdictTone: d.verdictTone,
      verdict: d.verdict,
      keyStep: d.steps[0] || ''
    };
  });

  const votes = { up: 0, down: 0, chop: 0 };
  const bulls = [], bears = [];
  for (const m of members) {
    votes[m.expectedDir] = (votes[m.expectedDir] || 0) + 1;
    const short = m.analystName.split(' ')[0];
    if (m.expectedDir === 'up') bulls.push(short);
    else if (m.expectedDir === 'down') bears.push(short);
  }

  const fedVote = members.find(x => x.analystId === 'joseph-wang')?.expectedDir;
  const oleVote = members.find(x => x.analystId === 'ole-hansen')?.expectedDir;
  const ctaVote = members.find(x => x.analystId === 'cta-trend')?.expectedDir;
  const dariusVote = members.find(x => x.analystId === 'darius-dale')?.expectedDir;

  let stateType = 'mixed';
  let stateLabel = '多流派温和分歧';
  let consensusDir = 'chop';
  let summary = '';

  if (votes.up >= 3 && votes.down === 0) {
    stateType = 'strong_bull_consensus';
    stateLabel = `🔥 五维强烈看涨共振 (${votes.up}多 : 0空)`;
    consensusDir = 'up';
    summary = fedVote === 'up'
      ? '顶级跨尺度多头共振：底层的货币管道/真实利率慢变量（Joseph Wang）与快变量筹码/趋势同向看多，无任何流派亮红灯反对！'
      : '罕见的跨流派看涨共振：至少三位不同维度高手同时指向多头，且货币管道与宏观体制未构成逆风。';
  } else if (votes.down >= 3 && votes.up === 0) {
    stateType = 'strong_bear_consensus';
    stateLabel = `❄️ 五维强烈看跌共振 (0多 : ${votes.down}空)`;
    consensusDir = 'down';
    summary = fedVote === 'down'
      ? '跨尺度宏观+技术全面看空：货币管道抽水/真实利率压制（Joseph Wang）叠加右侧趋势与跨资产逆风，严防逆势接飞刀！'
      : '多维一致防守看空：筹码脆弱度、均线破位与跨资产逆风同向叠加。';
  } else if (votes.up > 0 && votes.down > 0) {
    stateType = 'sharp_clash';
    stateLabel = `⚡ 多空流派正面交锋 (${votes.up}多 vs ${votes.down}空)`;
    consensusDir = votes.up > votes.down ? 'up' : (votes.down > votes.up ? 'down' : 'chop');
    if (fedVote === 'down' && oleVote === 'up') {
      summary = '经典「慢变量货币抽水 vs 快变量洗盘底」冲突：Ole Hansen 看到商品筹码已洗净看反弹，但 Joseph Wang 监测到货币管道/真实利率仍在施压——需等价格反包确认后再动手！';
    } else if (fedVote === 'up' && (oleVote === 'down' || ctaVote === 'down')) {
      summary = '经典「慢变量放水托底 vs 快变量短线过挤/回撤」冲突：Joseph Wang 看到底层美元流动性或真实利率顺风，而快变量派提示短线拥挤或均线回撤——大方向慢变量往往决定回踩后的最终走向。';
    } else if (oleVote === 'up' && (ctaVote === 'down' || dariusVote === 'down')) {
      summary = '经典「左侧筹码洗盘底 vs 右侧趋势/美元逆风」冲突：筹码已轻装上阵，但右侧均线与 DXY/VIX 尚未转强。';
    } else {
      summary = `多头阵营（${bulls.join(' / ')}）与空头阵营（${bears.join(' / ')}）正面互搏——赔率藏在慢变量水龙头与快变量价格确认谁先胜出。`;
    }
  } else if (votes.up >= 2 && votes.down === 0) {
    stateType = 'lean_bull';
    stateLabel = `偏多占优 (${votes.up}多 : ${votes.chop}观望 : 0空)`;
    consensusDir = 'up';
    summary = '无流派明确看空，多维度率先触发做多扳机，其余维度保持平稳等待确认。';
  } else if (votes.down >= 2 && votes.up === 0) {
    stateType = 'lean_bear';
    stateLabel = `偏空防守 (0多 : ${votes.chop}观望 : ${votes.down}空)`;
    consensusDir = 'down';
    summary = '无流派看多，多个维度提示宏观或技术下行压力，防守优先。';
  } else {
    stateType = 'quiet_neutral';
    stateLabel = `五维观望待机 (${votes.up}多 : ${votes.chop}观望 : ${votes.down}空)`;
    consensusDir = 'chop';
    summary = '货币管道与微观筹码均未出现极端失衡，属于区间换手或等待新催化剂的垃圾时间。';
  }

  return {
    stateType,
    stateLabel,
    consensusDir,
    votes,
    summary,
    members
  };
}

module.exports = {
  listAnalysts,
  getAnalyst,
  diagnoseCouncil,
  ACTIVE_ANALYSTS,
  PLANNED_ANALYSTS
};

  });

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
    return lines.join('\n');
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
