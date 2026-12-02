import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createHandler} from '../api/account.mjs';
function fixture(){
 const cases=[],messages=[],writes=[],requests=[];
 const users={alice:{id:'11111111-1111-4111-8111-111111111111',app_metadata:{role:'collaborator'}},bob:{id:'22222222-2222-4222-8222-222222222222',app_metadata:{role:'collaborator'}},admin:{id:'33333333-3333-4333-8333-333333333333',app_metadata:{role:'admin'}}};
 const handler=createHandler({env:{SUPABASE_SECRET_KEY:'fake'},fetchImpl:async(url,o)=>{
  requests.push({url,o});const json=async()=>{
   if(url.pathname==='/auth/v1/user')return users[o.headers.Authorization.slice(7)];
   if(url.pathname==='/rest/v1/rpc/escuta_verify_tracking'){const data=JSON.parse(o.body);const record=cases.find(c=>c.protocol===data.p_protocol&&c.tracking_key_hash===data.p_key_hash&&c.anonymous);return record?{allowed:true,record}:{allowed:false,retry_after:0};}
   const table=url.pathname.split('/').at(-1),rows=table==='escuta_cases'?cases:messages;
   if(o.method==='POST'){const data=JSON.parse(o.body);writes.push({table,data});rows.push({id:'44444444-4444-4444-8444-444444444444',status:'received',archived:false,department:'Não classificado',tags:[],...data});return {};}
   const filtered=rows.filter(row=>[...url.searchParams].every(([k,v])=>!v.startsWith('eq.')||String(row[k])===v.slice(3)));
   if(o.method==='PATCH'){for(const row of filtered)Object.assign(row,JSON.parse(o.body));return {};}
   return filtered;
  };const data=await json();return {ok:true,json:async()=>data};
 }});
 async function invoke(action,body,who='alice'){
  const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(s){this.data=JSON.parse(s);}};
  await handler({url:'/api/account?action='+action,method:body?'POST':'GET',headers:{host:'portal.test',origin:'https://portal.test','content-type':'application/json',cookie:who?'escuta_session='+who:''},body},res);return res;
 }
 return {cases,messages,writes,requests,invoke};
}
test('anonymous creation requires active session; data has no account association',async()=>{
 const f=fixture();const body={narrative:'Relato fictício sem identificação pessoal.',involves_hr:false,reporter_id:'forged',username:'alice',email:'alice@example.test',actor_id:'forged'};
 assert.equal((await f.invoke('create-case',body,null)).statusCode,401);
 const r=await f.invoke('create-case',body);assert.equal(r.statusCode,201);assert.equal(r.data.key.length,15);
 const stored=f.cases[0];assert.equal(stored.reporter_id,null);assert.equal(stored.anonymous,true);assert.equal(stored.tracking_key_hash,createHash('sha256').update(r.data.key).digest('hex'));
 assert.equal(JSON.stringify(f.writes).includes('alice'),false);assert.equal(JSON.stringify(f.writes).includes(r.data.key),false);
 assert.deepEqual((await f.invoke('cases')).data.cases,[]);assert.deepEqual((await f.invoke('cases',undefined,'bob')).data.cases,[]);
});
test('protocol and private key allow tracking without login; wrong key and missing record fail alike',async()=>{
 const f=fixture();const {data:credentials}=await f.invoke('create-case',{narrative:'Um relato fictício para acompanhar depois.',involves_hr:true});
 const before=f.requests.filter(x=>x.url.pathname==='/auth/v1/user').length;
 const tracked=await f.invoke('track',credentials,null);assert.equal(tracked.statusCode,200);assert.equal(tracked.data.case.protocol,credentials.protocol);
 assert.equal(JSON.stringify(tracked.data).includes('tracking_key_hash'),false);assert.equal(tracked.headers['Cache-Control'],'no-store');
 const wrong=await f.invoke('track',{...credentials,key:'x'.repeat(43)},null);assert.equal(wrong.statusCode,404);
 const absent=await f.invoke('track',{...credentials,protocol:'GE-99999999-9999-4999-8999-999999999999'},null);assert.equal(absent.statusCode,404);assert.deepEqual(absent.data,wrong.data);
 assert.equal(f.requests.filter(x=>x.url.pathname==='/auth/v1/user').length,before);
});
test('admin manages cases and replies; reporter replies using private key, others cannot access by ID',async()=>{
 const f=fixture();const {data:credentials}=await f.invoke('create-case',{narrative:'Relato fictício para testar comunicação.',involves_hr:true});const id=f.cases[0].id;
 assert.equal((await f.invoke('admin-cases')).statusCode,403);
 assert.equal((await f.invoke('case-detail&id='+id,undefined,'bob')).statusCode,404);
 assert.equal((await f.invoke('case-detail&id='+id)).statusCode,404); // Even the submitting account is not linked.
 const all=await f.invoke('admin-cases',undefined,'admin');assert.equal(all.statusCode,200);assert.equal(all.data.cases.length,1);
 assert.equal((await f.invoke('case-message',{id,message:'Mensagem forjada'},'bob')).statusCode,404);
 assert.equal((await f.invoke('case-update',{id,status:'closed',severity:'high'})).statusCode,403);
 assert.equal((await f.invoke('case-update',{id,status:'triage',severity:'high'},'admin')).statusCode,200);
 assert.equal(f.cases[0].status,'triage');
 assert.equal((await f.invoke('case-message',{id,message:'Pode informar a data?'},'admin')).statusCode,201);
 assert.equal((await f.invoke('track-message',{...credentials,message:'Foi na semana passada.',author_type:'staff'},null)).statusCode,201);
 const r=await f.invoke('track',credentials,null);assert.deepEqual(r.data.messages.map(m=>m.author_type),['staff','reporter']);
 assert.equal((await f.invoke('track-message',{...credentials,key:'z'.repeat(43),message:'tentativa'},null)).statusCode,404);
 assert.equal(f.messages.length,2);
});
