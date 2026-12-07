import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/config/clients.js';
const here=path.dirname(fileURLToPath(import.meta.url));
const seedDir=path.resolve(here,'../../database/seeds/knowledge');
const required=['id','category','title','content','tags','locations','source_type','source_url','verified'];
try {
  const files=(await fs.readdir(seedDir)).filter(name=>name.endsWith('.json')).sort(); let count=0;
  for(const file of files){const rows=JSON.parse(await fs.readFile(path.join(seedDir,file),'utf8')); if(!Array.isArray(rows)) throw new Error(`${file} must contain an array`);
    for(const row of rows){for(const key of required) if(!(key in row)) throw new Error(`${file}: missing ${key}`); if(typeof row.verified!=='boolean') throw new Error(`${file}: verified must be boolean`);
      const metadata={tags:row.tags,locations:row.locations};
      await pool.query(`INSERT INTO knowledge_documents(id,category,title,content,metadata,source_type,source_url,verified) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET category=EXCLUDED.category,title=EXCLUDED.title,content=EXCLUDED.content,metadata=EXCLUDED.metadata,source_type=EXCLUDED.source_type,source_url=EXCLUDED.source_url,verified=EXCLUDED.verified,updated_at=now()`,[row.id,row.category,row.title,row.content,metadata,row.source_type,row.source_url,row.verified]);
      const chunks=row.content.match(/.{1,700}(?:\s|$)/gu)||[row.content];
      for(let i=0;i<chunks.length;i++) await pool.query('INSERT INTO knowledge_chunks(document_id,chunk_index,content,metadata) VALUES($1,$2,$3,$4) ON CONFLICT(document_id,chunk_index) DO UPDATE SET content=EXCLUDED.content,metadata=EXCLUDED.metadata',[row.id,i,chunks[i].trim(),metadata]);
      await pool.query('DELETE FROM knowledge_chunks WHERE document_id=$1 AND chunk_index >= $2',[row.id,chunks.length]); count++;
    }
  }
  console.log(`Seeded ${count} knowledge documents (idempotent).`);
} catch(error){console.error(error.message); process.exitCode=1;} finally {await pool.end();}
