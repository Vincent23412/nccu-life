import { connectClients, pool, redis } from '../src/config/clients.js';
import { config } from '../src/config/index.js';
import { aiService } from '../src/services/aiService.js';

const batchSize = 32;

if (config.embeddingDimensions !== 1024) {
  console.error('MYAI168 Voyage embeddings use vector(1024); set EMBEDDING_DIMENSIONS=1024.');
  process.exitCode = 1;
} else if (!config.aiEnabled || !config.apiKey) {
  console.error('Set AI_ENABLED=true and API_KEY (or OPENAI_API_KEY) to generate real embeddings. No placeholder vectors are written.');
  process.exitCode = 1;
} else {
  await connectClients();
  const { rows } = await pool.query('SELECT id,content FROM knowledge_chunks WHERE embedding_1024 IS NULL ORDER BY document_id,chunk_index');
  for (let offset = 0; offset < rows.length; offset += batchSize) {
    const batch = rows.slice(offset, offset + batchSize);
    const vectors = await aiService.generateEmbeddings(batch.map((row) => row.content));
    if (vectors.length !== batch.length || vectors.some((vector) => vector.length !== 1024)) {
      throw new Error('Embedding response count or dimensions did not match the requested batch.');
    }
    for (let i = 0; i < batch.length; i += 1) {
      await pool.query('UPDATE knowledge_chunks SET embedding_1024=$1::vector WHERE id=$2', [`[${vectors[i].join(',')}]`, batch[i].id]);
    }
    console.log(`Embedded ${Math.min(offset + batch.length, rows.length)} of ${rows.length} chunks.`);
  }
  console.log(`Generated ${rows.length} embeddings.`);
  await redis.quit();
  await pool.end();
}
