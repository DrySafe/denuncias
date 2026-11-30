import {createSupabase} from '../lib/supabase.mjs';
try {await createSupabase().checkDatabase();console.log('Supabase acessível; tabela escuta_cases disponível. Nenhum relato foi lido.');}
catch(error){console.error(error.message);process.exitCode=1;}
