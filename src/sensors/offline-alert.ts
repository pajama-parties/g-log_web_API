/** 2시간 넘게 값이 없으면 오프라인 (기획서 2장, pots/pot-view.ts·advices와 같은 기준) */
export const OFFLINE_AFTER_MS = 2 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export interface OfflineAlert {
  tone: 'OFFLINE';
  title: string;
  body: string;
}

/** 마지막 수신 시각: 센서가 값을 보낸 시각, 없으면 마지막 측정 시각 (화분 목록의 '오프라인' 판정과 같음) */
export function lastSeenOf(device: { lastSeenAt: Date | null }, plant: { lastMeasuredAt: Date | null }): Date | null {
  return device.lastSeenAt ?? plant.lastMeasuredAt;
}

export function isOffline(lastSeen: Date, now: Date): boolean {
  return now.getTime() - lastSeen.getTime() > OFFLINE_AFTER_MS;
}

/**
 * 오프라인 알림을 만들지 판단.
 * - 측정값을 한 번도 받지 않은 화분('수집 대기')은 만들지 않음
 * - 이번에 끊긴 뒤(마지막 수신 이후)에 이미 오프라인 알림을 만들었으면 다시 만들지 않음 → 끊길 때마다 한 번
 * - 사용자가 오프라인 알림을 끄면 만들지 않음
 */
export function offlineAlert(
  lastSeen: Date | null,
  lastAlertAt: Date | null,
  now: Date,
  notifyOffline: boolean,
): OfflineAlert | null {
  if (!lastSeen || !isOffline(lastSeen, now) || !notifyOffline) return null;
  if (lastAlertAt && lastAlertAt.getTime() >= lastSeen.getTime()) return null;
  const hours = Math.floor((now.getTime() - lastSeen.getTime()) / HOUR_MS);
  return {
    tone: 'OFFLINE',
    title: '센서 신호가 끊겼어요',
    body: `${hours}시간 넘게 측정값이 오지 않았어요. 센서 전원과 2.4GHz 와이파이 연결을 확인해 주세요.`,
  };
}
