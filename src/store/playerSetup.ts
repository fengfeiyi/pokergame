/**
 * 玩家设置 — 创建玩家和分配 AI 性格
 */
import { Player, AIPersonality } from '../types/poker';
import { createPlayer } from '../engine/game';

/** AI 玩家预设名字 */
const AI_NAMES = ['Alice', 'Bob', 'Charlie', 'Diana', 'Eve'];

/** 所有可用 AI 性格 */
const ALL_PERSONALITIES: AIPersonality[] = [
  'tight-aggressive',
  'loose-aggressive',
  'tight-passive',
  'tricky',
  'calling-station',
  'maniac',
];

/** 极端性格（限制出现数量） */
const EXTREME_PERSONALITIES: AIPersonality[] = [
  'maniac',
  'calling-station',
  'tricky',
];

/**
 * 差异化分配 AI 性格
 * 规则：
 * - 不重复使用性格
 * - 极端性格每局最多 2 个
 * - 确保性格多样性
 */
export function assignPersonalities(numAI: number): AIPersonality[] {
  // 打乱所有性格
  const shuffled = [...ALL_PERSONALITIES].sort(() => Math.random() - 0.5);

  // 分离极端和普通性格
  const extreme = shuffled.filter(p => EXTREME_PERSONALITIES.includes(p));
  const normal = shuffled.filter(p => !EXTREME_PERSONALITIES.includes(p));

  // 最多选 2 个极端性格
  const selectedExtreme = extreme.slice(0, Math.min(2, numAI));
  const remaining = numAI - selectedExtreme.length;

  // 从普通性格补充
  const selectedNormal = normal.slice(0, remaining);

  const result = [...selectedExtreme, ...selectedNormal];

  // 如果还不够，循环补充
  let idx = 0;
  while (result.length < numAI) {
    result.push(ALL_PERSONALITIES[idx % ALL_PERSONALITIES.length]);
    idx++;
  }

  // 再次打乱
  return result.sort(() => Math.random() - 0.5);
}

/**
 * 创建游戏玩家列表
 *
 * @param username 人类玩家名字
 * @param startingChips 起始筹码
 * @param numPlayers 总玩家数
 */
export function createGamePlayers(username: string, startingChips: number, numPlayers: number): Player[] {
  const players: Player[] = [];
  const numAI = numPlayers - 1;

  // 分配 AI 性格
  const personalities = assignPersonalities(numAI);

  // 人类玩家（座位 0）
  players.push(createPlayer('human', username, startingChips, true, 0));

  // AI 玩家
  for (let i = 1; i < numPlayers; i++) {
    players.push(
      createPlayer(
        `ai-${i}`,
        AI_NAMES[i - 1],
        1000,
        false,
        i,
        personalities[i - 1],
      )
    );
  }

  return players;
}