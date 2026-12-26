# Jogador no Cloudflare Pages

A migração mantém o projeto Supabase, os usuários e as mídias. O site Netlify continua disponível durante os testes. A troca de domínio exige novo login, sem recriar conta.

## Criar o projeto gratuito

1. Em Workers & Pages, escolha criar uma aplicação, selecione Pages e importe um repositório Git existente. Autorize o acesso somente a `pitongagamer/jogador`.
2. Use o projeto `jogador-pitonga`, branch `main`, diretório raiz do repositório, comando `npm run build` e saída `dist`. Use `NODE_VERSION=22`. O arquivo `wrangler.jsonc` configura a compatibilidade da função. Se escolher outro nome, atualize também o arquivo.
3. Confirme o endereço HTTPS real do deploy de produção. Use esse endereço nos passos seguintes, sem incluir o hash de uma prévia.

## Autenticação e validação

- No Supabase do Jogador, em Authentication → URL Configuration, mantenha os retornos do Netlify e adicione os caminhos `/` e `/senha` do novo endereço em Redirect URLs. A aplicação usa a origem atual. Evite curingas para prévias.
- Se o Turnstile estiver ativo, inclua o novo domínio no widget e configure a mesma chave pública em `VITE_TURNSTILE_SITE_KEY` antes do build. Mantenha a chave secreta no Supabase.
- Confira o feed, a rota direta de uma ficha, a reprodução de um tutorial, login com conta controlada, recuperação de senha, upload e retomada offline. Após validar os retornos, altere Site URL para o novo endereço. Mantenha o endereço antigo autorizado durante a transição.
- Se houver falha, mantenha o link original e restaure a Site URL anterior. Não restaure o banco para reverter uma troca de hospedagem.

## Jogador Pro

O checkout fica inativo por padrão. `GET /api/pro` retorna `{"enabled":false}` sem configuração. Para ativação futura, defina `JOGADOR_ORIGIN` com a origem HTTPS exata de produção e use segredos de produção para `MP_ACCESS_TOKEN` e `SUPABASE_SECRET_KEY`. Nunca use prefixo VITE_ para esses dois segredos. Não replique segredos nas prévias. Faça um novo deploy e valide a conciliação antes de divulgar a venda.

A função de Pages usa `/api/pro?notify=1&source_news=webhooks` e retorno `/pro?retorno=1`. O Netlify mantém a função anterior em `/.netlify/functions/pro`. Conserve o endpoint antigo enquanto houver pedidos com esse endereço.

## Teste local

Use Node 22 atualizado, `npm ci`, `npm test`, `npm run build` e `npx wrangler@4 pages dev dist --port 4173`. Os roteiros em `tests` usam Playwright com dados simulados. Não publique arquivos .dev.vars ou .env.
