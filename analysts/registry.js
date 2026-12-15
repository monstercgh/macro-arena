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
