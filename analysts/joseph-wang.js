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
