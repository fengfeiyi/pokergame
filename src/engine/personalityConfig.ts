/**
 * 6 种 AI 性格的参数配置表（数据驱动）
 *
 * 所有概率值范围 [0, 1]。
 * 各模块通过 personalityConfig[personality] 查表，代码不做 switch。
 */
import { AIPersonality } from '../types/poker';

/** 性格参数配置 */
export interface PersonalityConfig {
  /** 中文名称 */
  name: string;
  /** 松紧度：0=极紧，1=极松 */
  looseness: number;
  /** 激进度：0=被动，1=极激进 */
  aggression: number;
  /** 诈唬频率基准 [0,1] */
  bluffFrequency: number;
  /** 慢打概率 [0,1] */
  slowPlayProbability: number;
  /** 跟注阈值（手牌强度需达到此值才跟注） */
  callThreshold: number;
  /** 加注阈值（手牌强度需达到此值才加注） */
  raiseThreshold: number;
  /** 位置敏感度：0=无视位置，1=极度依赖位置 */
  positionSensitivity: number;
  /** 抗倾斜能力：0=易受情绪影响，1=极其冷静 */
  tiltResistance: number;
}

/** 6 种性格的完整配置表 */
export const personalityConfig: Record<AIPersonality, PersonalityConfig> = {
  'tight-aggressive': {
    name: '紧凶',
    looseness: 0.55,
    aggression: 0.7,
    bluffFrequency: 0.25,
    slowPlayProbability: 0.25,
    callThreshold: 0.35,
    raiseThreshold: 0.5,
    positionSensitivity: 0.6,
    tiltResistance: 0.7,
  },
  'loose-aggressive': {
    name: '松凶',
    looseness: 0.85,
    aggression: 0.85,
    bluffFrequency: 0.45,
    slowPlayProbability: 0.15,
    callThreshold: 0.22,
    raiseThreshold: 0.35,
    positionSensitivity: 0.5,
    tiltResistance: 0.4,
  },
  'tight-passive': {
    name: '紧弱',
    looseness: 0.5,
    aggression: 0.2,
    bluffFrequency: 0.1,
    slowPlayProbability: 0.3,
    callThreshold: 0.4,
    raiseThreshold: 0.65,
    positionSensitivity: 0.4,
    tiltResistance: 0.5,
  },
  'tricky': {
    name: '诡诈',
    looseness: 0.75,
    aggression: 0.6,
    bluffFrequency: 0.4,
    slowPlayProbability: 0.5,
    callThreshold: 0.3,
    raiseThreshold: 0.45,
    positionSensitivity: 0.7,
    tiltResistance: 0.6,
  },
  'calling-station': {
    name: '跟注站',
    looseness: 0.95,
    aggression: 0.1,
    bluffFrequency: 0.05,
    slowPlayProbability: 0.15,
    callThreshold: 0.15,
    raiseThreshold: 0.75,
    positionSensitivity: 0.15,
    tiltResistance: 0.3,
  },
  'maniac': {
    name: '疯子',
    looseness: 0.98,
    aggression: 0.95,
    bluffFrequency: 0.55,
    slowPlayProbability: 0.05,
    callThreshold: 0.1,
    raiseThreshold: 0.2,
    positionSensitivity: 0.2,
    tiltResistance: 0.15,
  },
};

/** 获取性格配置，带默认值容错 */
export function getPersonalityConfig(personality: AIPersonality): PersonalityConfig {
  return personalityConfig[personality] || personalityConfig['tight-aggressive'];
}
