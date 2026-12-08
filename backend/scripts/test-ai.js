import { aiService } from '../src/services/aiService.js';
import { config } from '../src/config/index.js';

try {
  const result = await aiService.generateStory({
    playerState: { energy: 80, happiness: 70 },
    gameTime: { semester: '第一學期', week: 1, day: 1, period: 'Afternoon' },
    location: '政大校園',
    action: '在校園散步',
    rules: '只生成一段簡短繁體中文旁白，不修改狀態。'
  });
  if (result.mock || !result.text) throw new Error('AI returned an empty or mock response.');
  console.log(JSON.stringify({ ok: true, provider: result.provider, model: result.model, usage: result.usage, text: result.text }, null, 2));
} catch (error) {
  console.error(JSON.stringify({
    ok: false,
    aiEnabled: config.aiEnabled,
    apiKeyConfigured: Boolean(config.apiKey),
    baseURL: config.openAiBaseUrl,
    model: config.llmModel,
    status: error.status || null,
    code: error.code || null,
    message: error.message
  }, null, 2));
  process.exitCode = 1;
}
