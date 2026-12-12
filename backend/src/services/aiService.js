import OpenAI from 'openai';
import { config } from '../config/index.js';
import { GAME_RULES } from '../config/gameRules.js';
import { EVENT_RESOLUTION_INSTRUCTIONS } from '../prompts/eventResolution.prompt.js';
import { CAMPUS_NARRATIVE_INSTRUCTIONS } from '../prompts/campusNarrative.prompt.js';
import { validateEventResolution } from '../validators/aiResponse.validator.js';
let client;
function getClient() {
  if (!config.apiKey) throw Object.assign(new Error('Set API_KEY or OPENAI_API_KEY when AI_ENABLED=true'), { code: 'AI_NOT_CONFIGURED', status: 503 });
  client ||= new OpenAI({ apiKey: config.apiKey, baseURL: config.openAiBaseUrl });
  return client;
}
export const aiService = {
  async generateEvent(context = {}) { return this.generateStory(context); },
  async generateDialogue(context = {}) { return this.generate('請以繁體中文生成一段自然的校園角色對話。', context); },
  async generateStory(context = {}) {
    if (!config.aiEnabled) throw Object.assign(new Error('AI is disabled. Set AI_ENABLED=true to call the configured provider.'), { code: 'AI_DISABLED', status: 503 });
    return this.generate(CAMPUS_NARRATIVE_INSTRUCTIONS, context);
  },
  async evaluateEventDecision(context) {
    if (!config.aiEnabled) throw Object.assign(new Error('AI is disabled. Set AI_ENABLED=true to resolve event choices.'), { code: 'AI_DISABLED', status: 503 });
    const eventType = context.currentEvent?.type || context.event?.type;
    const effectConstraints = context.effectConstraints || {
      perStatLimit: GAME_RULES.aiEffects.perStatLimit,
      totalAbsoluteBudget: eventType === 'ADVANCED' ? GAME_RULES.aiEffects.advancedBudget : GAME_RULES.aiEffects.generalBudget
    };
    let validationErrors = [];
    for (let attempt = 0; attempt <= GAME_RULES.aiEffects.validationRetries; attempt += 1) {
      const response = await getClient().responses.create({
        model: config.llmModel,
        reasoning: { effort: 'low' },
        max_output_tokens: 1000,
        instructions: `${EVENT_RESOLUTION_INSTRUCTIONS}\n\n本次 effectConstraints：${JSON.stringify(effectConstraints)}${validationErrors.length ? `\n上次輸出未通過驗證，請修正：${validationErrors.join('; ')}` : ''}`,
        input: JSON.stringify(context),
        text: { format: { type: 'json_schema', name: 'event_decision', strict: true, schema: {
          type: 'object', additionalProperties: false, required: ['outcome', 'successful', 'effects'], properties: {
            outcome: { type: 'string' }, successful: { type: 'boolean', description: 'Whether the selected action achieved its immediate goal.' }, effects: {
              type: 'object', additionalProperties: false, required: GAME_RULES.coreStats,
              properties: Object.fromEntries(GAME_RULES.coreStats.map((key) => [key, { type: 'integer' }]))
            }
          }
        } } }
      });
      let result;
      try { result = JSON.parse(response.output_text || ''); }
      catch { validationErrors = ['response is not valid JSON']; continue; }
      validationErrors = validateEventResolution(result, { eventType, money: context.stats?.money ?? context.playerState?.money, maxEffect: effectConstraints.perStatLimit });
      if (!validationErrors.length) return result;
    }
    throw Object.assign(new Error(`AI event result failed validation: ${validationErrors.join('; ')}`), { code: 'AI_INVALID_RESPONSE', status: 502 });
  },
  async generate(instruction, context) {
    const response = await getClient().responses.create({
      model: config.llmModel,
      reasoning: { effort: 'low' },
      max_output_tokens: 1400,
      instructions: instruction === CAMPUS_NARRATIVE_INSTRUCTIONS
        ? CAMPUS_NARRATIVE_INSTRUCTIONS
        : `你是大學生模擬器的敘事助手。只生成文字，不修改遊戲狀態。若提供 retrievedContext，僅以它作為校園事實依據；若沒有資料，不要編造校務規定或具體事實。${instruction}`,
      input: JSON.stringify(context)
    });
    const text = response.output_text || response.output
      ?.filter((item) => item.type === 'message')
      .flatMap((item) => item.content || [])
      .filter((item) => item.type === 'output_text')
      .map((item) => item.text)
      .join('') || '';
    if (!text.trim()) throw Object.assign(new Error(`AI returned no visible text (status=${response.status || 'unknown'}).`), { code: 'AI_EMPTY_RESPONSE', status: 502 });
    return {
      text,
      mock: false,
      provider: config.openAiBaseUrl.includes('myai168.com') ? 'MYAI168' : 'OpenAI-compatible',
      model: config.llmModel,
      finishReason: response.incomplete_details?.reason || response.status,
      usage: response.usage || null
    };
  },
  async generateEmbedding(text) {
    return (await this.generateEmbeddings([text]))[0];
  },
  async generateEmbeddings(texts) {
    if (!config.aiEnabled || !config.apiKey) throw Object.assign(new Error('Embedding generation requires AI_ENABLED=true and API_KEY or OPENAI_API_KEY'), { code: 'AI_NOT_CONFIGURED', status: 503 });
    if (config.llmProvider !== 'openai') throw Object.assign(new Error(`Embedding provider not supported: ${config.llmProvider}`), { code: 'PROVIDER_NOT_SUPPORTED' });
    const result = await getClient().embeddings.create({ model: config.embeddingModel, input: texts });
    return result.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
  }
};
