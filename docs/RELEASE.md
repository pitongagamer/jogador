# Checklist de publicação da atualização social

A branch de homologação é `rag/atualizacao-social`. A publicação depende do banco
e do aceite da versão. Não mescle a branch antes de concluir as etapas abaixo.

## 1. Confirmar o ambiente

- GitHub: `pitongagamer/jogador`.
- Netlify: `https://jogador-pitonga.netlify.app/`, branch de produção `main`.
- Supabase: projeto Jogador, referência `zierjtacgmampicregxt`.
- Verifique os últimos commits e a versão publicada no Netlify; preserve um
  ponto de retorno. Não use as chaves de outros projetos.

## 2. Banco e permissões

Faça backup e confira a possibilidade de restaurar o banco. Teste a migração
em ambiente isolado antes da aplicação; o teste local usa PGlite e não
substitui a homologação Supabase.

No SQL Editor do projeto correto, faça primeiro consultas **somente de leitura**
para confirmar o estado real:

```sql
select to_regclass('public.player_directory') as directory_003,
       to_regclass('public.agreed_fees') as deals_003,
       to_regclass('public.team_follows') as team_follows_004;

select policyname, cmd from pg_policies
where schemaname = 'public' and tablename in ('team_follows', 'posts', 'agreed_fees')
order by tablename, policyname;

select tgname from pg_trigger
where tgrelid = 'public.invitations'::regclass and not tgisinternal;
```

A migração 003 já foi identificada no ambiente de produção. Confira novamente.
A 004 deve criar `team_follows` e as políticas de seguir/desseguir e substituir
a política de exclusão de posts por `delete_post_owner`. A 005 deve criar o
gatilho `recruitment_guard` nas propostas. Se essas estruturas já existirem,
confira o conteúdo das políticas e funções; **não execute de novo** o SQL.
Se o estado divergir do esperado, investigue antes de avançar.

Com autorização do responsável, execute, separadamente e na ordem, somente os
arquivos ainda pendentes:

1. [004_team_social.sql](../supabase/004_team_social.sql)
2. [005_recruitment_guard.sql](../supabase/005_recruitment_guard.sql)

Cada arquivo contém uma transação. Não execute comandos de remoção ou reset
de tabelas existentes. Confira novamente as consultas acima após cada migração.

## 3. Homologação

- `npm ci`, `npm test`, `npm run build` devem terminar sem erros.
- Execute os cinco roteiros em Chromium na prévia compilada com os dados
  fictícios, conforme o README. Eles não usam usuários ou e-mails reais.
- Em ambiente de homologação com duas contas autorizadas, valide cadastro,
  login, ficha do atleta, pesquisa por cidade/raio, troca de perfil pessoal e
  clube, postagem/edição/compartilhamento, propostas e aceite.
- Confirme que o cachê **acertado** e as condições são visíveis ao atleta e aos
  capitães, mas não a outros usuários ou visitantes. O cachê público da ficha
  não substitui o valor registrado no contrato.
- Verifique telefone e desktop, incluindo conexão lenta e offline.
- Não faça compra real no Mercado Pago nem envie e-mails de teste indiscriminados.

## 4. Publicação

Depois de validar o banco e receber aprovação do responsável, confira se a
branch não ficou atrás de mudanças novas em main. Publique a árvore revisada
em main com um commit de release sem `[skip netlify]`. Confirme no Netlify o
deploy no estado **ready** com o commit esperado e abra as rotas públicas.
Se houver falha, use o deploy anterior comprovadamente funcional; não reverta
o banco ou restaure backup sem avaliar dados gerados após a publicação.
As migrações são aditivas e foram testadas localmente, mas a 004 altera
permissões de exclusão de publicações de time.

## 5. E-mails e autenticação (pendência independente)

A correção da interface de cadastro não aumenta os limites de envio no
Supabase. Para resolver o limite do provedor, siga [AUTH.md](AUTH.md): SMTP
próprio com domínio verificado, limites adequados, URLs de retorno e CAPTCHA
conforme a necessidade. Não desabilite confirmação de e-mail só para contornar
o erro. Guarde credenciais fora do repositório, valide com uma conta de teste
controlada e confirme entrega antes de divulgar cadastro público.
