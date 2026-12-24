export const isMock = process.env.MOCK_LLM === '1';

export const config = {
  port: Number(process.env.API_PORT ?? 8787),
  /** Loopback only. Set API_HOST=0.0.0.0 to expose on the network (anyone reaching it can spend your key's quota). */
  host: process.env.API_HOST ?? '127.0.0.1',
  apiKey: process.env.OPENROUTER_API_KEY,
  /** Fixed grader so scores are comparable across models (and no model grades itself). */
  graderModel: process.env.GRADER_MODEL ?? 'nvidia/nemotron-3.5-super-vl:free',
  requestTimeoutMs: 90_000,
  probeIntervalMs: 10 * 60_000,
  recheckIntervalMs: 2 * 60_000,
  mockSlowDelayMs: Number(process.env.MOCK_SLOW_DELAY_MS ?? 4000),
};
