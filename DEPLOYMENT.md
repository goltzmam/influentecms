# Implantação e automação

A publicação do ambiente no ChatGPT e a implantação do site na Vercel são processos independentes. Não há ferramenta nesta sessão para acionar ou consultar a causa interna da publicação do snapshot do ChatGPT. Salvar o rascunho não publica. O site pode ser implantado diretamente pelo GitHub/Vercel sem depender desse botão.

## Vercel

O projeto `influentecms` está associado a `goltzmam/influentecms`, branch `main`. A configuração usa Next.js e Node 24. O arquivo `vercel.json` define `npm ci` e `npm run build:vercel` para builds na Vercel. As variáveis públicas Supabase e `APP_URL` são provisionadas por `npm run release:configure`. O script não copia chaves locais de desenvolvimento para produção.

O deploy automático começa quando um commit chega à branch de produção `main` pela integração GitHub → Vercel. Mantenha a exposição das variáveis de sistema habilitada e configure `SUPABASE_ACCESS_TOKEN` somente no ambiente **Production** da Vercel. O build de produção roda os testes e compila o Next.js antes de aplicar as migrations pendentes ao Supabase configurado. A Vercel publica o deploy quando todas as etapas terminam com sucesso. Previews compilam sem executar migrations. Como o banco é compartilhado com o deploy ativo enquanto as migrations rodam, mantenha as migrations compatíveis com a versão em produção.

Confirme o primeiro deploy automático na aba **Deployments** da Vercel. Confira o commit da `main`, o resultado das migrations no log do build e o status **Ready**. Se um evento do GitHub não iniciar a implantação, `npm run release:deploy` solicita uma implantação de produção por API oficial; `npm run release:status` consulta o resultado.

Os comandos de controle da Vercel exigem `VERCEL_API_TOKEN` e `VERCEL_PROJECT_ID` no ambiente do operador. Nunca faça commit dos valores. O token proxy deste ambiente é usado somente nas chamadas HTTPS autorizadas à Vercel; não é copiado como se fosse uma credencial bruta reutilizável.

## Supabase hospedado

Conectar URL e publishable key habilita a API pública, mas não autoriza criar tabelas, políticas ou administradores. O projeto deve receber as migrations, cadastro público desativado e provisionamento do proprietário antes do uso real do painel.

Cadastre `SUPABASE_ACCESS_TOKEN` no gerenciador seguro do ambiente para autorizar a API administrativa oficial. Depois:

```sh
npm run release:migrate
```

O script infere o projeto exclusivamente de `NEXT_PUBLIC_SUPABASE_URL`, aplica migrations com transação, trava e registro de versão, e preserva as já aplicadas. Em seguida desativa cadastros públicos. Quando houver também acesso Vercel, tenta configurar a service role retornada pela API do projeto somente como segredo do servidor Vercel. Nenhuma chave é exibida em logs ou gravada no código. Se o provedor não retornar a chave, configure-a manualmente e de forma segura no runtime da Vercel.

O proprietário inicial é criado pelo processo seguro `scripts/create-admin.mjs`, descrito no README. Não existem senha padrão ou conta administrativa fictícia.

## GitHub Actions

`checks.yml` executa instalação congelada, testes locais e build a cada push/pull request. Os testes de API remota são ignorados quando suas variáveis não estão disponíveis no runner; isso não comprova prontidão de produção.

`supabase.yml` oferece uma execução manual de migrations para manutenção independente. Ela usa o segredo `SUPABASE_ACCESS_TOKEN` no ambiente `production` do GitHub e a variável pública `NEXT_PUBLIC_SUPABASE_URL` quando configurada. No fluxo automático, o build de produção da Vercel aplica as migrations.

## Diagnóstico

Use `npm run release:status` e as consultas somente leitura da API. Nunca exponha tokens, senhas ou valores de variáveis ao compartilhar erros. Respostas `PGRST205` em `portals`/`organizations` indicam ausência das tabelas na API/schema cache; aplicar migrations é necessário antes de considerar o CMS pronto. O teste `tests/release.test.mjs` executa o mecanismo transacional duas vezes e verifica preservação de conteúdo.

## Bootstrap administrativo pelo build

O projeto usa `npm run build:vercel`: em produção aplica migrations e faz bootstrap; previews apenas compilam e nunca alteram o banco ou proprietário de produção. Com `ADMIN_EMAIL` e `ADMIN_PASSWORD` configurados somente em Production, o script usa a chave administrativa retornada pela API Supabase em memória para criar o proprietário e verificar login/autorização. A senha nunca é gravada no código ou em logs. Use pelo menos 12 caracteres. Após confirmar o primeiro acesso, remova `ADMIN_PASSWORD` do projeto Vercel; o usuário permanece no Supabase Auth. Repetir o build não altera a senha de um proprietário existente. Falhas posteriores à concessão da autorização não removem uma conta válida.

## Conexão de domínios pelo painel

O servidor exige `VERCEL_API_TOKEN` em Production, restrito ao projeto. Autorizar no chat não amplia as permissões da conexão de origem: se `POST /v3/user/tokens` responder 403, o proprietário precisa criar a credencial nas configurações de tokens da conta e salvá-la diretamente em Settings → Environment Variables do projeto; nunca pelo chat, Git ou logs. Após salvar, publique um novo deployment. A autorização recebida nesta sessão permite somente o projeto `influentecms`, por 90 dias. Não substitua por acesso amplo ou duração maior.

O fluxo reserva o domínio globalmente, associa-o ao projeto, apresenta desafios TXT e recomendações DNS oficiais e verifica propriedade + hostname + projeto + configuração antes de marcar como conectado. Recomendações IPv4 contêm arrays; o painel mostra os endereços separadamente e prefere rank=1. A consulta inclui `projectIdOrName`, necessária para credenciais restritas. Uma verificação TXT ainda pendente preserva as instruções DNS. A tela consulta novamente a cada 30 segundos enquanto estiver visível; não é um serviço de monitoramento em segundo plano após fechar a página. Registros MX são preservados e mudanças no registrador continuam sendo necessárias quando não há uma integração autorizada com ele.

## Convites e links de acesso

`/auth/callback` abre uma confirmação explícita. Tokens novos ficam no fragmento da URL e são removidos do endereço antes de qualquer requisição; visitar a página não consome o convite. Só o clique envia POST à `/api/auth/confirm`, com verificação de origem, consumo único, cookies de sessão do servidor e aceite das permissões por e-mail confirmado. O endpoint também aceita as sessões implícitas dos e-mails antigos e códigos PKCE, sem inicializar o cliente PKCE do navegador sobre uma URL implícita.

Após publicar esta versão, execute `node scripts/configure-access-emails.mjs` em um build de verificação de produção com `SUPABASE_ACCESS_TOKEN` já configurado. O script altera somente os dois corpos de e-mail (convite e link mágico), verifica o resultado e preserva SMTP, cadastro bloqueado, limites e contas. As mensagens apontam para `{{ .RedirectTo }}#token_hash={{ .TokenHash }}` e pedem confirmação. `scripts/check-access-release.mjs` verifica convites novos, links mágicos e sessões legadas por HTTP real com identidades descartáveis, valida isolamento/uso único e limpa os dados. Não envia e-mail nem altera contas reais. Links já consumidos ou realmente expirados precisam ser substituídos por Reenviar convite; não são reativados pela correção. Gerar um convite novo pode invalidar o anterior: usar sempre o mais recente.

Limitação confirmada em produção: o plano gratuito com provedor de e-mail padrão recusa alterações de templates (HTTP400). O script preserva os modelos padrão e registra DEFAULT_PROVIDER_RETAINED; não altera plano nem SMTP. A correção da incompatibilidade implícito/PKCE funciona com esses e-mails existentes. A proteção por confirmação antes do consumo do token hash vale para os novos links de Copiar convite; nos e-mails padrão, a validação inicial do provedor ainda ocorre ao abrir a URL. Não afirme que esses e-mails são imunes a scanners. Templates de confirmação manual por hash só são aplicados quando o provedor permitir personalização.

## Ativar envio sem domínio próprio

Uma conta Gmail pode enviar convites por SMTP sem domínio próprio. O proprietário informa o remetente e salva **diretamente em Vercel → projeto influentecms → Settings → Environment Variables → Production** `MAIL_FROM` (endereço Gmail) e `GMAIL_APP_PASSWORD` (senha de aplicativo do Google, criada em https://myaccount.google.com/apppasswords após ativar a verificação em duas etapas). Nunca solicitar a senha normal da conta, reutilizar a senha do administrador do CMS, receber valores no chat ou imprimir segredos. A disponibilidade de senhas de aplicativo depende das configurações da conta Google.

Execute explicitamente `node scripts/configure-mail-delivery.mjs` em um build Production. O script usa as credenciais somente para configurar o serviço de autenticação pela API administrativa oficial, com smtp.gmail.com:465 e remetente escolhido. Também aceita Resend (`RESEND_API_KEY` + `MAIL_FROM` verificado) ou SMTP genérico (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`). Mantém cadastros e contas; aplica limite de 30 mensagens/hora por padrão, ajustável de 2 a 100 com AUTH_EMAIL_RATE_LIMIT. Não envia mensagens de teste nem comprova entrega: CONFIGURED significa configuração lida de volta, não chegada na caixa de entrada.

Sem credenciais, o script faz somente diagnóstico de configuração e retorna SETUP_REQUIRED. A tela de equipe identifica o provedor padrão limitado por consulta administrativa em cache de 60s, informa que entrega precisa ser ativada e impede reenviar repetidamente. Copiar convite continua disponível. Após configurar SMTP próprio, refaça a publicação e verifique envio/entrega autorizados antes de afirmar conclusão. Falhas de cota, destinatário e serviço são diferenciadas; logs guardam apenas código/status, nunca endereços, links, senhas ou credenciais.
