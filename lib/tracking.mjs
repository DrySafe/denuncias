import {createHmac,randomInt} from 'node:crypto';
export function trackingCredentials(now=new Date()){
 const year=new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'America/Sao_Paulo'}).format(now);
 const alphabet='abcdefghijklmnopqrstuvwxyz0123456789';
 return {protocol:'grupoe'+String(randomInt(100000)).padStart(5,'0'),key:year+'grupoe'+Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('')};
}
export function normalizeTracking(protocol,key){
 const p=typeof protocol==='string'?protocol.trim():'';const k=typeof key==='string'?key.trim():'';
 if(/^grupoe\d{5}$/i.test(p)&&/^\d{4}grupoe[a-z0-9]{5}$/i.test(k))return {protocol:p.toLowerCase(),key:k.toLowerCase()};
 if(/^GE-[0-9a-f-]{36}$/.test(p)&&/^[A-Za-z0-9_-]{43}$/.test(k))return {protocol:p,key:k};
 // Formatos inválidos também entram no contador, sem consultar outro relato.
 return {protocol:'',key:''};
}
export function trackingBucket(req,env){
 // Em produção Vercel, usar somente o cabeçalho de IP fornecido pela plataforma.
 // Fora da Vercel não confiar em cabeçalhos enviados pelo navegador.
 const ip=env.VERCEL?String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||'unknown').split(',')[0].trim():String(req.socket?.remoteAddress||'local');
 const secret=env.TRACKING_RATE_SECRET||env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY;
 return createHmac('sha256',secret).update('tracking-ip:'+ip).digest('hex');
}
