/** Acesso administrativo exclusivo do servidor. Não importar no navegador. */
export function createSupabase({url=process.env.SUPABASE_URL||'https://njzmvfiipsjfidamxhfq.supabase.co',key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,fetchImpl=fetch}={}) {
  if(!key) throw new Error('Configure SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY no servidor.');
  const base=new URL(url);
  if(base.protocol!=='https:') throw new Error('Supabase exige HTTPS.');
  return {
    async checkDatabase(){
      const headers={apikey:key};
      // Chaves secretas modernas não são JWTs; apenas a chave legada usa Bearer.
      if(key.startsWith('eyJ')) headers.Authorization=`Bearer ${key}`;
      const response=await fetchImpl(new URL('/rest/v1/escuta_cases?select=id&limit=0',base),{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!response.ok) throw new Error(`Supabase retornou HTTP ${response.status}. Verifique credencial, permissões e migração.`);
      return {connected:true};
    }
  };
}
