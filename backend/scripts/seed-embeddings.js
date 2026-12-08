import { pool } from '../src/config/clients.js';
import { config } from '../src/config/index.js';
import { aiService } from '../src/services/aiService.js';
if(config.embeddingDimensions!==1536){console.error('Database uses vector(1536); update database schema and HNSW index before changing EMBEDDING_DIMENSIONS.');process.exitCode=1;}
else if(!config.aiEnabled || !config.apiKey){console.error('Set AI_ENABLED=true and API_KEY (or OPENAI_API_KEY) to generate real embeddings. No placeholder vectors are written.');process.exitCode=1;}
else try {
  const {rows}=await pool.query('SELECT id,content FROM knowledge_chunks WHERE embedding IS NULL ORDER BY document_id,chunk_index');
  for(const row of rows){const vector=await aiService.generateEmbedding(row.content); if(vector.length!==1536) throw new Error(`Expected 1536 dimensions, received ${vector.length}`); await pool.query('UPDATE knowledge_chunks SET embedding=$1::vector WHERE id=$2',[`[${vector.join(',')}]`,row.id]); console.log(`Embedded chunk ${row.id}`);}
  console.log(`Generated ${rows.length} embeddings.`);
} catch(error){console.error(error.message);process.exitCode=1;} finally {await pool.end();}
