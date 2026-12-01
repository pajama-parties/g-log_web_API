import type { MoistureStatus } from '../database/schema/enums.js';

/** 알림 받기 설정 중 경보에 해당하는 값 (user_profiles.notify_dry / notify_wet) */
export interface AlertSettings {
  notifyDry: boolean;
  notifyWet: boolean;
}

export interface MoistureAlert {
  tone: 'DRY' | 'WET';
  title: string;
  body: string;
}

/**
 * 새 측정값으로 경보 알림을 만들지 판단.
 * - 적정(또는 첫 측정) → 건조·과습으로 바뀔 때, 건조 ↔ 과습으로 바뀔 때만 만듦
 * - 계속 같은 상태면 다시 만들지 않음 (한 시간마다 같은 알림이 쌓이지 않게)
 * - 사용자가 그 종류의 알림을 끄면 만들지 않음
 */
export function moistureAlert(
  previous: MoistureStatus | null,
  current: MoistureStatus,
  moisture: number,
  range: { dry: number; wet: number },
  settings: AlertSettings,
): MoistureAlert | null {
  if (current === 'OK' || current === previous) return null;
  if (current === 'DRY') {
    if (!settings.notifyDry) return null;
    return {
      tone: 'DRY',
      title: '수분이 건조 기준 아래로 내려갔어요',
      body: `현재 ${moisture}%로 건조 기준(${range.dry}%)보다 낮아요. 오늘 안에 흙 상태를 직접 확인해 주세요.`,
    };
  }
  if (!settings.notifyWet) return null;
  return {
    tone: 'WET',
    title: '수분이 과습 기준을 넘었어요',
    body: `현재 ${moisture}%로 과습 기준(${range.wet}%)을 넘었어요. 배수 구멍이 막히지 않았는지 확인하고 물주기를 미뤄 주세요.`,
  };
}
