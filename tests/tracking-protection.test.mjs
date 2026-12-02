import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';import {trackingCredentials,normalizeTracking,trackingBucket} from '../lib/tracking.mjs';import {createHandler} from '../api/account.mjs';
test('short identifiers follow format, normalize uppercase and retain legacy support',()=>{for(let i=0;i<100;i++){const c=trackingCredentials(new Date('2027-01-01T01:00:00Z'));assert.match(c.protocol,/^grupoe\d{5}$/);assert.match(c.key,/^2026grupoe[a-z0-9]{5}$/);assert.deepEqual(normalizeTracking(' '+c.protocol.toUpperCase(),c.key.toUpperCase()+' '),c);}const p='GE-11111111-1111-4111-8111-111111111111';assert.deepEqual(normalizeTracking(p,'A'.repeat(43)),{protocol:p,key:'A'.repeat(43)});});
test('tracking bucket omits account and protocol and ignores spoofed headers in local server',()=>{const env={SUPABASE_SECRET_KEY:'test'};const bucket=trackingBucket({headers:{'x-forwarded-for':'attacker'},socket:{remoteAddress:'127.0.0.1'}},env);assert.match(bucket,/^[a-f0-9]{64}$/);assert.equal(bucket,trackingBucket({headers:{cookie:'some-user','x-forwarded-for':'changed'},socket:{remoteAddress:'127.0.0.1'}},env));});
test('database enforces progressive shared limits, recovery, expiry and permissions',async()=>{
 const db=new PGlite();try{
 await db.exec('create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select null::uuid $$;');
 for(const migration of ['202611300001_escuta.sql','202611300002_case_ownership.sql','202612020002_tracking_protection.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+migration,import.meta.url),'utf8'));
 await db.query('insert into public.escuta_cases(protocol,tracking_key_hash,narrative,anonymous) values($1,$2,$3,true)',['grupoe12345','a'.repeat(64),'Relato fictício para teste de banco.']);
 const bucket='1'.repeat(64),wrong='b'.repeat(64);const verify=async(b=bucket,hash=wrong)=> (await db.query('select public.escuta_verify_tracking($1,$2,$3) as result',[b,'grupoe12345',hash])).rows[0].result;
 for(const seconds of [300,600,1800,3600,3600]){
  assert.deepEqual(await verify(),{allowed:false,retry_after:0});assert.deepEqual(await verify(),{allowed:false,retry_after:0});
  const blocked=await verify();assert.equal(blocked.retry_after,seconds);
  const correctButBlocked=await verify(bucket,'a'.repeat(64));assert.equal(correctButBlocked.allowed,false);assert.ok(correctButBlocked.retry_after>0);
  await db.query("update public.escuta_tracking_limits set blocked_until=now()-interval '1 second' where bucket=$1",[bucket]);
 }
 // Acesso correto zera erros consecutivos, mas preserva o nível durante a janela.
 const ok=await verify(bucket,'a'.repeat(64));assert.equal(ok.allowed,true);assert.equal(ok.record.protocol,'grupoe12345');assert.equal(ok.record.tracking_key_hash,undefined);
 let row=(await db.query('select * from public.escuta_tracking_limits where bucket=$1',[bucket])).rows[0];assert.equal(row.stage,4);assert.equal(row.failures,0);
 await db.query("update public.escuta_tracking_limits set expires_at=now()-interval '1 second',blocked_until=now()+interval '1 hour' where bucket=$1",[bucket]);
 assert.equal((await verify()).retry_after,0);await verify();assert.equal((await verify()).retry_after,300);
 const concurrent=await Promise.all(Array.from({length:12},()=>verify('2'.repeat(64))));assert.equal(concurrent.filter(x=>x.retry_after===0).length,2);row=(await db.query('select * from public.escuta_tracking_limits where bucket=$1',['2'.repeat(64)])).rows[0];assert.equal(row.stage,1);
 // Aplicável a formatos antigos: protocolo continua preservado, sem reemitir chave.
 await db.query("update public.escuta_cases set protocol=$1 where protocol='grupoe12345'",['GE-11111111-1111-4111-8111-111111111111']);
 const legacy=(await db.query('select public.escuta_verify_tracking($1,$2,$3) as result',['3'.repeat(64),'GE-11111111-1111-4111-8111-111111111111','a'.repeat(64)])).rows[0].result;assert.equal(legacy.allowed,true);
 await db.exec('set role authenticated');await assert.rejects(()=>verify(),/permission denied/);await db.exec('reset role');
 }finally{await db.close();}
});
test('API provides Retry-After, rejects failed protection and retries protocol collision',async()=>{
 const base={method:'POST',url:'/api/account?action=track',headers:{host:'portal.test',origin:'https://portal.test','content-type':'application/json'},body:{protocol:'grupoe12345',key:'2026grupoeabc12'}};
 for(const available of [true,false]){const handler=createHandler({env:{SUPABASE_SECRET_KEY:'fake'},fetchImpl:async()=>({ok:available,json:async()=>({allowed:false,retry_after:600})})});const res={headers:{},setHeader(k,v){this.headers[k]=v;},end(v){this.data=JSON.parse(v);}};await handler(base,res);assert.equal(res.statusCode,available?429:503);if(available){assert.equal(res.headers['Retry-After'],'600');assert.equal(res.data.retryAfter,600);}}
 let inserts=0;const handler=createHandler({env:{SUPABASE_SECRET_KEY:'fake'},fetchImpl:async(url)=>url.pathname==='/auth/v1/user'?{ok:true,json:async()=>({id:'id',app_metadata:{role:'collaborator'}})}:{ok:++inserts===2,status:409,json:async()=>({code:'23505'})}});const res={setHeader(){},end(v){this.data=JSON.parse(v);}};await handler({...base,url:'/api/account?action=create-case',headers:{...base.headers,cookie:'escuta_session=token'},body:{narrative:'Relato fictício para testar colisão de protocolo.',involves_hr:false}},res);assert.equal(res.statusCode,201);assert.equal(inserts,2);assert.match(res.data.protocol,/^grupoe\d{5}$/);
});
