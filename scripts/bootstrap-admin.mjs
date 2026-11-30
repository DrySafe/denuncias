import {usernameEmail} from '../lib/accounts.mjs';
// Execute uma única vez com variáveis seguras. Não imprime senha/chave.
try{
 const email=usernameEmail(process.env.ESCUTA_ADMIN_USERNAME);
 const password=process.env.ESCUTA_ADMIN_PASSWORD;
 const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key||!password||password.length<12||password.length>128)throw Error('Configure a chave Supabase, ESCUTA_ADMIN_USERNAME e ESCUTA_ADMIN_PASSWORD (12 a 128 caracteres) nas variáveis seguras.');
 const headers={apikey:key,'Content-Type':'application/json'};if(key.startsWith('eyJ'))headers.Authorization=`Bearer ${key}`;
 const r=await fetch(new URL('/auth/v1/admin/users',process.env.SUPABASE_URL||'https://njzmvfiipsjfidamxhfq.supabase.co'),{method:'POST',headers,body:JSON.stringify({email,password,email_confirm:true,app_metadata:{username:process.env.ESCUTA_ADMIN_USERNAME,role:'admin',must_change_password:true,disabled:false}}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error(`Não foi possível criar o administrador (HTTP ${r.status}); nenhuma conta existente foi alterada.`);
 console.log('Administrador criado. Entre com o usuário escolhido e troque a senha temporária. Remova as variáveis ESCUTA_ADMIN_* após configurar.');
}catch(e){console.error(e.message);process.exitCode=1;}
