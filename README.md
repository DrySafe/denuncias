# Grupo E · Canal de Escuta

Portal em homologação. Use apenas dados fictícios até concluir a apuração, notificações, anexos, MFA e revisão operacional. O envio exige uma conta ativa, mas os novos relatos são gravados sem vínculo com ela. Acompanhamento e mensagens usam protocolo e chave privada, sem login. Administradores consultam todos os chamados, respondem, classificam e gerenciam contas.

## Desenvolvimento e Vercel

Node 24. `npm run dev`, porta 3000 (ou PORT). `npm run check`, `npm test` e `npm run build`. Na Vercel: Framework Other, raiz do repositório, build `npm run build`, saída `dist`. As funções `api/*.mjs` executam exclusivamente no servidor. O build estático contém apenas arquivos públicos e assets.

Configure no servidor/Vercel `SUPABASE_URL=https://njzmvfiipsjfidamxhfq.supabase.co` e `SUPABASE_SECRET_KEY` (ou a chave legada `SUPABASE_SERVICE_ROLE_KEY`). Nunca coloque chaves no frontend. No Codex, o destino permitido deve incluir `njzmvfiipsjfidamxhfq.supabase.co`. `npm run db:check` verifica a tabela sem ler relatos.

## Migrações obrigatórias

No SQL Editor do Supabase, execute em ordem, uma única vez:
1. `supabase/migrations/202611300001_escuta.sql` — tabelas iniciais (não repetir se já existem).
2. `supabase/migrations/202611300002_case_ownership.sql` — propriedade de chamados, índice e política de isolamento.

As migrações não atribuem registros antigos a usuários. Não inferir propriedade pelo nome ou e-mail. A estrutura necessária (reporter_id, anonymous e tracking_key_hash) foi verificada no projeto Supabase com consulta sem registros, HTTP 200. Esta versão não exige nova migração. Os vínculos de chamados identificados anteriores são preservados.

## Primeiro administrador, sem e-mail pessoal

Opção automatizada: configure temporariamente `ESCUTA_ADMIN_USERNAME` (ex.: `administrador`) e `ESCUTA_ADMIN_PASSWORD` nas variáveis seguras do ambiente. Execute `npm run admin:create` com a chave do Supabase disponível. O comando cria uma nova conta administrativa e não altera contas existentes. Remova essas duas variáveis depois. A senha deve ter 6 a 128 caracteres e ser trocada no primeiro acesso.

Opção pelo painel Supabase:
1. Em Authentication → Users, crie uma conta confirmada usando `administrador@users.escuta.invalid` e uma senha temporária forte. Esse endereço é um identificador interno; não envie e-mails de convite ou recuperação a ele.
2. No SQL Editor, execute, ajustando o usuário escolhido nos dois campos:

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || '{"username":"administrador","role":"admin","must_change_password":true,"disabled":false}'::jsonb
where email = 'administrador@users.escuta.invalid'
returning id;
```

3. Entre no portal com `administrador` e a senha temporária. Troque a senha, entre novamente e escolha **Gerenciar usuários**.

O endereço interno deve corresponder exatamente ao nome de usuário + `@users.escuta.invalid`. Contas antigas baseadas em e-mail real precisam de migração administrativa explícita; o login antigo por e-mail foi desativado. Não existe cadastro público nem senha padrão. Não use user_metadata para conceder permissões.

## Contas e autorização

- Usuários: 3 a 40 caracteres minúsculos (letras, números, ponto, hífen, sublinhado).
- Perfis: collaborator, rh, independent, admin.
- Administrador cria contas, redefine senha temporária e desativa outras contas. Não pode desativar ou redefinir a própria conta por esses atalhos. A própria senha tem tela separada.
- O perfil admin gerencia contas e todos os chamados. A tela administrativa possui paginação, filtro por andamento, detalhes, prioridade e respostas. Outros perfis não recebem essa permissão.
- Novos relatos são criados com anonymous=true e reporter_id=null, ignorando identificadores enviados pelo cliente. O login serve apenas para autorizar o envio. Não há gravação de evento ou identidade do autor ao enviar. Detalhes por ID exigem administrador ou propriedade de um registro identificado anterior.
- Senhas temporárias bloqueiam outras operações até a troca. Contas desativadas são bloqueadas pelo servidor, inclusive com cookie antigo.
- Cookies HttpOnly, SameSite=Strict e Secure em produção, sem token no localStorage. Tokens de sessão não retornam ao JavaScript do navegador. A sessão dura até uma hora, sem renovação automática.
- RLS permanece habilitado; anon/authenticated não têm acesso direto às tabelas. As consultas pelo servidor usam chave administrativa e verificações por operação: gestão somente admin, registros identificados anteriores por propriedade e novos relatos por protocolo + hash da chave. A política adicional reforça o isolamento se futuramente forem concedidos privilégios de leitura.
- RH possui ainda um painel separado com casos fictícios. O acesso de investigadores a casos reais por atribuição e declaração de conflito não está implementado. Chamados com conflito ficam registrados, mas não são automaticamente notificados ou distribuídos.
- Relatos novos não aparecem em uma lista por colaborador. O protocolo e a chave são exibidos após o envio; perder a chave impede recuperar pela conta. A chave tem 256 bits aleatórios, é retornada uma vez e somente seu SHA-256 fica no banco.
- Consulta e mensagens do denunciante usam POST, com protocolo e chave no corpo, nunca na URL. O frontend omite cookies nessas operações, não persiste a chave em localStorage e limpa a consulta ao sair da tela. O servidor não consulta a sessão para essas duas operações.
- Quem possui protocolo e chave consegue ler e responder ao relato. Não compartilhar. A interface distingue mensagens do administrador e denunciante; o cliente não escolhe o autor.
- Não há promessa de ausência de todos os logs: Supabase Auth, hospedagem, rede e dispositivos podem registrar autenticação, IP e horários. O código não registra identidade, conteúdo ou chave no envio/acompanhamento. A narrativa pode identificar a pessoa; alertar para evitar dados pessoais se desejar preservar a identidade.

## Validação e limites

Testes com respostas simuladas verificam envio autenticado sem associação à conta, hash da chave, rejeição de acesso indevido, mensagens por chave, gestão administrativa, sessões e gerenciamento de usuários. O navegador foi exercitado com API simulada: login, envio, exibição das credenciais, acompanhamento, chave errada, respostas e administração. A estrutura do Supabase foi verificada sem ler relatos; a gravação com contas reais no deploy ainda precisa de homologação. Apuração independente por atribuição, notificações, anexos e MFA permanecem pendentes. A sinalização de conflito é visível ao administrador, mas ainda não impede um administrador envolvido de acessar um caso; o encaminhamento independente precisa ser feito pela operação.

Logout apaga o cookie local; tokens copiados permanecem sujeitos à validade do Supabase. Desativação e exigência de troca são verificadas a cada requisição do portal. Administradores das credenciais do Supabase têm poderes sobre banco/contas e devem ser restritos a pessoal autorizado. Mantenha os limites de tentativas do Supabase Auth habilitados.

## Design

Símbolo oficial obtido do site do Grupo E em `/images/Logo-PNG.png`. Ilustração original em SVG com volumes de abraço, mãos e conversa, animação suave e suporte a movimento reduzido. Assets são incluídos no build, sem hotlink.

No login, maiúsculas e espaços nas extremidades são normalizados. Também é aceito o identificador interno completo (ex.: `administrador@users.escuta.invalid`). A criação de usuários continua exigindo nomes minúsculos. E-mails de outros domínios não são aliases. A senha não é normalizada. Após mudanças de versão, confirme o commit de produção na Vercel; HTML e app.js devem ser revalidados pelo navegador.

### Login: provedor obrigatório

No Supabase, Authentication → Sign In / Providers (ou Providers) → Email: habilitar **Enable Email provider**. Login por username usa um identificador interno de e-mail com senha; desabilitar o provedor Email também desativa esse login. Isso não exige e-mail pessoal. O cadastro público pode e deve continuar desativado: contas são criadas pelo administrador com email_confirm=true. Não desativar verificações de segurança para resolver o problema. Erro `AUTH_EMAIL_PROVIDER_DISABLED` identifica esta configuração. Não é necessário mudar senhas para corrigir esse erro.

Erros de login exibem código e referência no portal. Logs do servidor registram somente categoria, status e referência, sem senha, token ou dados brutos do provedor. Na DevTools, consultar Network → Fetch/XHR → account?action=login → Response; não compartilhar Payload, cookies ou cabeçalhos de autenticação.

A senha mínima do portal é de 6 caracteres (máximo 128). Mantenha a política de senha do Supabase Auth com mínimo de 6 para que o provedor aceite o mesmo limite; a configuração do provedor é independente do código do portal.
