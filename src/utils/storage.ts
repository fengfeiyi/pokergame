/**
 * 数据存储 — 统一入口 (v1.6)
 *
 * 用户管理保留在本文件
 * 手牌记录使用 batchStorageManager（每100局一个文件）
 *
 * v1.5: 使用 GameState 类型替代 object
 * v1.6: getUser 添加内存缓存，减少重复 JSON 解析
 */
import { UserData, HandRecord, HandStats, StatsRatios, GameState } from '../types/poker';
import * as batchStorage from './batchStorageManager';
import * as statsCalculator from './statsCalculator';

const STORAGE_PREFIX = 'poker_game_';
const USERS_KEY = `${STORAGE_PREFIX}users`;
const CURRENT_USER_KEY = `${STORAGE_PREFIX}current_user`;
const GAME_STATE_KEY = `${STORAGE_PREFIX}game_state`;

// ========== 用户缓存 ==========

let usersCache: Record<string, UserData> | null = null;
let usersCacheTimestamp: number = 0;
const USERS_CACHE_TTL = 5000; // 5秒缓存有效期

/** 清除用户缓存（用户数据更新时调用） */
function invalidateUsersCache(): void {
  usersCache = null;
}

/** 获取所有用户（带缓存） */
function getAllUsersCached(): Record<string, UserData> {
  const now = Date.now();
  if (usersCache && (now - usersCacheTimestamp) < USERS_CACHE_TTL) {
    return usersCache; // 此时 usersCache 已通过 null 检查
  }

  try {
    const data = localStorage.getItem(USERS_KEY);
    const parsed: Record<string, UserData> = data ? JSON.parse(data) : {};
    usersCache = parsed;
    usersCacheTimestamp = now;
    return parsed;
  } catch {
    usersCache = {};
    usersCacheTimestamp = now;
    return usersCache;
  }
}

// ========== 用户管理 ==========

/** 获取所有用户 */
export function getAllUsers(): Record<string, UserData> {
  return getAllUsersCached();
}

/** 保存用户数据 */
export function saveUser(user: UserData): void {
  const users = getAllUsersCached();
  users[user.username] = { ...user, lastLogin: Date.now() };
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
  invalidateUsersCache(); // 清除缓存，下次读取获取最新数据
}

/** 获取用户数据 */
export function getUser(username: string): UserData | null {
  const users = getAllUsers();
  return users[username] || null;
}

/** 获取当前登录用户名 */
export function getCurrentUsername(): string | null {
  return localStorage.getItem(CURRENT_USER_KEY);
}

/** 设置当前登录用户 */
export function setCurrentUsername(username: string): void {
  localStorage.setItem(CURRENT_USER_KEY, username);
}

/** 清除当前登录 */
export function clearCurrentUser(): void {
  localStorage.removeItem(CURRENT_USER_KEY);
}

/** 创建新用户 */
export function createUser(username: string, initialChips: number = 1000): UserData {
  const user: UserData = {
    username,
    chips: initialChips,
    stats: {
      totalGames: 0,
      wins: 0,
      maxChips: initialChips,
    },
    lastLogin: Date.now(),
  };
  saveUser(user);
  return user;
}

/** 更新用户筹码 */
export function updateUserChips(username: string, chips: number): void {
  const user = getUser(username);
  if (user) {
    user.chips = chips;
    if (chips > user.stats.maxChips) {
      user.stats.maxChips = chips;
    }
    saveUser(user);
  }
}

/** 更新游戏统计 */
export function updateGameStats(username: string, won: boolean): void {
  const user = getUser(username);
  if (user) {
    user.stats.totalGames += 1;
    if (won) user.stats.wins += 1;
    saveUser(user);
  }
}

// ========== 游戏状态（断线续玩） ==========

/** 保存游戏状态 */
export function saveGameState(state: GameState): void {
  try {
    localStorage.setItem(GAME_STATE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Failed to save game state:', e);
  }
}

/** 加载游戏状态 */
export function loadGameState(): GameState | null {
  try {
    const data = localStorage.getItem(GAME_STATE_KEY);
    if (!data) return null;
    return JSON.parse(data) as GameState;
  } catch {
    return null;
  }
}

/** 清除游戏状态 */
export function clearGameState(): void {
  localStorage.removeItem(GAME_STATE_KEY);
}

// ========== 对局记录（v1.2: 使用 batchStorageManager） ==========

/** 保存一手牌的记录 */
export function saveHandRecord(username: string, record: HandRecord): void {
  batchStorage.saveHandRecord(username, record);
}

/** 获取所有对局记录 */
export function getHandRecords(username: string): HandRecord[] {
  return batchStorage.getHandRecords(username);
}

/** 获取最近 N 手记录 */
export function getRecentHandRecords(username: string, count: number): HandRecord[] {
  return batchStorage.getRecentHandRecords(username, count);
}

/** 清除对局记录 */
export function clearHandRecords(username: string): void {
  batchStorage.clearHandRecords(username);
}

/** 获取历史摘要 */
export function getHandSummary(username: string): HandStats | null {
  return batchStorage.getSummary(username);
}

/** 获取批次列表（格式化信息） */
export function getBatchList(username: string) {
  return batchStorage.getBatchList(username);
}

/** 导出指定批次 */
export function exportBatch(username: string, batchNumber: number): string | null {
  return batchStorage.exportBatch(username, batchNumber);
}

/** 导出所有记录 */
export function exportAllRecords(username: string): string {
  return batchStorage.exportAllRecords(username);
}

/** 迁移旧格式记录 */
export function migrateOldRecords(username: string): boolean {
  return batchStorage.migrateFromOldFormat(username);
}

/** 获取存储信息 */
export function getStorageInfo(username: string) {
  return batchStorage.getStorageInfo(username);
}

/** 清理旧记录，限制最大记录数 */
export function cleanupOldRecords(username: string, maxRecords: number = 1000): number {
  return batchStorage.cleanupOldRecords(username, maxRecords);
}

/** 检查并自动清理存储 */
export function checkAndCleanupStorage(username: string) {
  return batchStorage.checkAndCleanupStorage(username);
}

// ========== 统计计算（委托给 statsCalculator） ==========

/** 计算统计数据 */
export function calculateStats(records: HandRecord[]): HandStats {
  return statsCalculator.calculateStats(records);
}

/** 计算比率指标 */
export function calculateRatios(stats: HandStats): StatsRatios {
  return statsCalculator.calculateRatios(stats);
}
