# Grupo E · Canal de Escuta

Portal em homologação. Use apenas dados fictícios até concluir a apuração, notificações, anexos, MFA e revisão operacional. O envio exige uma conta ativa com perfil collaborator, mas os novos relatos são gravados sem vínculo com ela. Acompanhamento e mensagens usam protocolo e chave privada, sem login. Administradores consultam todos os chamados, respondem, classificam e gerenciam contas. RH e responsável independente usam a mesma central, com o acesso limitado por conflito.

## Desenvolvimento e Vercel

Node 24. `npm run dev`, porta 3000 (ou PORT). `npm run check`, `npm test` e `npm run build`. Na Vercel: Framework Other, raiz do repositório, build `npm run build`, saída `dist`. As funções `api/*.mjs` executam exclusivamente no servidor. O build estático contém apenas arquivos públicos e assets.

Configure no servidor/Vercel `SUPABASE_URL=https://njzmvfiipsjfidamxhfq.supabase.co` e `SUPABASE_SECRET_KEY` (ou a chave legada `SUPABASE_SERVICE_ROLE_KEY`). Nunca coloque chaves no frontend. No Codex, o destino permitido deve incluir `njzmvfiipsjfidamxhfq.supabase.co`. `npm run db:check` verifica a tabela sem ler relatos.

## Migrações obrigatórias

No SQL Editor do Supabase, execute em ordem, uma única vez:
1. `supabase/migrations/202611300001_escuta.sql` — tabelas iniciais (não repetir se já existem).
2. `supabase/migrations/202611300002_case_ownership.sql` — propriedade de chamados, índice e política de isolamento.

As migrações não atribuem registros antigos a usuários. Não inferir propriedade pelo nome ou e-mail. A estrutura necessária (reporter_id, anonymous e tracking_key_hash) foi verificada no projeto Supabase com consulta sem registros, HTTP 200. A versão da central de gestão inclui também `202612020001_case_management.sql`, com department, tags e archived. Esses campos foram adicionados pelo usuário e validados no Supabase; não é necessário repetir o SQL neste projeto. Em instalações novas, aplicar todas as migrações em ordem. Os vínculos de chamados identificados anteriores são preservados.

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
- O perfil admin gerencia contas e todos os chamados. RH gerencia casos sem envolvimento do RH; independent gerencia apenas os que sinalizam esse envolvimento. Os filtros de conflito são aplicados no servidor tanto na fila quanto nos detalhes, respostas e atualizações. Colaborador não acessa a central. Contas admin/rh/independent não possuem opção de registrar relato e o servidor também recusa o envio desses perfis.
- Novos relatos são criados com anonymous=true e reporter_id=null, ignorando identificadores enviados pelo cliente. O login serve apenas para autorizar o envio. Não há gravação de evento ou identidade do autor ao enviar. Detalhes por ID exigem administrador ou propriedade de um registro identificado anterior.
- Senhas temporárias bloqueiam outras operações até a troca. Contas desativadas são bloqueadas pelo servidor, inclusive com cookie antigo.
- Cookies HttpOnly, SameSite=Strict e Secure em produção, sem token no localStorage. Tokens de sessão não retornam ao JavaScript do navegador. A sessão dura até uma hora, sem renovação automática.
- RLS permanece habilitado; anon/authenticated não têm acesso direto às tabelas. As consultas pelo servidor usam chave administrativa e verificações por operação: gestão somente admin, registros identificados anteriores por propriedade e novos relatos por protocolo + hash da chave. A política adicional reforça o isolamento se futuramente forem concedidos privilégios de leitura.
- RH usa a central de dados reais; o painel demonstrativo foi retirado da navegação. A declaração de conflito por membro e as atribuições individuais ainda precisam ser implementadas. O encaminhamento por notificação continua pendente; a separação por involves_hr já é aplicada nas consultas.
- Relatos novos não aparecem em uma lista por colaborador. O protocolo e a chave são exibidos após o envio; perder a chave impede recuperar pela conta. A chave é retornada uma vez e somente seu SHA-256 fica no banco; o formato atual e o bloqueio de tentativas estão descritos abaixo.
- Consulta e mensagens do denunciante usam POST, com protocolo e chave no corpo, nunca na URL. O frontend omite cookies nessas operações, não persiste a chave em localStorage e limpa a consulta ao sair da tela. O servidor não consulta a sessão para essas duas operações.
- Quem possui protocolo e chave consegue ler e responder ao relato. Não compartilhar. A interface distingue mensagens do administrador e denunciante; o cliente não escolhe o autor.
- Não há promessa de ausência de todos os logs: Supabase Auth, hospedagem, rede e dispositivos podem registrar autenticação, IP e horários. O código não registra identidade, conteúdo ou chave no envio/acompanhamento. A narrativa pode identificar a pessoa; alertar para evitar dados pessoais se desejar preservar a identidade.

## Validação e limites

Testes com respostas simuladas verificam envio autenticado sem associação à conta, hash da chave, rejeição de acesso indevido, mensagens por chave, gestão administrativa, sessões e gerenciamento de usuários. O navegador foi exercitado com API simulada: login, envio, exibição das credenciais, acompanhamento, chave errada, respostas e administração. A estrutura do Supabase foi verificada sem ler relatos; a gravação com contas reais no deploy ainda precisa de homologação. Apuração independente por atribuição, notificações, anexos e MFA permanecem pendentes. A sinalização de conflito é visível ao administrador; o administrador continua tendo acesso global conforme requisito. A restrição individual de um administrador envolvido ainda exige tratamento operacional.

Logout apaga o cookie local; tokens copiados permanecem sujeitos à validade do Supabase. Desativação e exigência de troca são verificadas a cada requisição do portal. Administradores das credenciais do Supabase têm poderes sobre banco/contas e devem ser restritos a pessoal autorizado. Mantenha os limites de tentativas do Supabase Auth habilitados.

## Design

Símbolo oficial obtido do site do Grupo E em `/images/Logo-PNG.png`. Ilustração original em SVG com volumes de abraço, mãos e conversa, animação suave e suporte a movimento reduzido. Assets são incluídos no build, sem hotlink.

No login, maiúsculas e espaços nas extremidades são normalizados. Também é aceito o identificador interno completo (ex.: `administrador@users.escuta.invalid`). A criação de usuários continua exigindo nomes minúsculos. E-mails de outros domínios não são aliases. A senha não é normalizada. Após mudanças de versão, confirme o commit de produção na Vercel; HTML e app.js devem ser revalidados pelo navegador.

### Login: provedor obrigatório

No Supabase, Authentication → Sign In / Providers (ou Providers) → Email: habilitar **Enable Email provider**. Login por username usa um identificador interno de e-mail com senha; desabilitar o provedor Email também desativa esse login. Isso não exige e-mail pessoal. O cadastro público pode e deve continuar desativado: contas são criadas pelo administrador com email_confirm=true. Não desativar verificações de segurança para resolver o problema. Erro `AUTH_EMAIL_PROVIDER_DISABLED` identifica esta configuração. Não é necessário mudar senhas para corrigir esse erro.

Erros de login exibem código e referência no portal. Logs do servidor registram somente categoria, status e referência, sem senha, token ou dados brutos do provedor. Na DevTools, consultar Network → Fetch/XHR → account?action=login → Response; não compartilhar Payload, cookies ou cabeçalhos de autenticação.

A senha mínima do portal é de 6 caracteres (máximo 128). Mantenha a política de senha do Supabase Auth com mínimo de 6 para que o provedor aceite o mesmo limite; a configuração do provedor é independente do código do portal.


## Central de gestão e privacidade — dezembro de 2026

- Fila compacta, atualizável e paginada (50 por página). Os indicadores são da página atual, não totais gerais.
- Filtros no servidor por andamento, prioridade, setor/tema, tag, período e arquivo. Datas consideram dias inteiros em America/Sao_Paulo (UTC−03).
- Setor/tema é editável: sugestões de Comunicação e convivência, Rotina e escalas, Condições de trabalho, Processos e procedimentos, Atendimento e suporte, Recursos e equipamentos. Pode-se escrever outro setor e filtrar por seu nome exato.
- Até 10 tags por chamado, separadas por vírgula na tela. Tag de até 30 caracteres, com letras, números, espaços, hífen ou sublinhado. O filtro usa uma tag exata.
- Arquivamento é reversível e independente do andamento. Retira da fila de ativos e preserva relato, mensagens e acompanhamento pelo protocolo.
- Detalhes em abas de relato, conversa e organização; botões de pelo menos 44px de altura, filtros recolhíveis e formulários em duas colunas no celular.
- Testes: 38 automatizados; fluxo RH/admin em Chromium a 360/432px e desktop com API simulada. Persistência real verificada no Supabase com fixture temporária de teste e autenticação simulada; fixture removida após a validação. O login real em produção depende da configuração do deploy.
- Inspeção do relato de teste existente: anonymous=true, reporter_id=null, nenhum registro em escuta_identities e nenhum evento com ator associado. Essa inspeção não leu logs da plataforma e não prova ausência de correlação por horários/IP ou identificação pelo conteúdo do texto.


## Protocolo curto e proteção de acompanhamento

Novos relatos: protocolo `grupoe` + 5 dígitos, incluindo zeros à esquerda; chave: ano em America/Sao_Paulo + `grupoe` + 5 caracteres alfanuméricos aleatórios minúsculos. Exemplo ilustrativo: `grupoe48219` / `2026grupoea7k2m`. O código usa gerador criptográfico e a restrição UNIQUE do banco, repetindo até 10 vezes se houver colisão; nunca sobrescreve relatos. O espaço comporta 100 mil protocolos diferentes; planejar ampliação se esse volume for alcançado.

Os identificadores antigos GE-UUID e as chaves antigas de 43 caracteres continuam aceitos, com a mesma proteção. Nos novos formatos, maiúsculas e espaços nas extremidades são normalizados; nas chaves antigas, maiúsculas/minúsculas são preservadas.

Executar a migração `supabase/migrations/202612020002_tracking_protection.sql` ANTES de publicar esta versão. Ela cria `escuta_tracking_limits` e `escuta_verify_tracking`, com RLS e execução restrita a service_role. Se a função estiver ausente ou indisponível, o acompanhamento fecha com erro 503 em vez de consultar sem proteção.

- O limite vale para consulta e mensagens por protocolo/chave, não altera o login por usuário (que mantém limites do Supabase Auth).
- Três erros consecutivos bloqueiam por 5 minutos. Após a pausa, mais três erros geram 10 minutos, depois 30, depois 60; novas etapas ficam em 60 minutos.
- Durante a pausa, nenhuma consulta é liberada, inclusive com a chave correta. Requisições bloqueadas não estendem a pausa nem aumentam o nível.
- Acerto fora da pausa zera erros consecutivos, mas preserva o nível de escalada dentro das 24 horas. Ao fim de 24 horas desde o primeiro erro da janela, nível, erros e bloqueio são reiniciados.
- A transação usa lock da linha no PostgreSQL. O contador é compartilhado entre instâncias Vercel, resiste a requisições concorrentes e não é zerado por recarregar a página ou trocar de protocolo.
- A origem é o IP fornecido pela Vercel (fora dela usa o IP do socket, sem confiar em cabeçalhos externos). O banco grava apenas seu HMAC, sem IP em texto, usuário, protocolo ou referência ao relato. Em redes compartilhadas, pessoas podem compartilhar o contador. Redes/IPs diferentes têm contadores diferentes; isto não impede ataques distribuídos.
- Pode configurar `TRACKING_RATE_SECRET` nas variáveis privadas para manter uma chave estável específica para o HMAC. Se omitida, utiliza a chave privada do Supabase. Rotacionar a chave altera os identificadores de origem e inicia novos contadores.
- Contadores expirados não são mais usados; limpeza física diária opcional por `delete from public.escuta_tracking_limits where expires_at < now();`. Os relatos não são afetados.
- Erros de chave e protocolo inexistente têm a mesma resposta. Formatos inválidos também contam. A interface mostra o tempo e desativa o botão, enquanto o servidor continua sendo responsável por impor a pausa.

Os prefixos fixos não acrescentam aleatoriedade à chave. Cinco caracteres aleatórios são uma escolha de praticidade; oito ou mais são recomendados para maior resistência. Este limite por origem não garante proteção contra alguém com muitas origens de rede. As chaves continuam sendo segredos que não podem ser recuperados pela conta.

Validação desta versão: 42 testes, incluindo a migração em PostgreSQL local via PGlite, sequência 5/10/30/60/60, expiração, concorrência e permissões. Migração executada pelo usuário no Supabase; verificação real com contador e relato técnicos isolados, removidos após testar. Teste do navegador com API simulada para o formato curto e o contador na interface.
