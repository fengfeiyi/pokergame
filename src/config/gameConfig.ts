/**
 * 游戏配置模块
 *
 * 提供可配置的游戏参数（盲注、初始筹码、回合超时等）
 */

export interface GameConfig {
  /** 小盲注 */
  smallBlind: number;
  /** 大盲注 */
  bigBlind: number;
  /** 初始筹码 */
  startingChips: number;
  /** 回合超时时间（秒） */
  turnTimeout: number;
  /** 玩家数量 */
  numPlayers: number;
}

/** 默认游戏配置 */
export const DEFAULT_CONFIG: GameConfig = {
  smallBlind: 5,
  bigBlind: 10,
  startingChips: 1000,
  turnTimeout: 30,
  numPlayers: 4,
};

/** 配置限制 */
export const CONFIG_LIMITS = {
  smallBlind: { min: 1, max: 100 },
  bigBlind: { min: 2, max: 200 },
  startingChips: { min: 100, max: 10000 },
  turnTimeout: { min: 10, max: 60 },
  numPlayers: { min: 2, max: 6 },
};

/** 获取保存的配置 */
export function getSavedConfig(): GameConfig {
  const saved = localStorage.getItem('poker_game_config');
  if (!saved) return DEFAULT_CONFIG;

  try {
    const parsed = JSON.parse(saved);
    // 确保所有字段有效
    return {
      smallBlind: Math.max(CONFIG_LIMITS.smallBlind.min, Math.min(CONFIG_LIMITS.smallBlind.max, parsed.smallBlind || DEFAULT_CONFIG.smallBlind)),
      bigBlind: Math.max(CONFIG_LIMITS.bigBlind.min, Math.min(CONFIG_LIMITS.bigBlind.max, parsed.bigBlind || DEFAULT_CONFIG.bigBlind)),
      startingChips: Math.max(CONFIG_LIMITS.startingChips.min, Math.min(CONFIG_LIMITS.startingChips.max, parsed.startingChips || DEFAULT_CONFIG.startingChips)),
      turnTimeout: Math.max(CONFIG_LIMITS.turnTimeout.min, Math.min(CONFIG_LIMITS.turnTimeout.max, parsed.turnTimeout || DEFAULT_CONFIG.turnTimeout)),
      numPlayers: Math.max(CONFIG_LIMITS.numPlayers.min, Math.min(CONFIG_LIMITS.numPlayers.max, parsed.numPlayers || DEFAULT_CONFIG.numPlayers)),
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

/** 保存配置 */
export function saveConfig(config: GameConfig): void {
  localStorage.setItem('poker_game_config', JSON.stringify(config));
}

/** 验证配置 */
export function validateConfig(config: Partial<GameConfig>): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (config.smallBlind !== undefined) {
    if (config.smallBlind < CONFIG_LIMITS.smallBlind.min || config.smallBlind > CONFIG_LIMITS.smallBlind.max) {
      errors.push(`小盲注必须在 ${CONFIG_LIMITS.smallBlind.min}-${CONFIG_LIMITS.smallBlind.max} 之间`);
    }
  }

  if (config.bigBlind !== undefined) {
    if (config.bigBlind < CONFIG_LIMITS.bigBlind.min || config.bigBlind > CONFIG_LIMITS.bigBlind.max) {
      errors.push(`大盲注必须在 ${CONFIG_LIMITS.bigBlind.min}-${CONFIG_LIMITS.bigBlind.max} 之间`);
    }
    if (config.smallBlind !== undefined && config.bigBlind < config.smallBlind * 2) {
      errors.push('大盲注至少是小盲注的 2 倍');
    }
  }

  if (config.startingChips !== undefined) {
    if (config.startingChips < CONFIG_LIMITS.startingChips.min || config.startingChips > CONFIG_LIMITS.startingChips.max) {
      errors.push(`初始筹码必须在 ${CONFIG_LIMITS.startingChips.min}-${CONFIG_LIMITS.startingChips.max} 之间`);
    }
  }

  if (config.turnTimeout !== undefined) {
    if (config.turnTimeout < CONFIG_LIMITS.turnTimeout.min || config.turnTimeout > CONFIG_LIMITS.turnTimeout.max) {
      errors.push(`回合超时必须在 ${CONFIG_LIMITS.turnTimeout.min}-${CONFIG_LIMITS.turnTimeout.max} 秒之间`);
    }
  }

  if (config.numPlayers !== undefined) {
    if (config.numPlayers < CONFIG_LIMITS.numPlayers.min || config.numPlayers > CONFIG_LIMITS.numPlayers.max) {
      errors.push(`玩家数量必须在 ${CONFIG_LIMITS.numPlayers.min}-${CONFIG_LIMITS.numPlayers.max} 之间`);
    }
  }

  return { valid: errors.length === 0, errors };
}