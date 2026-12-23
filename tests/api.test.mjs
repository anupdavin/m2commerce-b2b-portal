import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let child, base, temp;
const key='test-api-key-0123456789';

test('API server auth and inventory workflow', async (t) => {
  temp=await mkdtemp(join(tmpdir(),'m2c-api-'));
  child=spawn(process.execPath,['server.mjs'],{cwd:process.cwd(),env:{...process.env,API_KEY:key,PORT:'0',DATA_FILE:join(temp,'store.json')}});
  let output='';
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',chunk=>{output+=chunk;const match=output.match(/listening on port (\d+)/);if(match)base=`http://127.0.0.1:${match[1]}`;});
  child.stderr.on('data',chunk=>{output+=chunk;});
  for(let i=0;i<60&&!base;i++) await new Promise(r=>setTimeout(r,100));
  assert.ok(base,`server failed to start: ${output}`);
  t.after(async()=>{child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));await rm(temp,{recursive:true,force:true});});

  const health=await fetch(`${base}/api/v1/health`);
  assert.equal(health.status,200);assert.equal((await health.json()).authConfigured,true);
  assert.equal((await fetch(`${base}/api/v1/products`)).status,401);
  const headers={'authorization':`Bearer ${key}`,'content-type':'application/json'};
  const created=await fetch(`${base}/api/v1/products`,{method:'POST',headers,body:JSON.stringify({id:'TEST-01',name:'Test product'})});
  assert.equal(created.status,201);
  const stock=await fetch(`${base}/api/v1/inventory/TEST-01`,{headers});
  assert.equal((await stock.json()).data.onHand,0);
  const updated=await fetch(`${base}/api/v1/inventory/TEST-01`,{method:'PATCH',headers,body:JSON.stringify({onHand:12,reserved:2,reorderAt:4})});
  assert.equal(updated.status,200);assert.equal((await updated.json()).data.onHand,12);
  const invalid=await fetch(`${base}/api/v1/inventory/TEST-01`,{method:'PATCH',headers,body:JSON.stringify({reserved:-1})});
  assert.equal(invalid.status,422);
});
