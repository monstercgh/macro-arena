# Macro Arena · 实战交易员插件与四维圆桌架构（Analyst & Trader Plugin Spec）

本项目将每位 MacroVoices 兼具投研深度与交易执行纪律的常驻嘉宾抽象为独立的**无前瞻策略插件（Zero-Lookahead Practitioner Plugin）**，存放在 `analysts/` 目录下，并由 `analysts/registry.js` 的圆桌引擎统一调度交叉验证。

## 当前已满血激活的 5 位正交实战高手
1. **`ole-hansen`**（[ole-hansen.js](./ole-hansen.js)）—— **Ole Hansen（Saxo Bank · 商品筹码微观流）**
   - 核心武器：CFTC Disaggregated COT（Managed Money 净多/52周分位、Gross Long vs Short 拆解、总持仓 OI 去杠杆、矿商 Producer & Swap 投行对手盘）
2. **`joseph-wang`**（[joseph-wang.js](./joseph-wang.js)）—— **Joseph Wang（The Fed Guy · 前纽约联储 SOMA 货币市场管道与真实利率流）**
   - 核心武器：美联储官网 H.4.1 资产负债表（联储总供应资产 `RESH4S_N.WW`、银行准备金 `RESH4R_N.WW`、财政部 `TGA`、隔夜逆回购 `ON RRP`）、美国财政部 10Y TIPS 真实利率、纽约联储 `SOFR − IORB` 回购压力利差
3. **`darius-dale`**（[darius-dale.js](./darius-dale.js)）—— **Darius Dale（42 Macro · 跨资产 GIP 四象限与 VAMS 体制风控流）**
   - 核心武器：同步周二对齐的 DXY 美元指数、10Y 美债收益率、标普 500、VIX、铜金比与原油通胀脉冲，实时判定市场隐含四象限（Reflation / Stagflation / Deflation / Goldilocks）并叠加波动率调整动量（VAMS）
4. **`cta-trend`**（[cta-trend.js](./cta-trend.js)）—— **Niels Kaastrup-Larsen & Charlie McElligott（DUNN Capital / Nomura · 系统化 CTA 趋势与波动率风控流）**
   - 核心武器：4W/13W/26W 三周期均线共振、12周唐奇安通道突破扳机、12周实现年化波动率目标化配仓（Vol-Control De-leveraging）与硬性翻转止损线（Flip Trigger）
5. **`tony-greer`**（[tony-greer.js](./tony-greer.js)）—— **Tony Greer & Brent Donnelly（TG Macro / Spectra · 交易台战术量价与叙事证伪流）**
   - 核心武器：自营交易台对“拥挤筹码被价格反包证伪（Failed Breakdown / Exhaustion Fade）”的猎杀、14周 RSI 极值拐点、相对强美元的内生超额 Alpha 与紧止损空仓纪律

## 进阶预留插槽
- `harley-bassman`（Harley Bassman · MOVE 利率波动率与期权凸性流，需接入期权隐含波动率曲面数据）
- `kuppy-praetorian`（Harris Kupperman "Kuppy" · 十年资本开支枯竭实物赤字重仓流，适用于 1–3 年长周期考核）
