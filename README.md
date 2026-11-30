# Grupo E · Canal de Escuta

Protótipo navegável responsivo, sem backend ou persistência. Não recebe denúncias reais. Casos, protocolos e respostas são demonstrações. O painel do RH exige login e permissão administrativa, mesmo nesta demonstração.

## Executar

Node.js 22 ou superior. Sem dependências de instalação.

```sh
npm run dev
```

Servidor na porta 3000, ou na variável PORT. `npm run check` verifica a sintaxe.

## Fluxos

- Início: identidade vinho, creme e amarelo, formas com profundidade em CSS e movimento reduzido respeitado.
- Registrar: anonimato/identificação fictícia, unidade, relato, indicação de conflito com RH, revisão e conclusão simulada.
- Acompanhar: DEMO-2026 / ESCUTA, histórico e resposta simulada.
- RH: busca, filtro e detalhes de quatro casos fictícios.

As fontes são carregadas do Google Fonts, com fallback local. Nenhum texto de formulário é enviado ou persistido. Recarregar a página perde o estado.

## Antes de produção

Implementar backend, banco e armazenamento privado; autenticação multifator; autorização por caso no servidor; rota independente de conflitos; chaves de acompanhamento seguras; notificações; prazos e calendários; auditoria; verificação de anexos; retenção e backups. Definir responsável independente e substituto. Revisar acessibilidade, privacidade e segurança. O protótipo não implementa esses controles.

## Supabase (integração preparada, ainda não ativada)

Projeto: `https://njzmvfiipsjfidamxhfq.supabase.co`.

1. Revisar e executar `supabase/migrations/202611300001_escuta.sql` no SQL Editor do projeto. A migração é transacional, não remove tabelas existentes e falha se os nomes já existirem. A execução ainda não foi realizada por este projeto.
2. Configurar `SUPABASE_SECRET_KEY` (ou a chave legada `SUPABASE_SERVICE_ROLE_KEY`) somente nas variáveis seguras do servidor. Para desenvolvimento local, `.env` é ignorado pelo Git; consultar `.env.example`.
3. Executar `npm run db:check`. O comando verifica a tabela sem retornar registros e não imprime credenciais.

RLS está habilitado sem políticas públicas e privilégios `anon`/`authenticated` revogados nas novas tabelas. A chave administrativa contorna RLS: não pode ser exposta ao navegador. Antes de ativar dados reais, implementar e testar endpoints com autenticação/autorização por caso, separação de conflitos, hash de chave de acompanhamento e limites contra abuso. O formulário e o painel permanecem demonstrativos; não estão conectados ao banco.

## Vercel

Importar este repositório com Root Directory na raiz, Framework Preset **Other**, Build Command `npm run build` e Output Directory `dist`. O `vercel.json` registra esses valores. O build copia somente HTML, CSS e JavaScript público; arquivos `.env`, bibliotecas administrativas e migrações não entram na publicação. O `server.mjs` é apenas o servidor de desenvolvimento local. Não selecionar `app.js` como entrada de uma função Node: esse arquivo é código de navegador.

Após atualizar o GitHub, refazer o deploy do último commit. Esta publicação continua sendo do protótipo; existe uma função de autenticação, mas nenhum endpoint de denúncias reais. Credenciais do ambiente Codex não são automaticamente transferidas à Vercel. Futuras funções deverão receber a chave nas variáveis seguras da Vercel, sem prefixo público.

No ambiente gerenciado, liberar o hostname `njzmvfiipsjfidamxhfq.supabase.co` e vincular a chave a esse destino HTTPS. `supabase.com` é outro domínio e não cobre a API do projeto. A verificação usa o proxy do ambiente com Node 24.

## Elementos visuais

`assets/grupo-e-logo.png`: símbolo oficial obtido do site de referência do Grupo E (`/images/Logo-PNG.png`). `assets/acolhimento.svg`: ilustração vetorial original de abraço, mãos e conversa com gradientes e sombras para efeito de volume; não é um modelo 3D interativo. Ambos são incluídos no build estático, sem dependência de hotlink.

## Login obrigatório do RH

A área `#rh` agora exige e-mail e senha via Supabase Auth. A função Vercel `api/rh.mjs` valida o token com `/auth/v1/user` e exige `app_metadata.role = "rh"` antes de retornar os casos demonstrativos. Um usuário cadastrado sem essa permissão não acessa o painel. Os casos não são mais incluídos no JavaScript público. Sessão em cookie HttpOnly, SameSite=Strict e Secure na produção, com duração máxima de uma hora; sem persistir senha ou token no localStorage. Não há cadastro público ou senha padrão.

Configuração necessária na Vercel:
- `SUPABASE_URL=https://njzmvfiipsjfidamxhfq.supabase.co`
- `SUPABASE_SECRET_KEY` (ou `SUPABASE_SERVICE_ROLE_KEY`), apenas no servidor.
- Criar o usuário autorizado no Supabase Authentication e atribuir `app_metadata.role` com valor `rh` por ferramenta administrativa. Não usar `user_metadata`: esse campo pode ser alterado pelo próprio usuário. Não atribuir essa permissão a todos os cadastros.
- Manter limites de tentativas do Supabase Auth configurados. MFA e permissões por caso continuam pendentes antes de ativar dados reais.

O endpoint fecha o acesso se a configuração não existir. Logout apaga o cookie deste navegador; tokens eventualmente copiados permanecem sujeitos à validade e às políticas do Supabase. O painel ainda contém apenas demonstrações. A conexão real de contas precisa ser validada com um usuário autorizado após configuração no ambiente de deploy. Executar `npm test` para os testes de autorização com respostas simuladas do Supabase.
