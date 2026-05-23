/**
 * 分批存储管理器 (v1.2)
 *
 * 将对局记录按每 100 局一个"文件"（localStorage 键）存储
 * 文件命名格式: poker_game_records_{username}_batch_{批次号}
 *
 * 存储结构:
 * - poker_game_records_{username}_meta  → 元数据（总局数、批次列表）
 * - poker_game_records_{username}_batch_001 → 第 1-100 局
 * - poker_game_records_{username}_batch_002 → 第 101-200 局
 * - ...
 *
 * 优点:
 * - 每个批次文件大小可控，避免单个 localStorage 键过大
 * - 便于导出/备份单个批次
 * - 支持按批次删除旧记录
 */

import { HandRecord, HandStats } from '../types/poker';

const STORAGE_PREFIX = 'poker_game_';
const RECORDS_PREFIX = `${STORAGE_PREFIX}records`;
const META_SUFFIX = 'meta';
const BATCH_SUFFIX = 'batch';
const BATCH_SIZE = 100; // 每批次存储的局数

/** 批次元数据 */
interface BatchMeta {
  totalHands: number;       // 总局数
  batches: number[];        // 批次号列表，如 [1, 2, 3]
  createdAt: number;        // 创建时间
  updatedAt: number;        // 最后更新时间
}

/**
 * 获取元数据的存储键
 */
function getMetaKey(username: string): string {
  return `${RECORDS_PREFIX}_${username}_${META_SUFFIX}`;
}

/**
 * 获取批次文件的存储键
 */
function getBatchKey(username: string, batchNumber: number): string {
  return `${RECORDS_PREFIX}_${username}_${BATCH_SUFFIX}_${String(batchNumber).padStart(3, '0')}`;
}

/**
 * 获取或创建元数据
 */
function getMeta(username: string): BatchMeta {
  try {
    const data = localStorage.getItem(getMetaKey(username));
    if (data) {
      return JSON.parse(data);
    }
  } catch {
    // ignore
  }

  // 创建新的元数据
  return {
    totalHands: 0,
    batches: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * 保存元数据
 */
function saveMeta(username: string, meta: BatchMeta): void {
  meta.updatedAt = Date.now();
  try {
    localStorage.setItem(getMetaKey(username), JSON.stringify(meta));
  } catch (e) {
    console.error('保存元数据失败:', e);
  }
}

/**
 * 获取指定批次的所有记录
 */
function getBatchRecords(username: string, batchNumber: number): HandRecord[] {
  try {
    const data = localStorage.getItem(getBatchKey(username, batchNumber));
    if (data) {
      return JSON.parse(data);
    }
  } catch {
    // ignore
  }
  return [];
}

/**
 * 保存指定批次的记录
 */
function saveBatchRecords(username: string, batchNumber: number, records: HandRecord[]): void {
  try {
    localStorage.setItem(getBatchKey(username, batchNumber), JSON.stringify(records));
  } catch (e) {
    console.error(`保存批次 ${batchNumber} 失败:`, e);
    // 如果存储满了，尝试清理最旧的批次
    cleanupOldBatches(username, 1);
    // 重试
    try {
      localStorage.setItem(getBatchKey(username, batchNumber), JSON.stringify(records));
    } catch {
      console.error('重试保存失败，可能存储已满');
    }
  }
}

/**
 * 计算当前应存入的批次号
 */
function getCurrentBatchNumber(meta: BatchMeta): number {
  if (meta.batches.length === 0) return 1;
  return meta.batches[meta.batches.length - 1];
}

/**
 * 保存一手牌的记录（分批存储）
 */
export function saveHandRecord(username: string, record: HandRecord): void {
  const meta = getMeta(username);
  const currentBatch = getCurrentBatchNumber(meta);
  const batchRecords = getBatchRecords(username, currentBatch);

  // 如果当前批次已满（100局），创建新批次
  if (batchRecords.length >= BATCH_SIZE) {
    const newBatch = currentBatch + 1;
    meta.batches.push(newBatch);
    saveBatchRecords(username, newBatch, [record]);
  } else {
    batchRecords.push(record);
    saveBatchRecords(username, currentBatch, batchRecords);
  }

  // 如果第一批次还没有在 batches 中，添加它
  if (!meta.batches.includes(1)) {
    meta.batches.push(1);
  }

  meta.totalHands++;
  saveMeta(username, meta);
}

/**
 * 获取所有对局记录（合并所有批次）
 */
export function getHandRecords(username: string): HandRecord[] {
  const meta = getMeta(username);
  const allRecords: HandRecord[] = [];

  // 按批次顺序读取
  for (const batchNumber of meta.batches) {
    const batchRecords = getBatchRecords(username, batchNumber);
    allRecords.push(...batchRecords);
  }

  return allRecords;
}

/**
 * 获取最近 N 手记录
 */
export function getRecentHandRecords(username: string, count: number): HandRecord[] {
  const meta = getMeta(username);
  const recentRecords: HandRecord[] = [];

  // 从最新的批次开始读取
  const batches = [...meta.batches].reverse();

  for (const batchNumber of batches) {
    const batchRecords = getBatchRecords(username, batchNumber);
    // 从批次末尾开始取
    const needed = count - recentRecords.length;
    if (needed <= 0) break;

    const fromBatch = batchRecords.slice(-needed);
    recentRecords.unshift(...fromBatch);
  }

  return recentRecords.slice(-count);
}

/**
 * 获取指定批次的记录
 */
export function getBatchByNumber(username: string, batchNumber: number): HandRecord[] {
  return getBatchRecords(username, batchNumber);
}

/**
 * 获取所有批次列表（格式化信息）
 */
export function getBatchList(username: string): Array<{
  batchNumber: number;
  handCount: number;
  startHand: number;
  endHand: number;
  createdAt: number;
}> {
  const meta = getMeta(username);
  const batchList: Array<{
    batchNumber: number;
    handCount: number;
    startHand: number;
    endHand: number;
    createdAt: number;
  }> = [];

  let cumulative = 0;
  for (const batchNumber of meta.batches) {
    const records = getBatchRecords(username, batchNumber);
    const count = records.length;
    const startHand = cumulative + 1;
    const endHand = cumulative + count;
    const createdAt = records.length > 0 ? records[0].timestamp : 0;

    batchList.push({
      batchNumber,
      handCount: count,
      startHand,
      endHand,
      createdAt,
    });

    cumulative += count;
  }

  return batchList;
}

/**
 * 清除指定批次及之前的所有记录
 */
export function clearBatchesUpTo(username: string, batchNumber: number): void {
  const meta = getMeta(username);

  // 删除指定批次及之前的所有批次
  for (const bn of meta.batches) {
    if (bn <= batchNumber) {
      localStorage.removeItem(getBatchKey(username, bn));
    }
  }

  // 更新元数据
  meta.batches = meta.batches.filter(bn => bn > batchNumber);

  // 重新计算总局数
  let newTotal = 0;
  for (const bn of meta.batches) {
    newTotal += getBatchRecords(username, bn).length;
  }
  meta.totalHands = newTotal;

  saveMeta(username, meta);
}

/**
 * 清除所有对局记录
 */
export function clearHandRecords(username: string): void {
  const meta = getMeta(username);

  // 删除所有批次文件
  for (const batchNumber of meta.batches) {
    localStorage.removeItem(getBatchKey(username, batchNumber));
  }

  // 删除元数据
  localStorage.removeItem(getMetaKey(username));
}

/**
 * 自动清理旧批次（当存储满时）
 */
function cleanupOldBatches(username: string, countToRemove: number): void {
  const meta = getMeta(username);
  const batchesToRemove = meta.batches.slice(0, countToRemove);

  for (const bn of batchesToRemove) {
    localStorage.removeItem(getBatchKey(username, bn));
  }

  meta.batches = meta.batches.slice(countToRemove);

  // 重新计算总局数
  let newTotal = 0;
  for (const bn of meta.batches) {
    newTotal += getBatchRecords(username, bn).length;
  }
  meta.totalHands = newTotal;

  saveMeta(username, meta);
  console.log(`已清理 ${countToRemove} 个旧批次`);
}

/**
 * 导出指定批次为 JSON 字符串（便于备份）
 */
export function exportBatch(username: string, batchNumber: number): string | null {
  const records = getBatchRecords(username, batchNumber);
  if (records.length === 0) return null;

  return JSON.stringify({
    username,
    batchNumber,
    handCount: records.length,
    exportedAt: Date.now(),
    records,
  }, null, 2);
}

/**
 * 导出所有记录为 JSON 字符串
 */
export function exportAllRecords(username: string): string {
  const meta = getMeta(username);
  const batchList = getBatchList(username);
  const allRecords = getHandRecords(username);

  return JSON.stringify({
    username,
    totalHands: meta.totalHands,
    batches: batchList,
    exportedAt: Date.now(),
    records: allRecords,
  }, null, 2);
}

/**
 * 获取历史摘要（所有批次的统计汇总）
 */
export function getSummary(username: string): HandStats | null {
  const records = getHandRecords(username);
  if (records.length === 0) return null;

  return computeStats(records);
}

/**
 * 计算一批记录的统计数据
 */
function computeStats(records: HandRecord[]): HandStats {
  let totalHands = 0;
  let vpipHands = 0;
  let pfrHands = 0;
  let showdownHands = 0;
  let winHands = 0;
  let totalChipChange = 0;
  let allInHands = 0;
  let raiseCount = 0;
  let callCount = 0;
  let threeBetHands = 0;
  let cbetHands = 0;
  let cbetOpportunities = 0;
  let foldToCBetHands = 0;
  let foldToCBetOpportunities = 0;
  let wsdHands = 0;
  let wsdWinHands = 0;
  let raiseFacedHands = 0;

  for (const r of records) {
    totalHands++;
    if (r.didVPip) vpipHands++;
    if (r.didPFR) pfrHands++;
    if (r.wentToShowdown) showdownHands++;
    if (r.didWin) winHands++;
    totalChipChange += r.chipChange;
    if (r.didAllIn) allInHands++;

    for (const a of r.actions) {
      if (a.action === 'raise') raiseCount++;
      if (a.action === 'call') callCount++;
    }

    if (r.did3Bet ?? false) threeBetHands++;
    if (r.didCBet ?? false) cbetHands++;
    if (r.preflopRaiseFaced ?? false) {
      raiseFacedHands++;
      cbetOpportunities++;
    }
    if (r.didFoldToCBet ?? false) foldToCBetHands++;
    if (r.preflopRaiseFaced ?? false) foldToCBetOpportunities++;
    if (r.wentToShowdown) wsdHands++;
    if (r.wentToShowdown && r.didWin) wsdWinHands++;
  }

  return {
    totalHands,
    vpipHands,
    pfrHands,
    showdownHands,
    winHands,
    totalChipChange,
    allInHands,
    chipChanges: records.map(r => r.chipChange),
    raiseCount,
    callCount,
    threeBetHands,
    cbetHands,
    cbetOpportunities,
    foldToCBetHands,
    foldToCBetOpportunities,
    wsdHands,
    wsdWinHands,
    raiseFacedHands,
  };
}

/**
 * 迁移旧格式记录到新格式
 * （如果用户有旧的 storageManager 格式记录）
 */
export function migrateFromOldFormat(username: string): boolean {
  const oldKey = `poker_game_hand_records_${username}`;
  try {
    const oldData = localStorage.getItem(oldKey);
    if (!oldData) return false;

    const oldRecords = JSON.parse(oldData);
    if (!Array.isArray(oldRecords) || oldRecords.length === 0) return false;

    // 创建新格式的元数据
    const meta: BatchMeta = {
      totalHands: oldRecords.length,
      batches: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    // 按每 100 局分批存储
    const batchCount = Math.ceil(oldRecords.length / BATCH_SIZE);
    for (let i = 0; i < batchCount; i++) {
      const batchNumber = i + 1;
      const start = i * BATCH_SIZE;
      const end = Math.min(start + BATCH_SIZE, oldRecords.length);
      const batchRecords = oldRecords.slice(start, end);

      saveBatchRecords(username, batchNumber, batchRecords);
      meta.batches.push(batchNumber);
    }

    saveMeta(username, meta);

    // 删除旧格式数据
    localStorage.removeItem(oldKey);

    console.log(`已迁移 ${oldRecords.length} 局记录到新格式，共 ${batchCount} 个批次`);
    return true;
  } catch (e) {
    console.error('迁移失败:', e);
    return false;
  }
}

/**
 * 获取存储信息摘要
 */
export function getStorageInfo(username: string): {
  totalHands: number;
  batchCount: number;
  storageKeys: string[];
  estimatedSizeKB: number;
} {
  const meta = getMeta(username);
  const keys: string[] = [getMetaKey(username)];

  for (const bn of meta.batches) {
    keys.push(getBatchKey(username, bn));
  }

  // 估算存储大小
  let totalSize = 0;
  for (const key of keys) {
    const data = localStorage.getItem(key);
    if (data) {
      totalSize += data.length * 2; // UTF-16 字符，每字符 2 字节
    }
  }

  return {
    totalHands: meta.totalHands,
    batchCount: meta.batches.length,
    storageKeys: keys,
    estimatedSizeKB: Math.round(totalSize / 1024),
  };
}

/**
 * 清理旧记录，限制最大记录数（v1.3）
 *
 * 当记录超过 maxRecords 时，删除最旧的批次
 * 每个 batch 包含 100 局，所以删除的局数可能略多于 maxRecords
 *
 * @param username 用户名
 * @param maxRecords 最大保留记录数，默认 1000
 * @returns 清理的局数
 */
export function cleanupOldRecords(username: string, maxRecords: number = 1000): number {
  const meta = getMeta(username);

  if (meta.totalHands <= maxRecords) {
    return 0; // 不需要清理
  }

  // 计算需要保留的批次数
  const maxBatches = Math.ceil(maxRecords / BATCH_SIZE);
  const currentBatchCount = meta.batches.length;

  if (currentBatchCount <= maxBatches) {
    return 0; // 批次数已满足要求
  }

  // 需要删除的批次数
  const batchesToRemove = currentBatchCount - maxBatches;
  const removedBatchNumbers = meta.batches.slice(0, batchesToRemove);

  // 计算删除的局数
  let removedHands = 0;
  for (const bn of removedBatchNumbers) {
    const records = getBatchRecords(username, bn);
    removedHands += records.length;
    localStorage.removeItem(getBatchKey(username, bn));
  }

  // 更新元数据
  meta.batches = meta.batches.slice(batchesToRemove);
  meta.totalHands -= removedHands;
  saveMeta(username, meta);

  console.log(`已清理 ${removedHands} 局旧记录，保留 ${meta.totalHands} 局`);
  return removedHands;
}

/**
 * 定期清理检查（建议在应用启动时调用）
 *
 * 检查存储大小，如果超过阈值则自动清理
 */
export function checkAndCleanupStorage(username: string): {
  cleaned: boolean;
  removedHands: number;
  currentHands: number;
  storageKB: number;
} {
  const info = getStorageInfo(username);

  // 如果存储超过 500KB 或局数超过 1500，自动清理
  const SIZE_THRESHOLD_KB = 500;
  const HAND_THRESHOLD = 1500;

  if (info.estimatedSizeKB > SIZE_THRESHOLD_KB || info.totalHands > HAND_THRESHOLD) {
    const targetMax = Math.min(1000, info.totalHands - 200); // 清理至少 200 局
    const removed = cleanupOldRecords(username, targetMax);

    const newInfo = getStorageInfo(username);
    return {
      cleaned: true,
      removedHands: removed,
      currentHands: newInfo.totalHands,
      storageKB: newInfo.estimatedSizeKB,
    };
  }

  return {
    cleaned: false,
    removedHands: 0,
    currentHands: info.totalHands,
    storageKB: info.estimatedSizeKB,
  };
}