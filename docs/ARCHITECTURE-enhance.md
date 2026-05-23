# 架构设计文档：德州扑克增强 — AI 策略升级 & 数据分析体系

> 实现范围：P0 + P1 | P2 暂不做

---

## 1. 实现方案与框架选型

### 1.1 核心技术挑战

| 挑战 | 分析 | 方案 |
|------|------|------|
| AI 决策模块化 | 当前 `ai.ts` 是单一函数 + 硬阈值，需拆分为独立子系统且可组合 | 策略模式：将范围表/赔率/位置/随机化/诈唬/慢打各自模块化，由 `AIDecisionEngine` 统一调度 |
| 手牌范围表替代 Chen 公式 | Chen 公式只给出单一强度值，无法体现"AA 在任何位置都开牌而 72o 在任何位置都不开"的离散性 | 引入 Preflop Range Table（硬编码的 Sklansky 简化范围），按位置查询"是否在范围内" |
| 底池赔率 + Outs 计算 | 当前仅简单比较 `adjustedStrength > potOdds * 0.8`，不够精确 | 新增 `PotOddsCalculator`：计算 Outs → 估算胜率 → 与底池赔率对比 → 输出跟注/弃牌建议 |
| 概率决策替代硬阈值 | 当前用 `if (strength > 0.8)` 等硬切，AI 行为可预测 | 引入 `DecisionRandomizer`：将强度区间映射为概率分布（如中等牌 60% 跟注/30% 加注/10% 弃牌） |
| 6 种性格差异化 | 3 种 → 6 种，且需要参数化配置而非代码分支 | `PersonalityConfig` 数据驱动：每种性格有独立参数表（松紧度/激进度/诈唬率/慢打率等），代码不做 switch |
| HandRecord 兼容扩展 | 新增字段但旧记录缺失 | 新字段全部 optional，`calculateStats` 中用 `?? 默认值` 做容错 |
| 统计面板 Tab 化 + Chart.js | 当前单页平铺，需 Tab 切换 + 趋势图 | 重构为 3 个 Tab 子组件，引入 `chart.js` + `react-chartjs-2` 绘制折线图 |
| localStorage 容量管理 | 新字段增多，500 手上限可能不够 | 移除 500 手硬限制，引入自动压缩：超过 1000 手时，将最旧 500 手聚合为摘要（仅保留计数指标），原始记录只保留最近 500 手 |

### 1.2 架构模式

- **AI 策略层**：策略模式（Strategy Pattern）+ 管道模式（Pipeline）
  - `AIDecisionEngine` 为入口，内部按管道调用各子模块
  - 管道顺序：PreflopRange → PotOddsCalculator → PositionWeight → BluffSystem → SlowPlay → DecisionRandomizer
- **数据分析层**：分层架构
  - 数据采集层（`gameStore` → `buildHandRecord`）→ 存储层（`storage.ts`）→ 计算层（`statsCalculator.ts`）→ 展示层（`StatsPanel` + 子组件）
- **前端**：现有 React + useReducer 不变，仅扩展 state 和 action

### 1.3 框架与库选型

| 库 | 版本 | 用途 | 选型理由 |
|---|---|---|---|
| `chart.js` | ^4.4.0 | 趋势图渲染 | PRD 已确认允许引入，轻量、文档好、支持折线图 |
| `react-chartjs-2` | ^5.2.0 | Chart.js 的 React 封装 | 官方推荐，与 React 18 兼容 |
| 已有依赖 | - | React 18 / Vite / Tailwind / TypeScript | 不变 |

---

## 2. 文件列表

### 2.1 新增文件

| 文件路径 | 说明 |
|---------|------|
| `src/engine/preflopRange.ts` | 翻前手牌范围表（按位置分组，Sklansky 简化版） |
| `src/engine/potOddsCalculator.ts` | 底池赔率计算器（Outs 计算 + 胜率估算 + 跟注建议） |
| `src/engine/positionWeight.ts` | 位置权重系统（翻前/翻后分阶段权重） |
| `src/engine/decisionRandomizer.ts` | 决策随机化（概率分布替代硬阈值） |
| `src/engine/bluffSystem.ts` | 诈唬系统（含 semi-bluff，性格驱动频率） |
| `src/engine/slowPlay.ts` | 慢打逻辑（tricky 型专属） |
| `src/engine/opponentMemory.ts` | AI 短期记忆（session 内对手行为追踪） |
| `src/engine/aiEngine.ts` | AI 决策引擎（整合所有子模块的管道调度） |
| `src/engine/personalityConfig.ts` | 6 种 AI 性格的参数配置（数据驱动） |
| `src/utils/statsCalculator.ts` | 统计计算器（进阶指标 + 位置统计 + 阶段统计） |
| `src/utils/storageManager.ts` | 存储管理器（自动压缩/归档摘要机制） |
| `src/components/StatsOverview.tsx` | 统计面板 - 总览 Tab |
| `src/components/StatsPosition.tsx` | 统计面板 - 位置分析 Tab |
| `src/components/StatsTrend.tsx` | 统计面板 - 趋势 Tab（Chart.js） |

### 2.2 修改文件

| 文件路径 | 修改内容 |
|---------|---------|
| `src/engine/ai.ts` | 重构为调用 `aiEngine.ts`，保留 `makeAIDecision` 接口签名不变 |
| `src/engine/evaluator.ts` | 新增 `calculateOuts()` 函数（基于手牌+公共牌计算 Outs） |
| `src/types/poker.ts` | 扩展 `AIPersonality` 至 6 种；扩展 `HandRecord` 新增 6 个字段；扩展 `HandStats`/`StatsRatios`；新增 `PositionStats`/`PhaseStats`/`PersonalityConfig` 类型 |
| `src/utils/storage.ts` | 接入 `storageManager`；修改 `calculateStats`/`calculateRatios` 迁移至 `statsCalculator`；AF 修正 |
| `src/store/gameStore.tsx` | `START_GAME` 中差异化分配 AI 性格；`buildHandRecord` 填充新字段；接入 `opponentMemory` |
| `src/components/StatsPanel.tsx` | 重构为 Tab 容器，委托给 3 个子组件 |
| `src/components/PlayerSeat.tsx` | 移除 AI 性格标签显示（PRD 决策：对玩家不可见） |
| `package.json` | 新增 `chart.js`、`react-chartjs-2` 依赖 |

---

## 3. 数据结构与接口

```mermaid
classDiagram
    direction TB

    class AIPersonality {
        <<type alias>>
        tight-aggressive
        loose-aggressive
        tight-passive
        tricky
        calling-station
        maniac
    }

    class PersonalityConfig {
        +string name
        +number looseness
        +number aggression
        +number bluffFrequency
        +number slowPlayProbability
        +number callThreshold
        +number raiseThreshold
        +number positionSensitivity
        +number tiltResistance
    }

    class PreflopRange {
        +Map~string, string[]~ rangesByPosition
        +isInRange(hand: Card[], position: PositionName) boolean
        +getHandCategory(hand: Card[]) HandCategory
    }

    class PotOddsCalculator {
        +calculatePotOdds(callAmount: number, potSize: number) number
        +calculateOuts(hand: Card[], community: Card[]) number
        +estimateWinRate(outs: number, phase: GamePhase) number
        +shouldCallByOdds(winRate: number, potOdds: number) boolean
    }

    class PositionWeight {
        +getPreflopWeight(position: PositionName, numPlayers: number) number
        +getPostflopWeight(position: PositionName, numPlayers: number) number
        +getPositionName(seatIndex: number, dealerIndex: number, numPlayers: number) PositionName
    }

    class DecisionRandomizer {
        +getActionProbabilities(strength: number, personality: PersonalityConfig) ActionProbabilities
        +sampleAction(probabilities: ActionProbabilities) ActionType
    }

    class BluffSystem {
        +shouldBluff(personality: PersonalityConfig, position: PositionName, potSize: number, opponentCount: number) boolean
        +shouldSemiBluff(personality: PersonalityConfig, outs: number, position: PositionName) boolean
        +getBluffRaiseAmount(potSize: number, personality: PersonalityConfig) number
    }

    class SlowPlay {
        +shouldSlowPlay(handStrength: number, personality: PersonalityConfig, phase: GamePhase) boolean
        +getSlowPlayAction(availableActions: ActionType[]) ActionType
    }

    class OpponentMemory {
        -Map~string, OpponentProfile~ profiles
        +recordAction(playerId: string, action: ActionType, phase: GamePhase) void
        +getOpponentProfile(playerId: string) OpponentProfile
        +reset() void
        +getAdjustedBluffFrequency(baseFreq: number, opponentId: string) number
    }

    class AIDecisionEngine {
        -PreflopRange preflopRange
        -PotOddsCalculator potOddsCalc
        -PositionWeight positionWeight
        -DecisionRandomizer randomizer
        -BluffSystem bluffSystem
        -SlowPlay slowPlay
        -OpponentMemory memory
        +makeDecision(state: GameState, playerIndex: number) AIDecision
        -evaluatePreflop(state, playerIndex) PreflopEval
        -evaluatePostflop(state, playerIndex) PostflopEval
    }

    class HandRecord {
        +string id
        +number timestamp
        +number numPlayers
        +number dealerIndex
        +number seatIndex
        +string positionName
        +number startChips
        +number endChips
        +number chipChange
        +boolean didVPip
        +boolean didPFR
        +boolean wentToShowdown
        +boolean didWin
        +PhaseAction[] actions
        +Card[] holeCards
        +Card[] communityCards
        +string handName
        +boolean didAllIn
        +boolean preflopRaiseFaced
        +boolean did3Bet
        +boolean didCBet
        +boolean didFoldToCBet
        +number potSizeAtAction
        +number opponentCount
    }

    class HandStats {
        +number totalHands
        +number vpipHands
        +number pfrHands
        +number showdownHands
        +number winHands
        +number totalChipChange
        +number allInHands
        +number[] chipChanges
        +number raiseCount
        +number callCount
        +number threeBetHands
        +number cbetHands
        +number cbetOpportunities
        +number foldToCBetHands
        +number foldToCBetOpportunities
        +number wsdHands
        +number wsdWinHands
        +number raiseFacedHands
    }

    class StatsRatios {
        +number vpip
        +number pfr
        +number showdownRate
        +number winRate
        +number avgEV
        +number aggressionFactor
        +number allInRate
        +number profitHands
        +number lossHands
        +number maxWin
        +number maxLoss
        +number wtsd
        +number threeBetPct
        +number cbetPct
        +number foldToCBetPct
        +number wsdPct
    }

    class PositionStats {
        +Map~PositionName, StatsRatios~ byPosition
    }

    class PhaseStats {
        +Map~GamePhase, PhaseActionDistribution~ byPhase
    }

    class StorageManager {
        +saveHandRecord(username: string, record: HandRecord) void
        +getHandRecords(username: string) HandRecord[]
        +getRecentHandRecords(username, count) HandRecord[]
        +compactIfNeeded(username: string) void
        +getSummary(username: string) HandStats
    }

    class StatsCalculator {
        +calculateStats(records: HandRecord[]) HandStats
        +calculateRatios(stats: HandStats) StatsRatios
        +calculatePositionStats(records: HandRecord[]) PositionStats
        +calculatePhaseStats(records: HandRecord[]) PhaseStats
        +calculateRollingAverages(records: HandRecord[], window: number) RollingData
    }

    AIDecisionEngine --> PreflopRange
    AIDecisionEngine --> PotOddsCalculator
    AIDecisionEngine --> PositionWeight
    AIDecisionEngine --> DecisionRandomizer
    AIDecisionEngine --> BluffSystem
    AIDecisionEngine --> SlowPlay
    AIDecisionEngine --> OpponentMemory
    AIDecisionEngine --> PersonalityConfig

    BluffSystem --> OpponentMemory
    StatsCalculator --> HandRecord
    StatsCalculator --> HandStats
    StatsCalculator --> StatsRatios
    StorageManager --> HandRecord
```

### 3.1 关键类型定义补充

```typescript
// --- src/types/poker.ts 新增/修改 ---

/** 位置名称（统一枚举） */
export type PositionName = 'BTN' | 'CO' | 'MP' | 'UTG' | 'SB' | 'BB';

/** AI 性格扩展至 6 种 */
export type AIPersonality =
  | 'tight-aggressive'
  | 'loose-aggressive'
  | 'tight-passive'
  | 'tricky'
  | 'calling-station'
  | 'maniac';

/** 行动概率分布 */
export interface ActionProbabilities {
  fold: number;
  check: number;  // 或 call（概率合并到 check/call 语义）
  call: number;
  raise: number;
  allin: number;
}

/** 对手记忆画像 */
export interface OpponentProfile {
  playerId: string;
  recentActions: { action: ActionType; phase: GamePhase }[];  // 最近 20 次
  foldRate: number;       // 最近 N 手弃牌率
  raiseRate: number;     // 最近 N 手加注率
  vpipRate: number;      // 最近 N 手入池率
}

/** 阶段行动分布 */
export interface PhaseActionDistribution {
  foldCount: number;
  checkCount: number;
  callCount: number;
  raiseCount: number;
  allInCount: number;
  totalActions: number;
}

/** 滚动平均数据（趋势图用） */
export interface RollingData {
  handNumbers: number[];
  vpipRolling: number[];
  pfrRolling: number[];
  chipRolling: number[];
}

/** 手牌分类 */
export type HandCategory =
  | 'premium-pair'     // AA, KK, QQ
  | 'strong-pair'      // JJ, TT
  | 'medium-pair'      // 99-77
  | 'small-pair'       // 66-22
  | 'strong-aces'       // AK, AQ
  | 'medium-aces'       // AJ, AT
  | 'suited-connectors' // 78s, 9Ts, etc.
  | 'suited-aces'       // A2s-A5s
  | 'offsuit-broadway'  // KQ, KJ, QJ
  | 'trash';            // 其余

/** AI 决策结果 */
export interface AIDecision {
  action: ActionType;
  raiseAmount?: number;
  debugReason?: string;  // 可选的决策原因（开发调试用，不上线）
}
```

---

## 4. 程序调用流程

### 4.1 AI 决策流程（核心）

```mermaid
sequenceDiagram
    participant GameStore
    participant AI as ai.ts (facade)
    participant Engine as AIDecisionEngine
    participant Range as PreflopRange
    participant Odds as PotOddsCalculator
    participant Pos as PositionWeight
    participant Bluff as BluffSystem
    participant Slow as SlowPlay
    participant Rand as DecisionRandomizer
    participant Mem as OpponentMemory

    GameStore->>AI: makeAIDecision(state, playerIndex)
    AI->>Engine: engine.makeDecision(state, playerIndex)
    
    alt Preflop 阶段
        Engine->>Pos: getPositionName(seatIndex, dealerIndex, numPlayers)
        Pos-->>Engine: positionName
        Engine->>Range: isInRange(hand, positionName)
        Range-->>Engine: inRange (boolean)
        Engine->>Odds: calculatePotOdds(callAmount, pot)
        Odds-->>Engine: potOdds
        Engine->>Range: getHandCategory(hand)
        Range-->>Engine: category (用于概率映射)
        Engine->>Mem: getAdjustedBluffFrequency(baseFreq, opponentId)
        Mem-->>Engine: adjustedBluffFreq
        Engine->>Bluff: shouldBluff(personality, position, pot, opponents)
        Bluff-->>Engine: shouldBluff
        Engine->>Rand: getActionProbabilities(strength, personality)
        Rand-->>Engine: probabilities
        Engine->>Rand: sampleAction(probabilities)
        Rand-->>Engine: finalAction
    else Postflop 阶段
        Engine->>Odds: calculateOuts(hand, community)
        Odds-->>Engine: outs
        Engine->>Odds: estimateWinRate(outs, phase)
        Odds-->>Engine: winRate
        Engine->>Odds: shouldCallByOdds(winRate, potOdds)
        Odds-->>Engine: shouldCall
        Engine->>Pos: getPostflopWeight(position, numPlayers)
        Pos-->>Engine: positionWeight
        Engine->>Slow: shouldSlowPlay(handStrength, personality, phase)
        Slow-->>Engine: isSlowPlay
        alt isSlowPlay = true
            Engine->>Slow: getSlowPlayAction(availableActions)
            Slow-->>Engine: slowPlayAction
        else isSlowPlay = false
            Engine->>Bluff: shouldBluff(personality, position, pot, opponents)
            Bluff-->>Engine: shouldBluff
            Engine->>Bluff: shouldSemiBluff(personality, outs, position)
            Bluff-->>Engine: shouldSemiBluff
            Engine->>Rand: getActionProbabilities(strength, personality)
            Rand-->>Engine: probabilities
            Engine->>Rand: sampleAction(probabilities)
            Rand-->>Engine: finalAction
        end
    end
    
    Engine-->>AI: { action, raiseAmount }
    AI-->>GameStore: { action, raiseAmount }
    
    Note over GameStore,Mem: 决策后，GameStore 调用 opponentMemory.recordAction()
```

### 4.2 数据记录流程

```mermaid
sequenceDiagram
    participant GS as GameStore
    participant SM as StorageManager
    participant SC as StatsCalculator
    participant LS as localStorage

    Note over GS: 手牌结束 (isHandComplete)
    GS->>GS: buildHandRecord(state, actions, ...)
    Note over GS: 填充新字段: preflopRaiseFaced, did3Bet, didCBet, didFoldToCBet, potSizeAtAction, opponentCount
    GS->>SM: saveHandRecord(username, record)
    SM->>LS: 读取现有记录
    LS-->>SM: existingRecords[]
    SM->>SM: append new record
    SM->>SM: compactIfNeeded() — 检查是否 > 1000 手
    alt 超过 1000 手
        SM->>SM: 将最旧 500 手聚合为 HandStats 摘要
        SM->>SM: 仅保留最近 500 手原始记录
        SM->>LS: 保存摘要 + 最近记录
    else 未超过
        SM->>LS: 保存全部记录
    end
```

### 4.3 统计计算流程

```mermaid
sequenceDiagram
    participant SP as StatsPanel
    participant SC as StatsCalculator
    participant SM as StorageManager
    participant LS as localStorage

    SP->>SM: getHandRecords(username)
    SM->>LS: 读取
    LS-->>SM: records[]
    SM-->>SP: records[]

    alt 总览 Tab
        SP->>SC: calculateStats(records)
        SC-->>SP: HandStats
        SP->>SC: calculateRatios(stats)
        SC-->>SP: StatsRatios
    else 位置分析 Tab
        SP->>SC: calculatePositionStats(records)
        SC-->>SP: PositionStats (按位置分组的 StatsRatios)
    else 趋势 Tab
        SP->>SC: calculateRollingAverages(records, 20)
        SC-->>SP: RollingData
        Note over SP: Chart.js 折线图渲染
    end
```

---

## 5. 任务列表

### 5.1 所需依赖包

```
- chart.js@^4.4.0: 趋势图渲染引擎
- react-chartjs-2@^5.2.0: Chart.js 的 React 封装
```

### 5.2 任务分解

---

#### T01: 项目基础设施 + 类型扩展

- **Task ID**: T01
- **Task Name**: 项目基础设施 + 类型扩展
- **Source Files**:
  - `package.json` — 新增 chart.js + react-chartjs-2
  - `src/types/poker.ts` — 扩展 AIPersonality、HandRecord、HandStats、StatsRatios，新增 PositionStats/PhaseStats/ActionProbabilities/OpponentProfile/RollingData/HandCategory/PositionName 类型
  - `src/engine/personalityConfig.ts` — 6 种性格的参数配置表
  - `src/engine/preflopRange.ts` — 翻前手牌范围表（Sklansky 简化版，按位置分组）
- **Dependencies**: 无
- **Priority**: P0

---

#### T02: AI 策略引擎模块

- **Task ID**: T02
- **Task Name**: AI 策略引擎模块
- **Source Files**:
  - `src/engine/potOddsCalculator.ts` — Outs 计算 + 胜率估算 + 底池赔率对比
  - `src/engine/positionWeight.ts` — 翻前/翻后分阶段位置权重
  - `src/engine/decisionRandomizer.ts` — 概率决策替代硬阈值
  - `src/engine/bluffSystem.ts` — 诈唬频率 + semi-bluff + 时机判断
  - `src/engine/slowPlay.ts` — 慢打逻辑（超强牌过牌/跟注诱敌）
  - `src/engine/opponentMemory.ts` — session 内对手行为追踪
  - `src/engine/aiEngine.ts` — 统一调度管道
  - `src/engine/ai.ts` — 重构为调用 aiEngine，保持接口签名
  - `src/engine/evaluator.ts` — 新增 calculateOuts() 函数
- **Dependencies**: T01
- **Priority**: P0

---

#### T03: 数据存储 + 统计计算升级

- **Task ID**: T03
- **Task Name**: 数据存储 + 统计计算升级
- **Source Files**:
  - `src/utils/storageManager.ts` — 新存储管理器（自动压缩/归档摘要）
  - `src/utils/statsCalculator.ts` — 进阶指标计算（AF 修正、WTSD、3Bet%、CB%、FoldToCB%、W$SD）+ 位置统计 + 阶段统计 + 滚动平均
  - `src/utils/storage.ts` — 重构：委托给 storageManager，calculateStats/calculateRatios 迁移至 statsCalculator，保持旧函数签名但标记 deprecated
  - `src/store/gameStore.tsx` — START_GAME 差异化分配 AI 性格 + buildHandRecord 填充新字段 + 接入 opponentMemory + 调用 storageManager
- **Dependencies**: T01
- **Priority**: P0

---

#### T04: 统计面板重构 + UI 组件

- **Task ID**: T04
- **Task Name**: 统计面板重构 + UI 组件
- **Source Files**:
  - `src/components/StatsPanel.tsx` — 重构为 Tab 容器（总览/位置分析/趋势）
  - `src/components/StatsOverview.tsx` — 总览 Tab：展示所有进阶指标
  - `src/components/StatsPosition.tsx` — 位置分析 Tab：按位置拆分的指标表格
  - `src/components/StatsTrend.tsx` — 趋势 Tab：Chart.js 折线图（筹码曲线 + VPIP/PFR 滚动平均）
  - `src/components/PlayerSeat.tsx` — 移除 AI 性格标签显示
- **Dependencies**: T03
- **Priority**: P0

---

#### T05: 集成测试 + 调试修复

- **Task ID**: T05
- **Task Name**: 集成测试 + 调试修复
- **Source Files**:
  - `src/engine/aiEngine.ts` — 端到端 AI 决策调试
  - `src/store/gameStore.tsx` — 全流程集成：AI 决策 → 数据记录 → 统计展示
  - `src/utils/statsCalculator.ts` — 边界情况修复（空数据/旧记录容错）
  - `src/components/StatsTrend.tsx` — Chart.js 渲染验证
  - `src/components/StatsPanel.tsx` — Tab 切换与数据加载验证
- **Dependencies**: T02, T04
- **Priority**: P1

---

### 5.3 任务依赖图

```mermaid
graph TD
    T01[T01: 项目基础设施+类型扩展] --> T02[T02: AI策略引擎模块]
    T01 --> T03[T03: 数据存储+统计计算升级]
    T03 --> T04[T04: 统计面板重构+UI组件]
    T02 --> T05[T05: 集成测试+调试修复]
    T04 --> T05
```

---

## 6. 共享知识（跨文件约定）

### 6.1 数据格式约定

```
- 所有概率值范围 [0, 1]，展示时乘 100 加 %
- 所有比率指标（AF 等）保留 1 位小数
- 所有百分比指标保留 1 位小数
- HandRecord 新增字段全部 optional，旧记录缺失时按 ?? false / ?? 0 做容错
- 日期时间戳统一用 Date.now()（毫秒级 Unix 时间戳）
- 筹码相关计算一律用整数（Math.floor / Math.round）
```

### 6.2 AI 决策约定

```
- makeAIDecision(state, playerIndex) 接口签名不变，返回 { action, raiseAmount? }
- AI 性格标签对玩家不可见（PlayerSeat 中已移除性格显示）
- 极端性格（maniac, calling-station, tricky）每局不超过 2 个
- AI 决策管道顺序：PreflopRange → PotOdds → PositionWeight → Bluff → SlowPlay → Randomizer
- 每种性格的参数配置集中在 personalityConfig.ts，其他文件引用配置不做硬编码
- opponentMemory 仅在 session 内有效，不持久化，START_GAME 时 reset()
```

### 6.3 存储约定

```
- localStorage key 前缀: poker_game_
- 手牌记录 key: poker_game_hand_records_{username}
- 摘要 key: poker_game_hand_summary_{username}
- 存储上限：原始记录最多 500 手，超过后旧记录聚合为摘要
- 摘要结构 = HandStats（仅保留计数，无 chipChanges 数组等大字段）
```

### 6.4 统计指标约定

```
- AF (Aggression Factor) = raiseCount / callCount（修正后）
- WTSD = showdownHands / vpipHands
- 3Bet% = threeBetHands / raiseFacedHands
- CB% = cbetHands / cbetOpportunities
- FoldToCB% = foldToCBetHands / foldToCBetOpportunities
- W$SD = wsdWinHands / wsdHands
- 滚动平均窗口 = 20 手
- 趋势图在手数 ≥ 50 时启用
```

---

## 7. 待明确事项

| # | 事项 | 当前假设 | 备注 |
|---|------|---------|------|
| 1 | Sklansky 范围表的具体手牌组合 | 使用 6 人桌简化版，按 UTG/MP/CO/BTN/SB/BB 6 个位置分别定义约 10-15 个开牌组合 | 实际实现时需确定具体手牌列表 |
| 2 | Outs 计算的精确度 | 翻后用标准 Outs 计数（简单枚举改善牌张），不做蒙特卡洛模拟 | 性能考虑，后续 P2 可升级 |
| 3 | AI 决策延迟 | 保持现有 4-6 秒随机延迟不变 | 与本需求无关 |
| 4 | 趋势图样式 | 筹码曲线用面积图，VPIP/PFR 用双线折线图 | 具体样式可在实现时调整 |
| 5 | 旧 HandRecord 的 `potSizeAtAction` / `opponentCount` 默认值 | `potSizeAtAction ?? 0`，`opponentCount ?? numPlayers - 1` | 统计计算时跳过缺失字段的手牌 |
| 6 | AI 性格分配策略 | 每局从 6 种性格中随机选 N-1 个（N=AI 数量），确保不重复，极端性格 ≤ 2 个 | 在 START_GAME 中实现 |

---

## 附录：关键设计决策说明

### A. 为何拆 ai.ts 为多个模块而非在原文件修改？

当前 `ai.ts` 约 214 行，耦合了性格调整、位置计算、加注计算、决策分支。如果在此基础上叠加范围表/赔率/诈唬/慢打，文件将膨胀至 800+ 行且难以测试。拆分为 7 个独立模块后，每个模块职责单一，可独立测试，且新增性格只需修改 `personalityConfig.ts` 的数据表。

### B. 为何新增 storageManager 而非扩展 storage.ts？

`storage.ts` 当前混合了用户管理、游戏状态、手牌记录三大职责。新增压缩/归档逻辑会让其进一步膨胀。独立 `storageManager` 专注手牌记录的生命周期管理（存储、压缩、查询），`storage.ts` 保留用户管理职责并做薄层委托。

### C. 为何 StatsPanel 拆 3 个子组件？

当前 `StatsPanel.tsx` 约 147 行，功能简单。增加 3 个 Tab + 10+ 新指标后，单文件将达 500+ 行。拆分为 `StatsOverview`/`StatsPosition`/`StatsTrend` 三个子组件，各管自己的数据获取和渲染，`StatsPanel` 只负责 Tab 切换和数据源传递。

### D. AF 修正方案

当前 `aggressionFactor = (pfrHands + allInHands) / (vpipHands - pfrHands)`，这既不是标准定义也不准确。修正为 `raiseCount / callCount`，其中 `raiseCount` 需要从 `actions` 序列中统计 `raise` 次数，`callCount` 统计 `call` 次数。这要求 `HandStats` 新增 `raiseCount` 和 `callCount` 字段，在 `buildHandRecord` 时不做计算（该函数只记录行动），在 `calculateStats` 时遍历所有 `actions` 序列统计。
