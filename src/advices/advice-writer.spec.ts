import Anthropic from '@anthropic-ai/sdk';
import type { ConfigService } from '@nestjs/config';
import type { AdviceDraft } from './advice-rules.js';
import { AdviceWriter, buildAdvicePrompt, cleanAdviceText, DEFAULT_ADVICE_MODEL, type AdviceContext } from './advice-writer.js';

const draft: AdviceDraft = {
  tone: 'DRY',
  moisture: 22,
  text: '수분이 건조 기준보다 낮아요. 흙 겉면이 말랐다면 화분 밑으로 물이 빠질 만큼 충분히 주세요.',
  basis: '받은 시점 수분 22% · 건조 기준 35% · 최근 6시간 동안 4%p 하락',
};
const ctx: AdviceContext = { plantType: '바질', soil: '허브용 상토', dryThreshold: 35, wetThreshold: 80, draft };

/** ConfigService 대신: 필요한 키만 */
const config = (values: Record<string, string> = {}) => ({ get: (key: string) => values[key] }) as unknown as ConfigService;

/** 가짜 Claude 클라이언트: create가 돌려줄 응답(또는 던질 오류)을 정함 */
function fakeClient(result: (() => unknown) | Error) {
  const create = vi.fn(async () => {
    if (result instanceof Error) throw result;
    return result();
  });
  return { client: { beta: { messages: { create } } } as unknown as Anthropic, create };
}
const reply = (text: string, stop_reason = 'end_turn') => () => ({ stop_reason, content: [{ type: 'text', text }] });

describe('buildAdvicePrompt', () => {
  it('측정값·기준·작물·흙과 규칙 기반 초안을 담고, 개인 정보는 담지 않음', () => {
    const prompt = buildAdvicePrompt(ctx);
    expect(prompt).toContain('작물: 바질');
    expect(prompt).toContain('흙: 허브용 상토');
    expect(prompt).toContain('건조 35% 미만, 과습 80% 초과');
    expect(prompt).toContain('상태: 건조');
    expect(prompt).toContain(draft.basis);
  });

  it('작물·흙이 없으면 미지정, 기준 0~100이면 아직 안 정했다고 알림', () => {
    const prompt = buildAdvicePrompt({ ...ctx, plantType: null, soil: null, dryThreshold: 0, wetThreshold: 100 });
    expect(prompt).toContain('작물: 미지정');
    expect(prompt).toContain('아직 기준을 정하지 않음');
  });
});

describe('cleanAdviceText', () => {
  it('앞뒤 공백·따옴표를 지우고 줄바꿈을 한 칸으로', () => {
    expect(cleanAdviceText('  "흙이 말랐어요.\n오늘 물을 주세요."  ')).toBe('흙이 말랐어요. 오늘 물을 주세요.');
  });
  it('비었거나 200자를 넘으면 null', () => {
    expect(cleanAdviceText('   ')).toBeNull();
    expect(cleanAdviceText('가'.repeat(201))).toBeNull();
  });
});

describe('AdviceWriter', () => {
  it('ANTHROPIC_API_KEY가 없으면 Claude를 부르지 않고 규칙 기반 문장', async () => {
    const writer = new AdviceWriter(config());
    expect(await writer.write(ctx)).toEqual({ text: draft.text, source: 'rule' });
  });

  it('Claude가 쓴 문장을 저장. 기본 모델·낮은 effort·거절 시 서버 대체 모델 설정으로 요청', async () => {
    const { client, create } = fakeClient(reply('바질 흙이 마르고 있어요. 오늘 저녁에 물을 듬뿍 주세요.'));
    const writer = new AdviceWriter(config(), client);
    expect(await writer.write(ctx)).toEqual({ text: '바질 흙이 마르고 있어요. 오늘 저녁에 물을 듬뿍 주세요.', source: 'llm' });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        model: DEFAULT_ADVICE_MODEL,
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      }),
    );
  });

  it('ADVICE_MODEL로 모델을 바꿀 수 있음', async () => {
    const { client, create } = fakeClient(reply('물을 주세요.'));
    await new AdviceWriter(config({ ADVICE_MODEL: 'claude-haiku-5-5' }), client).write(ctx);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ model: 'claude-haiku-5-5' }));
  });

  it('거절(refusal)·잘림(max_tokens)·너무 긴 문장이면 규칙 기반 문장', async () => {
    for (const result of [reply('', 'refusal'), reply('물을', 'max_tokens'), reply('가'.repeat(300))]) {
      const { client } = fakeClient(result);
      expect(await new AdviceWriter(config(), client).write(ctx)).toEqual({ text: draft.text, source: 'rule' });
    }
  });

  it('API 오류·연결 실패에도 예외 없이 규칙 기반 문장', async () => {
    const errors = [
      new Anthropic.RateLimitError(429, undefined, 'rate limited', new Headers()),
      new Anthropic.APIConnectionTimeoutError(),
      new Error('network down'),
    ];
    for (const err of errors) {
      const { client } = fakeClient(err);
      expect(await new AdviceWriter(config(), client).write(ctx)).toEqual({ text: draft.text, source: 'rule' });
    }
  });
});
