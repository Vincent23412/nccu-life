import 'dotenv/config';
export const config = {
  port: Number(process.env.PORT || 3000), databaseUrl: process.env.DATABASE_URL,
  redisUrl: process.env.REDIS_URL, aiEnabled: process.env.AI_ENABLED === 'true',
  llmProvider: process.env.LLM_PROVIDER || 'openai', llmModel: process.env.LLM_MODEL || 'gpt-4o-mini',
  embeddingModel: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
  embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS || 1536),
  apiKey: process.env.API_KEY || process.env.OPENAI_API_KEY || '',
  openAiBaseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1'
};
