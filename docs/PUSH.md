# Notificações Web Push do Jogador
A assinatura é opt-in por aparelho, em **Avisos > Notificações no celular**. Todo evento já inserido em notifications (curtidas, comentários, seguidores, mensagens e propostas) dispara uma sinalização privada; não duplica os gatilhos de interação. O conteúdo na tela bloqueada é genérico e o toque abre /avisos. Não cria nenhuma assinatura sem ação explícita. Android/desktop precisam navegador compatível. iOS/iPadOS 16.4+ exige o app instalado pela Tela de Início e permissão concedida a partir do ícone. O código não envia SMS nem e-mail.

## Implantação
1. Aplicar 008 após migrações anteriores, em banco separado primeiro. A fila agrega sinais por dispositivo e mantém as chaves restritas ao servidor.
2. Gerar chaves VAPID uma vez em ambiente privado com Node 22:
```js
const kp=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const publicKey=Buffer.from(await crypto.subtle.exportKey("raw",kp.publicKey)).toString("base64url");
const privateKey=JSON.stringify(await crypto.subtle.exportKey("jwk",kp.privateKey));
// Salve publicKey e privateKey como variáveis/segredos do servidor. Nunca commite privateKey.
```
3. Cloudflare Pages > Settings > Variables and Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_JWK (Secret), VAPID_CONTACT (mailto: e-mail administrativo válido), SUPABASE_SECRET_KEY (Secret do projeto), PUSH_CRON_SECRET (Secret aleatório longo). Não use prefixos VITE_. Manter as chaves persistentes: a troca exige nova assinatura. GET /api/push retorna somente a chave pública quando configurado.
4. Habilitar Supabase pg_cron e pg_net e guardar o mesmo PUSH_CRON_SECRET no Vault (não escrever segredo no histórico ou em repositório). Criar uma única tarefa via painel Cron; exemplo em SQL após verificar que não existe em cron.job:
```sql
select cron.schedule('jogador-web-push','*/2 * * * *',
$$ select net.http_post(
  url := 'https://jogador.pages.dev/api/push',
  headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='jogador_push_cron')),
  body := '{}'::jsonb,
  timeout_milliseconds := 25000
); $$);
```
O token é exclusivo do dispatcher, não é a chave service_role; confirme que os papéis públicos não podem consultar as filas/tabelas do schema net, pois pg_net guarda os headers temporariamente. Os sinais pendentes com mais de 24h não são reenviados.

5. Testar dois usuários controlados e aparelhos autorizados, incluindo app fechado, acesso aos avisos ao tocar, desativação e saída da conta. Sem Cron ou secrets, não há entrega automática. Verifique cotas de Cloudflare Pages Functions e Supabase; não há provedor pago adicional exigido, mas não prometa entrega instantânea garantida. Em caso de exigência de pausa, desagendar tarefa no Cron e manter as notificações internas.

O teste push-test.mjs usa PostgreSQL local e transporte simulado. Nunca envia notificações reais. Não valida entrega ao dispositivo/APNs até a homologação real.
