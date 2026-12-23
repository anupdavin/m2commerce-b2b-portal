import http from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INITIAL_SUPPLIERS, INITIAL_SKUS } from './js/seed.js';

const root = dirname(fileURLToPath(import.meta.url));
const dataFile = resolve(process.env.DATA_FILE || `${root}/data/store.json`);
const port = Number(process.env.PORT || 4174);
const apiKey = process.env.API_KEY || '';
const corsOrigin = process.env.API_CORS_ORIGIN || '';
const base = '/api/v1';
const now = () => new Date().toISOString();

async function load() {
  try { return JSON.parse(await readFile(dataFile, 'utf8')); }
  catch (err) {
    if (err.code !== 'ENOENT') throw err;
    const suppliers = INITIAL_SUPPLIERS.map(s => ({ id:s.id, name:s.name, source:s.channel || 'Direct / Other', location:s.country || s.region || '', status:s.status || 'Review', email:'', website:'', notes:'' }));
    const products = INITIAL_SKUS.map(s => ({ id:s.id, name:s.title, category:s.category || 'General', status:'Active', unit:'unit' }));
    const inventory = Object.fromEntries(products.map(p=>[p.id,{sku:p.id,onHand:0,reserved:0,reorderAt:10,updatedAt:now()}]));
    const initial = { suppliers, products, inventory };
    await save(initial);
    return initial;
  }
}
async function save(data) { await mkdir(dirname(dataFile), {recursive:true}); await writeFile(dataFile, JSON.stringify(data,null,2), {mode:0o600}); }
function json(res, status, body, extra={}) { res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extra}); res.end(JSON.stringify(body)); }
function safeEqual(a,b) { const aa=Buffer.from(a);const bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb); }
async function body(req) { let raw=''; for await(const chunk of req){raw+=chunk;if(raw.length>1_000_000) throw Object.assign(new Error('Body too large'),{status:413});} if(!raw)return {};try{return JSON.parse(raw);}catch{throw Object.assign(new Error('Request body must be valid JSON'),{status:400});} }
function validateText(value,name,max=200){if(typeof value!=='string'||!value.trim()||value.length>max) throw Object.assign(new Error(`${name} is required (max ${max} characters)`),{status:422}); return value.trim();}

const server=http.createServer(async(req,res)=>{
  const origin=req.headers.origin;
  if(origin && corsOrigin && origin===corsOrigin){res.setHeader('access-control-allow-origin',corsOrigin);res.setHeader('vary','Origin');res.setHeader('access-control-allow-headers','authorization,content-type');res.setHeader('access-control-allow-methods','GET,POST,PATCH,OPTIONS');}
  if(req.method==='OPTIONS'){res.writeHead(204);return res.end();}
  const url=new URL(req.url,'http://localhost');
  if(url.pathname===`${base}/health`&&req.method==='GET') return json(res,200,{status:'ok',apiVersion:'v1',authConfigured:Boolean(apiKey)});
  if(url.pathname===`${base}/openapi.json`&&req.method==='GET'){
    try{return json(res,200,JSON.parse(await readFile(resolve(root,'api/openapi.json'),'utf8')));}catch{return json(res,500,{error:'OpenAPI document unavailable'});}
  }
  if(!apiKey) return json(res,503,{error:'API is disabled until API_KEY is configured'});
  const auth=req.headers.authorization||'';
  if(!auth.startsWith('Bearer ')||!safeEqual(auth.slice(7),apiKey)) return json(res,401,{error:'A valid Bearer API key is required'});
  const parts=url.pathname.split('/').filter(Boolean);
  if(parts.length<3||parts[0]!=='api'||parts[1]!=='v1') return json(res,404,{error:'Not found'});
  const collection=parts[2],id=parts[3];
  try{
    const db=await load();
    if(['suppliers','products'].includes(collection)){
      const list=db[collection];
      if(req.method==='GET'&&!id){const q=(url.searchParams.get('q')||'').toLowerCase();const items=q?list.filter(x=>JSON.stringify(x).toLowerCase().includes(q)):list;return json(res,200,{data:items,count:items.length});}
      if(req.method==='GET'&&id){const item=list.find(x=>x.id===id);return item?json(res,200,{data:item}):json(res,404,{error:'Record not found'});}
      if(req.method==='POST'&&!id){const input=await body(req);const item=collection==='suppliers'?{id:input.id?validateText(input.id,'id',80):`SUP-${randomUUID().slice(0,8)}`,name:validateText(input.name,'name'),source:validateText(input.source||'Direct / Other','source',80),location:String(input.location||''),status:String(input.status||'New'),email:String(input.email||''),website:String(input.website||''),notes:String(input.notes||''),createdAt:now() }:{id:input.id?validateText(input.id,'id',80):`SKU-${randomUUID().slice(0,8)}`,name:validateText(input.name,'name'),category:String(input.category||'General'),status:String(input.status||'Active'),unit:String(input.unit||'unit'),createdAt:now()};if(list.some(x=>x.id===item.id))return json(res,409,{error:'id already exists'});list.push(item);if(collection==='products')db.inventory[item.id]={sku:item.id,onHand:0,reserved:0,reorderAt:10,updatedAt:now()};await save(db);return json(res,201,{data:item});}
      if(req.method==='PATCH'&&id){const i=list.findIndex(x=>x.id===id);if(i<0)return json(res,404,{error:'Record not found'});const patch=await body(req);const allowed=collection==='suppliers'?['name','source','location','status','email','website','notes']:['name','category','status','unit'];for(const key of allowed)if(patch[key]!==undefined)list[i][key]=String(patch[key]);list[i].updatedAt=now();await save(db);return json(res,200,{data:list[i]});}
    }
    if(collection==='inventory'){
      if(req.method==='GET'&&!id){return json(res,200,{data:Object.values(db.inventory),count:Object.keys(db.inventory).length});}
      if((req.method==='GET'||req.method==='PATCH')&&id){const record=db.inventory[id];if(!record)return json(res,404,{error:'Inventory record not found'});if(req.method==='GET')return json(res,200,{data:record});const patch=await body(req);for(const k of ['onHand','reserved','reorderAt'])if(patch[k]!==undefined){const v=Number(patch[k]);if(!Number.isInteger(v)||v<0)return json(res,422,{error:`${k} must be a non-negative integer`});record[k]=v;}record.updatedAt=now();await save(db);return json(res,200,{data:record});}
    }
    return json(res,405,{error:'Method or resource not supported'});
  }catch(err){return json(res,err.status||500,{error:err.status?err.message:'Internal server error'});}
});
server.listen(port,'0.0.0.0',()=>console.log(`M2Commerce API listening on port ${server.address().port}; ${apiKey?'API key configured':'API disabled (set API_KEY)'}`));
