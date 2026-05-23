/**
 * 座位位置计算工具
 *
 * 根据玩家数量动态计算椭圆形牌桌上的座位位置
 */

export interface SeatPosition {
  x: string;  // 百分比
  y: string;  // 百分比
}

/**
 * 计算椭圆上的座位位置
 *
 * @param numPlayers 玩家数量 (2-6)
 * @param playerIndex 玩家座位索引 (0 = 人类玩家，始终在底部中央)
 * @returns 座位位置百分比
 */
export function getSeatPosition(numPlayers: number, playerIndex: number): SeatPosition {
  // 确保玩家数量在有效范围内
  const n = Math.max(2, Math.min(6, numPlayers));

  // 根据玩家数量返回预计算的位置
  const positions = getSeatPositionsForCount(n);

  // 确保索引在有效范围内
  const idx = Math.max(0, Math.min(n - 1, playerIndex));

  return positions[idx] || positions[0];
}

/**
 * 获取指定玩家数量的所有座位位置
 *
 * 设计原则：
 * - 座位 0（人类玩家）始终在底部中央
 * - 其他座位围绕椭圆均匀分布
 * - 顺时针排列
 *
 * @param numPlayers 玩家数量 (2-6)
 * @returns 座位位置数组
 */
export function getSeatPositionsForCount(numPlayers: number): SeatPosition[] {
  switch (numPlayers) {
    case 2:
      return [
        { x: '50%', y: '82%' },   // 0: 底部中央（人类玩家）
        { x: '50%', y: '18%' },   // 1: 顶部中央
      ];

    case 3:
      return [
        { x: '50%', y: '82%' },   // 0: 底部中央（人类玩家）
        { x: '80%', y: '35%' },   // 1: 右侧
        { x: '20%', y: '35%' },   // 2: 左侧
      ];

    case 4:
      return [
        { x: '50%', y: '82%' },   // 0: 底部中央（人类玩家）
        { x: '85%', y: '50%' },   // 1: 右侧中央
        { x: '50%', y: '18%' },   // 2: 顶部中央
        { x: '15%', y: '50%' },   // 3: 左侧中央
      ];

    case 5:
      return [
        { x: '50%', y: '82%' },   // 0: 底部中央（人类玩家）
        { x: '85%', y: '58%' },   // 1: 右下
        { x: '75%', y: '22%' },   // 2: 右上
        { x: '25%', y: '22%' },   // 3: 左上
        { x: '15%', y: '58%' },   // 4: 左下
      ];

    case 6:
      return [
        { x: '50%', y: '82%' },   // 0: 底部中央（人类玩家）
        { x: '85%', y: '58%' },   // 1: 右下
        { x: '85%', y: '25%' },   // 2: 右上
        { x: '50%', y: '8%' },    // 3: 顶部中央
        { x: '15%', y: '25%' },   // 4: 左上
        { x: '15%', y: '58%' },   // 5: 左下
      ];

    default:
      // 默认返回 4 人桌布局
      return getSeatPositionsForCount(4);
  }
}

/**
 * 获取座位的角度（用于动画等）
 *
 * @param numPlayers 玩家数量
 * @param playerIndex 玩家索引
 * @returns 角度（度数，0-360）
 */
export function getSeatAngle(numPlayers: number, playerIndex: number): number {
  const n = Math.max(2, Math.min(6, numPlayers));
  // 座位 0 在底部中央（270度），然后顺时针排列
  // 每个座位间隔 360/n 度
  const baseAngle = 270; // 底部中央
  const step = 360 / n;
  return (baseAngle + playerIndex * step) % 360;
}