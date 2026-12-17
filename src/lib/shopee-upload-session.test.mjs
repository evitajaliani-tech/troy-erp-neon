import test from 'node:test';
import assert from 'node:assert/strict';
import {startShopeeUpload} from './shopee-upload-session.mjs';

const file={owner:'test@example.invalid',fileName:'Order.all.20270101_20270131.xlsx',sha:'c'.repeat(64),total:201};

function fakePool({imported=false,fail=false}={}){
 const jobs=[],calls=[];
 let unlock=Promise.resolve();
 return {jobs,calls,async connect(){
  let release;
  return {
   async query(sql,params){
    calls.push(sql.trim().split(/\s+/)[0]);
    if(sql==='BEGIN')return;
    if(sql==='COMMIT'||sql==='ROLLBACK'){release();return;}
    if(sql.includes('pg_advisory_xact_lock')){
     const queue=unlock;
     unlock=new Promise(resolve=>{release=resolve;});
     await queue;
     return;
    }
    if(sql.includes('FROM erp.shopee_id_upload_jobs')){
     assert.match(sql,/FOR UPDATE/);
     const [owner,sha,name,total,manifest]=params;
     return {rows:jobs.filter(j=>j.owner===owner&&j.sha===sha&&j.name===name&&j.total===total&&j.manifest===manifest)};
    }
    if(sql.includes('FROM erp.shopee_id_import_files'))return {rowCount:imported?1:0};
    if(sql.includes('INSERT INTO erp.shopee_id_upload_jobs')){
     if(fail)throw Error('simulated write failure');
     const [owner,name,sha,total,manifest]=params;
     const job={id:String(jobs.length+1),chunk_size:200,owner,name,sha,total,manifest};
     jobs.push(job);return {rows:[job]};
    }
    if(sql.includes('FROM erp.shopee_id_upload_chunks')){
     assert.deepEqual(params.slice(1),[200,201]);
     return {rows:[{chunk_index:0}]};
    }
    assert.fail('Unexpected query');
   },
   release(){calls.push('release');}
  };
 }};
}

test('Concurrent attempts from the same owner share one session',async()=>{
 const pool=fakePool();
 const [a,b]=await Promise.all([startShopeeUpload(pool,file),startShopeeUpload(pool,file)]);
 assert.equal(pool.jobs.length,1);
 assert.equal(pool.jobs[0].manifest,'[]');
 assert.equal(a.jobId,b.jobId);
 assert.deepEqual(a.received,[]);
 assert.deepEqual(b.received,[0]);
 assert.equal(pool.calls.filter(c=>c==='release').length,2);
});
test('A different owner, checksum or period never reuses a session',async()=>{
 const pool=fakePool();
 for(const override of [{},{owner:'other@example.invalid'},{sha:'a'.repeat(64)},{fileName:'Order.all.20270201_20270228.xlsx'}])
  await startShopeeUpload(pool,{...file,...override});
 assert.equal(pool.jobs.length,4);
});
test('Multipart retries preserve ordered parts and the expected row count',async()=>{
 const pool=fakePool();
 const parts=[{name:'part_1',totalRows:200},{name:'part_2',totalRows:1}];
 const first=await startShopeeUpload(pool,{...file,parts});
 const next=await startShopeeUpload(pool,{...file,parts});
 assert.equal(first.jobId,next.jobId);
 assert.equal(next.totalRows,201);
 assert.equal(next.partCount,2);
 assert.deepEqual(next.received,[0]);
 assert.deepEqual(JSON.parse(pool.jobs[0].manifest),parts);
});
test('An imported file never creates another session',async()=>{
 const pool=fakePool({imported:true});
 assert.equal((await startShopeeUpload(pool,file)).alreadyImported,true);
 assert.equal(pool.jobs.length,0);
 assert.deepEqual(pool.calls.slice(-2),['COMMIT','release']);
});
test('A failed start rolls back and releases the connection',async()=>{
 const pool=fakePool({fail:true});
 await assert.rejects(startShopeeUpload(pool,file),/simulated write failure/);
 assert.deepEqual(pool.calls.slice(-2),['ROLLBACK','release']);
});
