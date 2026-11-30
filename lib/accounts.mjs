export const roles=['collaborator','rh','independent','admin'];
export function usernameEmail(username){
 if(typeof username!=='string'||! /^[a-z0-9][a-z0-9._-]{2,39}$/.test(username))throw new Error('Use de 3 a 40 caracteres: letras minúsculas, números, ponto, hífen ou sublinhado.');
 return `${username}@users.escuta.invalid`;
}
// Normaliza apenas a entrada de login; criação de nomes permanece estrita.
export function loginEmail(input){
 if(typeof input!=='string')throw new Error('Informe seu usuário.');
 let username=input.trim().toLowerCase();
 const suffix='@users.escuta.invalid';
 if(username.endsWith(suffix))username=username.slice(0,-suffix.length);
 return usernameEmail(username);
}
export function ownCasesPath(userId,id){
 if(!/^[0-9a-f-]{36}$/i.test(userId))throw new Error('Identidade inválida.');
 if(id&&!/^[0-9a-f-]{36}$/i.test(id))throw new Error('Chamado inválido.');
 const q=new URLSearchParams({select:id?'id,protocol,status,created_at,narrative':'id,protocol,status,created_at',reporter_id:`eq.${userId}`,order:'created_at.desc',limit:'100'});
 if(id)q.set('id',`eq.${id}`);
 return '/rest/v1/escuta_cases?'+q;
}
