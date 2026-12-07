import OpenAI from 'openai';
import { config } from '../config/index.js';
let client;
function getClient() {
  if (!config.apiKey) throw Object.assign(new Error('OPENAI_API_KEY is required when AI_ENABLED=true'), { code: 'AI_NOT_CONFIGURED' });
  client ||= new OpenAI({ apiKey: config.apiKey });
  return client;
}
export const aiService = {
  async generateEvent(context = {}) { return this.generateStory(context); },
  async generateDialogue(context = {}) { return this.generate('請以繁體中文生成一段自然的校園角色對話。', context); },
  async generateStory(context = {}) {
    if (!config.aiEnabled) return { text: '午後的木柵雲層漸厚，你望著課表，思考接下來要如何安排今天。', mock: true };
    return this.generate('請以繁體中文生成一段簡短、具政大校園氛圍的互動劇情，不要改動任何遊戲數值。', context);
  },
  async generate(instruction, context) {
    const response = await getClient().chat.completions.create({ model: config.llmModel, messages: [{ role: 'system', content: `你是大學生模擬器的敘事助手。只生成文字，不修改遊戲狀態。${instruction}` }, { role: 'user', content: JSON.stringify({ playerState: context.playerState, gameTime: context.gameTime, location: context.location, action: context.action, retrievedContext: context.retrievedContext, rules: context.rules }) }] });
    return { text: response.choices[0]?.message?.content || '', mock: false };
  },
  async generateEmbedding(text) {
    if (!config.aiEnabled || !config.apiKey) throw Object.assign(new Error('Embedding generation requires AI_ENABLED=true and OPENAI_API_KEY'), { code: 'AI_NOT_CONFIGURED' });
    if (config.llmProvider !== 'openai') throw Object.assign(new Error(`Embedding provider not supported: ${config.llmProvider}`), { code: 'PROVIDER_NOT_SUPPORTED' });
    const result = await getClient().embeddings.create({ model: config.embeddingModel, input: text, dimensions: config.embeddingDimensions });
    return result.data[0].embedding;
  }
};
