import { moistureAlert } from './moisture-alert.js';

const range = { dry: 35, wet: 80 };
const allOn = { notifyDry: true, notifyWet: true };

describe('moistureAlert', () => {
  it('적정 → 건조로 바뀌면 건조 경보 (현재 값과 기준을 문장에 넣음)', () => {
    expect(moistureAlert('OK', 'DRY', 22, range, allOn)).toEqual({
      tone: 'DRY',
      title: '수분이 건조 기준 아래로 내려갔어요',
      body: '현재 22%로 건조 기준(35%)보다 낮아요. 오늘 안에 흙 상태를 직접 확인해 주세요.',
    });
  });

  it('적정 → 과습으로 바뀌면 과습 경보', () => {
    const alert = moistureAlert('OK', 'WET', 94, range, allOn);
    expect(alert?.tone).toBe('WET');
    expect(alert?.body).toContain('현재 94%로 과습 기준(80%)을 넘었어요');
  });

  it('첫 측정값이 기준을 벗어나도 경보, 건조 ↔ 과습으로 바뀌어도 경보', () => {
    expect(moistureAlert(null, 'DRY', 10, range, allOn)?.tone).toBe('DRY');
    expect(moistureAlert('DRY', 'WET', 90, range, allOn)?.tone).toBe('WET');
  });

  it('같은 상태가 이어지거나 적정이면 만들지 않음', () => {
    expect(moistureAlert('DRY', 'DRY', 20, range, allOn)).toBeNull();
    expect(moistureAlert('DRY', 'OK', 50, range, allOn)).toBeNull();
    expect(moistureAlert(null, 'OK', 50, range, allOn)).toBeNull();
  });

  it('알림 설정에서 끈 종류는 만들지 않음', () => {
    expect(moistureAlert('OK', 'DRY', 20, range, { notifyDry: false, notifyWet: true })).toBeNull();
    expect(moistureAlert('OK', 'WET', 90, range, { notifyDry: true, notifyWet: false })).toBeNull();
    expect(moistureAlert('OK', 'WET', 90, range, { notifyDry: false, notifyWet: true })?.tone).toBe('WET');
  });
});
