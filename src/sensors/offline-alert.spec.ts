import { isOffline, lastSeenOf, offlineAlert } from './offline-alert.js';

const H = 60 * 60 * 1000;
const now = new Date('2026-12-01T12:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);

describe('isOffline', () => {
  it('2시간을 넘기면 오프라인, 딱 2시간까지는 아직 연결', () => {
    expect(isOffline(ago(2 * H), now)).toBe(false);
    expect(isOffline(ago(2 * H + 1000), now)).toBe(true);
  });
});

describe('lastSeenOf', () => {
  it('센서 수신 시각이 없으면 마지막 측정 시각', () => {
    const measured = ago(H);
    expect(lastSeenOf({ lastSeenAt: null }, { lastMeasuredAt: measured })).toBe(measured);
    expect(lastSeenOf({ lastSeenAt: ago(0) }, { lastMeasuredAt: measured })).not.toBe(measured);
  });
});

describe('offlineAlert', () => {
  it('끊긴 지 3시간이면 경과 시간을 넣은 오프라인 알림', () => {
    expect(offlineAlert(ago(3 * H + 5 * 60 * 1000), null, now, true)).toEqual({
      tone: 'OFFLINE',
      title: '센서 신호가 끊겼어요',
      body: '3시간 넘게 측정값이 오지 않았어요. 센서 전원과 2.4GHz 와이파이 연결을 확인해 주세요.',
    });
  });

  it('아직 2시간이 안 됐거나, 측정값을 받은 적이 없으면 만들지 않음', () => {
    expect(offlineAlert(ago(H), null, now, true)).toBeNull();
    expect(offlineAlert(null, null, now, true)).toBeNull();
  });

  it('이번 끊김에 이미 알림을 만들었으면 다시 만들지 않음', () => {
    expect(offlineAlert(ago(5 * H), ago(2 * H), now, true)).toBeNull();
  });

  it('다시 연결됐다가 또 끊기면 새로 만듦 (지난 알림이 마지막 수신보다 이전)', () => {
    expect(offlineAlert(ago(3 * H), ago(10 * H), now, true)?.tone).toBe('OFFLINE');
  });

  it('오프라인 알림을 끄면 만들지 않음', () => {
    expect(offlineAlert(ago(3 * H), null, now, false)).toBeNull();
  });
});
