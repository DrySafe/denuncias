const demoCases=[['GE-2026-0142','Economize · Aracaju','Assédio moral','Alta','Em apuração'],['GE-2026-0141','Hiper Economize','Discriminação','Média','Em triagem'],['GE-2026-0140','E-Transportes','Conduta inadequada','Média','Em apuração'],['GE-2026-0139','Embala Center','Outros','Baixa','Monitoramento']];
export function createHandler({fetchImpl=fetch,env=process.env}={}) {
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Type','application/json; charset=utf-8');
  const send=(status,data)=>{res.statusCode=status;res.end(JSON.stringify(data));};
  const secure=env.NODE_ENV==='production'||Boolean(env.VERCEL);
  const cookieName=secure?'__Host-escuta_session':'escuta_session';
  const cookie=(value,age)=>res.setHeader('Set-Cookie',`${cookieName}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${secure?'; Secure':''}`);
  const url=new URL(req.url,'http://localhost'); const action=url.searchParams.get('action')||'session';
  if(!['GET','POST'].includes(req.method))return send(405,{error:'Método não permitido.'});
  if(req.method==='POST'){
   const origin=req.headers.origin;
   if(!origin||new URL(origin).host!==req.headers.host||req.headers['sec-fetch-site']==='cross-site')return send(403,{error:'Origem não permitida.'});
   if(!String(req.headers['content-type']).startsWith('application/json'))return send(415,{error:'Envie JSON.'});
  }
  if(action==='logout'&&req.method==='POST'){cookie('',0);return send(200,{ok:true});}
  const key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY;
  if(!key)return send(503,{error:'Acesso do RH ainda não configurado. Contate o administrador.'});
  const base=env.SUPABASE_URL||'https://njzmvfiipsjfidamxhfq.supabase.co';
  const auth=async(path,options={})=>fetchImpl(new URL(path,base),{...options,headers:{apikey:key,...options.headers},redirect:'error',signal:AbortSignal.timeout(10000)});
  // app_metadata é controlado somente pelo administrador, nunca pelo cadastro público.
  const allowed=user=>user?.app_metadata?.role==='rh'&&!user.app_metadata.disabled&&!user.app_metadata.must_change_password;
  try{
   if(action==='login')return send(405,{error:'Utilize o login por usuário.'});
   if(action!=='session'||req.method!=='GET')return send(405,{error:'Método não permitido.'});
   const token=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);
   if(!token)return send(401,{error:'Entre para acessar a área do RH.'});
   const response=await auth('/auth/v1/user',{headers:{Authorization:`Bearer ${token}`}});
   if(!response.ok){cookie('',0);return send(401,{error:'Sessão expirada. Entre novamente.'});}
   const user=await response.json();
   if(!allowed(user)){cookie('',0);return send(403,{error:'Usuário sem permissão de RH.'});}
   return send(200,{cases:demoCases});
  }catch{return send(503,{error:'Não foi possível conectar ao serviço de autenticação. Tente novamente mais tarde.'});}
 };
}
export default createHandler();
