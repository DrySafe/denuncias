// Não repassar mensagens brutas do provedor, tokens ou dados da conta ao navegador/log.
export function authFailure(status,code){
 if(code==='email_provider_disabled')return {status:503,code:'AUTH_EMAIL_PROVIDER_DISABLED',error:'O login por senha está desativado no Supabase. O administrador deve ativar o provedor Email em Authentication → Sign In / Providers. O portal continuará usando nome de usuário, sem exigir e-mail pessoal.'};
 if(status===429||['over_request_rate_limit','over_email_send_rate_limit'].includes(code))return {status:429,code:'AUTH_RATE_LIMIT',error:'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.'};
 if(code==='invalid_credentials')return {status:401,code:'AUTH_INVALID_CREDENTIALS',error:'Usuário ou senha incorretos. Confira a senha cadastrada no Supabase; se necessário, solicite uma redefinição ao administrador.'};
 if(code==='email_not_confirmed')return {status:401,code:'AUTH_ACCOUNT_PENDING',error:'Não foi possível autenticar esta conta. Solicite ao administrador que verifique a confirmação do cadastro no Supabase.'};
 if(['captcha_failed','captcha_invalid'].includes(code))return {status:503,code:'AUTH_CAPTCHA_REQUIRED',error:'O serviço exige uma verificação adicional ainda não integrada ao portal. Contate o administrador.'};
 if(status===401||status===403||['bad_jwt','unexpected_audience','validation_failed'].includes(code))return {status:503,code:'AUTH_CONFIGURATION',error:'O serviço de login está com uma configuração inválida. Verifique SUPABASE_URL e a chave secreta nas variáveis de Production da Vercel e refaça o deploy.'};
 return {status:503,code:'AUTH_PROVIDER_UNAVAILABLE',error:'O serviço de autenticação não conseguiu processar o acesso. Contate o administrador com o código deste erro.'};
}
