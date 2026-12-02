import {trackingCredentials,normalizeTracking,trackingBucket} from '../lib/tracking.mjs';
import {authFailure} from '../lib/auth-errors.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {roles,usernameEmail,loginEmail,ownCasesPath} from '../lib/accounts.mjs';
export function createHandler({fetchImpl=fetch,env=process.env}={}){return async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 const send=(code,data)=>{res.statusCode=code;res.end(JSON.stringify(data));};
 const secure=env.NODE_ENV==='production'||!!env.VERCEL,name=secure?'__Host-escuta_session':'escuta_session';
 const cookie=(token,age)=>res.setHeader('Set-Cookie',`${name}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure?'; Secure':''}`);
 const url=new URL(req.url,'http://localhost'),action=url.searchParams.get('action')||'session';
 if(!['GET','POST'].includes(req.method))return send(405,{error:'Método não permitido.'});
 let body={};
 if(req.method==='POST'){
  let origin;try{origin=new URL(req.headers.origin);}catch{return send(403,{error:'Origem inválida.'});}
  if(origin.host!==req.headers.host||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'Origem inválida.'});
  if(!String(req.headers['content-type']).startsWith('application/json'))return send(415,{error:'Envie JSON.'});
  try{if(req.body){body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(JSON.stringify(body).length>8192)return send(413,{error:'Limite excedido.'});}else{let raw='';for await(const part of req){raw+=part;if(raw.length>8192)return send(413,{error:'Limite excedido.'});}body=JSON.parse(raw);}}catch{return send(400,{error:'Dados inválidos.'});}
  if(!body||typeof body!=='object')return send(400,{error:'Dados inválidos.'});
 }
 if(action==='logout'&&req.method==='POST'){cookie('',0);return send(200,{ok:true});}
 const key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key)return send(503,{error:'Acesso ainda não configurado. Contate o administrador.'});
 const base=env.SUPABASE_URL||'https://njzmvfiipsjfidamxhfq.supabase.co';
 const call=async(path,{method='GET',data,token}={})=>{
  const headers={apikey:key,'Content-Type':'application/json'};
  if(token)headers.Authorization=`Bearer ${token}`;else if(key.startsWith('eyJ'))headers.Authorization=`Bearer ${key}`;
  return fetchImpl(new URL(path,base),{method,headers,body:data?JSON.stringify(data):undefined,redirect:'error',signal:AbortSignal.timeout(10000)});
 };
 const passwordOK=p=>typeof p==='string'&&p.length>=6&&p.length<=128;
 try{
  if(action==='login'&&req.method==='POST'){
   let email;try{email=loginEmail(body.username);}catch{return send(400,{error:'Informe o nome de usuário cadastrado (ex.: administrador). Use de 3 a 40 letras sem acentos, números, ponto, hífen ou sublinhado, sem espaços no meio.'});}
   if(typeof body.password!=='string'||body.password.length>128)return send(400,{error:'Informe a senha.'});
   const response=await call('/auth/v1/token?grant_type=password',{method:'POST',data:{email,password:body.password}});
   if(!response.ok){
    let failure;try{failure=await response.json();}catch{failure={};}
    const result=authFailure(response.status,failure.error_code||failure.code);
    const reference=randomUUID();
    console.error(JSON.stringify({event:'login_provider_failure',reference,category:result.code,upstreamStatus:response.status}));
    return send(result.status,{error:result.error,code:result.code,reference});
   }
   const session=await response.json(),meta=session.user?.app_metadata;
   if(!roles.includes(meta?.role)||meta.disabled||!session.access_token)return send(403,{error:'Acesso não autorizado.'});
   cookie(session.access_token,Math.min(Number(session.expires_in)||3600,3600));return send(200,{ok:true});
  }
  // Acompanhamento por segredo: não consulta sessão nem usa identidade do navegador.
  if(['track','track-message'].includes(action)){
   if(req.method!=='POST')return send(405,{error:'Utilize POST para acompanhar.'});
   const credentials=normalizeTracking(body.protocol,body.key);
   const verification=await call('/rest/v1/rpc/escuta_verify_tracking',{method:'POST',data:{p_bucket:trackingBucket(req,env),p_protocol:credentials.protocol,p_key_hash:createHash('sha256').update(credentials.key).digest('hex')}});
   if(!verification.ok)return send(503,{error:'Proteção do acompanhamento indisponível. Verifique a migração do banco.'});
   const result=await verification.json();
   if(!result.allowed){
    if(result.retry_after>0){res.setHeader('Retry-After',String(result.retry_after));return send(429,{error:`Acesso temporariamente bloqueado. Tente novamente em ${Math.ceil(result.retry_after/60)} minuto(s).`,retryAfter:result.retry_after});}
    return send(404,{error:'Protocolo ou chave inválidos.'});
   }
   const record=result.record;
   if(action==='track-message'){
    if(typeof body.message!=='string'||!body.message.trim()||body.message.length>6000)return send(400,{error:'Escreva uma mensagem de até 6000 caracteres.'});
    const r=await call('/rest/v1/escuta_messages',{method:'POST',data:{case_id:record.id,author_type:'reporter',body:body.message.trim()}});
    if(!r.ok)return send(503,{error:'Não foi possível enviar a mensagem.'});return send(201,{ok:true});
   }
   const messages=await call('/rest/v1/escuta_messages?'+new URLSearchParams({case_id:'eq.'+record.id,select:'author_type,body,created_at',order:'created_at.asc'}));
   if(!messages.ok)return send(503,{error:'Não foi possível carregar as mensagens.'});
   return send(200,{case:{protocol:record.protocol,narrative:record.narrative,status:record.status,created_at:record.created_at},messages:await messages.json()});
  }
  const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
  if(!token)return send(401,{error:'Entre com seu usuário e senha.'});
  const auth=await call('/auth/v1/user',{token});
  if(!auth.ok){cookie('',0);return send(401,{error:'Sessão expirada. Entre novamente.'});}
  const user=await auth.json(),meta=user.app_metadata||{};
  if(!roles.includes(meta.role)||meta.disabled){cookie('',0);return send(403,{error:'Acesso não autorizado.'});}
  if(action==='session'&&req.method==='GET')return send(200,{user:{username:meta.username||'',role:meta.role,mustChangePassword:!!meta.must_change_password}});
  if(action==='password'&&req.method==='POST'){
   if(!passwordOK(body.password))return send(400,{error:'A senha deve ter entre 6 e 128 caracteres.'});
   // Usuário validado pelo Supabase; nunca aceita um ID enviado pelo navegador.
   const changed=await call(`/auth/v1/admin/users/${user.id}`,{method:'PUT',data:{password:body.password,app_metadata:{...meta,must_change_password:false}}});
   if(!changed.ok)return send(502,{error:'Não foi possível alterar a senha.'});
   cookie('',0);return send(200,{ok:true});
  }
  if(meta.must_change_password)return send(403,{error:'Troque a senha temporária antes de continuar.'});
  const manager=['admin','rh','independent'].includes(meta.role);
  if(action==='create-case'&&req.method==='POST'){
   if(meta.role!=='collaborator')return send(403,{error:'O envio de relatos está disponível apenas para colaboradores.'});
   if(typeof body.narrative!=='string'||body.narrative.trim().length<20||body.narrative.length>6000||typeof body.involves_hr!=='boolean')return send(400,{error:'Descreva a situação com 20 a 6000 caracteres.'});
   // A restrição UNIQUE do banco evita colisões mesmo com envios simultâneos.
   for(let attempt=0;attempt<10;attempt++){
    const {protocol,key:trackingKey}=trackingCredentials();
    const r=await call('/rest/v1/escuta_cases',{method:'POST',data:{protocol,tracking_key_hash:createHash('sha256').update(trackingKey).digest('hex'),reporter_id:null,anonymous:true,narrative:body.narrative.trim(),involves_hr:body.involves_hr}});
    if(r.ok)return send(201,{protocol,key:trackingKey});
    let error;try{error=await r.json();}catch{error={};}
    if(r.status!==409||error.code!=='23505')return send(503,{error:'Não foi possível registrar. Verifique a configuração do banco.'});
   }
   return send(503,{error:'Não foi possível gerar um protocolo livre. Tente novamente.'});
  }
  if(action==='cases'&&req.method==='GET'){
   const id=url.searchParams.get('id');let path;try{path=ownCasesPath(user.id,id);}catch{return send(400,{error:'Chamado inválido.'});}
   const result=await call(path);
   if(!result.ok)return send(503,{error:'Consulta indisponível. Verifique a migração do banco.'});
   const rows=await result.json();
   if(id&&!rows.length)return send(404,{error:'Chamado não encontrado.'});
   return send(200,{cases:rows});
  }
  if(action==='admin-cases'&&req.method==='GET'){
   if(!manager)return send(403,{error:'Acesso restrito à gestão.'});
   const page=Math.max(1,Math.min(10000,Number(url.searchParams.get('page'))||1));
   const q=new URLSearchParams({select:'id,protocol,status,severity,involves_hr,created_at,department,tags,archived',order:'created_at.desc',limit:'50',offset:String((page-1)*50)});
   const status=url.searchParams.get('status');
   if(status){if(!['received','triage','investigation','decision','measures','monitoring','closed','redirected'].includes(status))return send(400,{error:'Status inválido.'});q.set('status','eq.'+status);}
   if(meta.role==='rh')q.set('involves_hr','eq.false');
   if(meta.role==='independent')q.set('involves_hr','eq.true');
   const archived=url.searchParams.get('archived')||'false';
   if(!['true','false','all'].includes(archived))return send(400,{error:'Filtro de arquivo inválido.'});
   if(archived!=='all')q.set('archived','eq.'+archived);
   const severity=url.searchParams.get('severity'),department=url.searchParams.get('department'),tag=url.searchParams.get('tag');
   if(severity){if(!['low','medium','high'].includes(severity))return send(400,{error:'Prioridade inválida.'});q.set('severity','eq.'+severity);}
   if(department){if(department.length>80)return send(400,{error:'Setor inválido.'});q.set('department','eq.'+department);}
   if(tag){if(!/^[\p{L}\p{N} _-]{1,30}$/u.test(tag))return send(400,{error:'Tag inválida.'});q.set('tags','cs.{'+tag+'}');}
   const from=url.searchParams.get('from'),to=url.searchParams.get('to');
   for(const date of [from,to])if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))return send(400,{error:'Data inválida.'});
   if(from&&to&&from>to)return send(400,{error:'O início deve ser anterior ao fim.'});
   if(from)q.append('created_at','gte.'+from+'T00:00:00-03:00');
   if(to){const next=new Date(to+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);q.append('created_at','lt.'+next.toISOString().slice(0,10)+'T00:00:00-03:00');}
   const r=await call('/rest/v1/escuta_cases?'+q);if(!r.ok)return send(503,{error:'Não foi possível consultar os chamados. Verifique se a migração de organização foi aplicada.'});
   return send(200,{cases:await r.json(),page});
  }
  if(['case-detail','case-message','case-update'].includes(action)){
   if((action==='case-detail'&&req.method!=='GET')||(action!=='case-detail'&&req.method!=='POST'))return send(405,{error:'Método não permitido.'});
   const id=action==='case-detail'?url.searchParams.get('id'):body.id;
   if(typeof id!=='string'||! /^[0-9a-f-]{36}$/i.test(id))return send(400,{error:'Chamado inválido.'});
   if(action==='case-update'&&!manager)return send(403,{error:'Acesso restrito à gestão dos chamados.'});
   const q=new URLSearchParams({id:'eq.'+id,select:'id,protocol,narrative,status,severity,involves_hr,created_at,department,tags,archived',limit:'1'});
   if(!manager)q.set('reporter_id','eq.'+user.id);
   if(meta.role==='rh')q.set('involves_hr','eq.false');
   if(meta.role==='independent')q.set('involves_hr','eq.true');
   const found=await call('/rest/v1/escuta_cases?'+q);if(!found.ok)return send(503,{error:'Consulta indisponível.'});
   const rows=await found.json();if(!rows.length)return send(404,{error:'Chamado não encontrado.'});
   if(action==='case-detail'){
    const messages=await call('/rest/v1/escuta_messages?'+new URLSearchParams({case_id:'eq.'+id,select:'id,author_type,body,created_at',order:'created_at.asc'}));
    if(!messages.ok)return send(503,{error:'Não foi possível carregar as mensagens.'});
    return send(200,{case:rows[0],messages:await messages.json()});
   }
   if(action==='case-message'){
    if(typeof body.message!=='string'||!body.message.trim()||body.message.length>6000)return send(400,{error:'Escreva uma mensagem de até 6000 caracteres.'});
    const r=await call('/rest/v1/escuta_messages',{method:'POST',data:{case_id:id,author_type:manager?'staff':'reporter',body:body.message.trim()}});
    if(!r.ok)return send(503,{error:'Não foi possível enviar a resposta.'});return send(201,{ok:true});
   }
   if(!['received','triage','investigation','decision','measures','monitoring','closed','redirected'].includes(body.status)||!['low','medium','high'].includes(body.severity))return send(400,{error:'Selecione status e prioridade válidos.'});
   const changes={status:body.status,severity:body.severity};
   if(body.department!==undefined){if(typeof body.department!=='string'||!body.department.trim()||body.department.trim().length>80)return send(400,{error:'Informe um setor de até 80 caracteres.'});changes.department=body.department.trim();}
   if(body.tags!==undefined){if(!Array.isArray(body.tags)||body.tags.length>10||body.tags.some(t=>typeof t!=='string'||!/^[\p{L}\p{N} _-]{1,30}$/u.test(t)))return send(400,{error:'Use até 10 tags de 30 caracteres, com letras, números, espaços, hífen ou sublinhado.'});changes.tags=[...new Set(body.tags)];}
   if(body.archived!==undefined){if(typeof body.archived!=='boolean')return send(400,{error:'Arquivo inválido.'});changes.archived=body.archived;}
   if(rows[0].status==='closed'&&body.status!=='closed'){changes.closed_at=null;changes.monitoring_until=null;}

   if(body.status==='closed'&&rows[0].status!=='closed'){changes.closed_at=new Date().toISOString();changes.monitoring_until=new Date(Date.now()+90*86400000).toISOString();}
   const r=await call('/rest/v1/escuta_cases?id=eq.'+id,{method:'PATCH',data:changes});
   if(!r.ok)return send(503,{error:'Não foi possível atualizar o chamado.'});return send(200,{ok:true});
  }
  // Administrador gerencia usuários e todos os chamados; consultas pessoais continuam isoladas.
  if(['users','create-user','reset-user','disable-user'].includes(action)){
   if(meta.role!=='admin')return send(403,{error:'Apenas administradores podem gerenciar usuários.'});
   if(action==='users'&&req.method==='GET'){
    const page=Math.max(1,Math.min(10000,Number(url.searchParams.get('page'))||1));
    const r=await call(`/auth/v1/admin/users?page=${page}&per_page=50`);if(!r.ok)return send(502,{error:'Não foi possível listar usuários.'});
    const data=await r.json();return send(200,{users:(data.users||[]).filter(u=>roles.includes(u.app_metadata?.role)).map(u=>({id:u.id,username:u.app_metadata.username||u.email,role:u.app_metadata.role,disabled:!!u.app_metadata.disabled})),page});
   }
   if(action==='create-user'&&req.method==='POST'){
    let email;try{email=usernameEmail(body.username);}catch(e){return send(400,{error:e.message});}
    if(!roles.includes(body.role)||!passwordOK(body.password))return send(400,{error:'Escolha um perfil e senha temporária com pelo menos 6 caracteres.'});
    const r=await call('/auth/v1/admin/users',{method:'POST',data:{email,password:body.password,email_confirm:true,app_metadata:{username:body.username,role:body.role,must_change_password:true,disabled:false}}});
    if(!r.ok)return send(409,{error:'Não foi possível criar a conta. Verifique se o usuário já existe e se a senha atende à política.'});return send(201,{ok:true});
   }
   if(['reset-user','disable-user'].includes(action)&&req.method==='POST'){
    if(typeof body.id!=='string'||! /^[0-9a-f-]{36}$/i.test(body.id)||body.id===user.id)return send(400,{error:'Selecione outra conta válida.'});
    if(action==='reset-user'&&!passwordOK(body.password))return send(400,{error:'Use uma senha temporária com pelo menos 6 caracteres.'});
    const lookup=await call(`/auth/v1/admin/users/${body.id}`);if(!lookup.ok)return send(404,{error:'Conta não encontrada.'});const target=await lookup.json();
    if(!roles.includes(target.app_metadata?.role))return send(403,{error:'Conta fora do escopo do portal.'});
    const changes=action==='disable-user'?{ban_duration:'876000h',app_metadata:{...target.app_metadata,disabled:true}}:{password:body.password,app_metadata:{...target.app_metadata,must_change_password:true}};
    const r=await call(`/auth/v1/admin/users/${body.id}`,{method:'PUT',data:changes});if(!r.ok)return send(502,{error:'Não foi possível atualizar a conta.'});return send(200,{ok:true});
   }
  }
  return send(405,{error:'Operação não permitida.'});
 }catch{return send(503,{error:'Serviço indisponível. Tente novamente mais tarde.'});}
};}
export default createHandler();
