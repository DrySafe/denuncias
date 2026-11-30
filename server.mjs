import accountHandler from './api/account.mjs';
import rhHandler from './api/rh.mjs';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
const files={'/assets/grupo-e-logo.png':'assets/grupo-e-logo.png','/assets/acolhimento.svg':'assets/acolhimento.svg','/':'index.html','/app.js':'app.js','/style.css':'style.css'};
http.createServer(async(req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/api/account')return accountHandler(req,res);if(p==='/api/rh')return rhHandler(req,res);const f=files[p];if(!f){res.writeHead(404);return res.end('Não encontrado');}try{const b=await readFile(new URL(f,import.meta.url));res.writeHead(200,{'Content-Type':f.endsWith('png')?'image/png':f.endsWith('svg')?'image/svg+xml':f.endsWith('css')?'text/css':f.endsWith('js')?'text/javascript':'text/html; charset=utf-8'});res.end(b);}catch{res.writeHead(500);res.end('Erro ao carregar');}}).listen(process.env.PORT||3000,'0.0.0.0');
