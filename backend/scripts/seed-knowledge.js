import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/config/clients.js';
const here=path.dirname(fileURLToPath(import.meta.url));
const localSeedDir=path.resolve(here,'../../database/seeds/knowledge');
const containerSeedDir=path.resolve(here,'../database/seeds/knowledge');
const seedDir=await fs.access(localSeedDir).then(()=>localSeedDir).catch(()=>containerSeedDir);
const required=['id','category','title','content','tags','locations','source_type','source_url','verified'];
function chunkContent(content, maxLength=700, overlap=100) {
  const sentences=content.match(/[^。！？.!?]+[。！？.!?]?/gu)||[content];
  const chunks=[]; let current='';
  for(const sentence of sentences){
    if(sentence.length>maxLength){
      if(current.trim()) chunks.push(current.trim()); current='';
      let offset=0;
      while(offset<sentence.length){const end=Math.min(offset+maxLength,sentence.length); chunks.push(sentence.slice(offset,end).trim()); if(end===sentence.length) break; offset=end-overlap;}
      continue;
    }
    if(current.length+sentence.length>maxLength){const carry=current.slice(-overlap); chunks.push(current.trim()); current=carry;}
    current+=sentence;
  }
  if(current.trim()) chunks.push(current.trim());
  return chunks.length?chunks:[content];
}
try {
  const files=(await fs.readdir(seedDir)).filter(name=>name.endsWith('.json')).sort(); let count=0;
  for(const file of files){const rows=JSON.parse(await fs.readFile(path.join(seedDir,file),'utf8')); if(!Array.isArray(rows)) throw new Error(`${file} must contain an array`);
    for(const row of rows){for(const key of required) if(!(key in row)) throw new Error(`${file}: missing ${key}`); if(typeof row.verified!=='boolean') throw new Error(`${file}: verified must be boolean`); if(!Array.isArray(row.tags)||!Array.isArray(row.locations)) throw new Error(`${file}: tags and locations must be arrays`);
      const metadata={tags:row.tags,locations:row.locations,credibility:row.credibility||null,safe_as_fact:row.safe_as_fact??row.verified,source_urls:row.source_urls|| (row.source_url?[row.source_url]:[])};
      await pool.query(`INSERT INTO knowledge_documents(id,category,title,content,metadata,source_type,source_url,verified) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO UPDATE SET category=EXCLUDED.category,title=EXCLUDED.title,content=EXCLUDED.content,metadata=EXCLUDED.metadata,source_type=EXCLUDED.source_type,source_url=EXCLUDED.source_url,verified=EXCLUDED.verified,updated_at=now()`,[row.id,row.category,row.title,row.content,metadata,row.source_type,row.source_url,row.verified]);
      const chunks=chunkContent(row.content);
      for(let i=0;i<chunks.length;i++) await pool.query('INSERT INTO knowledge_chunks(document_id,chunk_index,content,metadata) VALUES($1,$2,$3,$4) ON CONFLICT(document_id,chunk_index) DO UPDATE SET embedding_1024=CASE WHEN knowledge_chunks.content IS DISTINCT FROM EXCLUDED.content THEN NULL ELSE knowledge_chunks.embedding_1024 END,content=EXCLUDED.content,metadata=EXCLUDED.metadata',[row.id,i,chunks[i].trim(),metadata]);
      await pool.query('DELETE FROM knowledge_chunks WHERE document_id=$1 AND chunk_index >= $2',[row.id,chunks.length]); count++;
    }
  }
  console.log(`Seeded ${count} knowledge documents (idempotent).`);
} catch(error){console.error(error.message); process.exitCode=1;} finally {await pool.end();}
