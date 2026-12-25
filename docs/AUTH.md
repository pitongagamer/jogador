# Cadastro e e-mails do Jogador

## Causa e proteção

O provedor SMTP embutido do Supabase permite apenas 2 e-mails por hora por projeto e restringe destinatários aos membros da organização. O erro 429 `over_email_send_rate_limit` significa que o servidor recusou o envio: o frontend não consegue ampliar esse limite.

A tela nova impede solicitações simultâneas, aguarda 60 s entre operações que enviam e-mail e aguarda 5 minutos após o erro de limite de e-mail. O contador é guardado localmente (apenas horário, não e-mail/senha). O limite real continua no servidor. Login com senha continua disponível durante a espera. Não há reenvio automático.

Antes de criar outra conta, a tela oferece entrar, recuperar senha e reenviar confirmação. Não consulte `auth.users` pelo navegador nem exponha um endpoint anônimo de existência de e-mail: o Supabase pode responder com um usuário fictício para evitar enumeração. A tela trata respostas de cadastro duplicado de forma neutra; login autenticado é a confirmação real de identidade. O administrador só pode consultar usuários no painel protegido.

## SMTP personalizado (produção)

1. No provedor escolhido, use um domínio de envio próprio que você controla (ex.: auth.seudominio.com). Adicione e verifique os registros DNS solicitados (SPF/DKIM e DMARC conforme orientação). Não use o domínio netlify.app, sobre o qual você não controla DNS.
2. Gere credenciais SMTP dedicadas, com permissão mínima de envio. Não coloque a senha/API key no GitHub, Netlify frontend, variáveis VITE_ ou chat.
3. No Supabase, abra o projeto Jogador > Authentication > Emails/SMTP Settings, ative o servidor SMTP personalizado, informe nome e e-mail de remetente do domínio verificado e as credenciais do provedor.
4. Para **Resend**: host smtp.resend.com, porta 465, usuário resend, senha = API key. **Postmark**: smtp.postmarkapp.com, porta 587 (STARTTLS), Access Key e Secret Key de um SMTP token transacional. **SendGrid**: smtp.sendgrid.net, porta 587 (TLS), usuário literal apikey, senha = API key com permissão de envio.
5. Em Authentication > Rate Limits, confira o limite de e-mails por hora (a ativação pelo Dashboard normalmente começa em 30/hora). Ajuste com moderação, de acordo com a cota do provedor e volume esperado. Mantenha os intervalos de 60 s e os limites de requisições/IP do Auth.
6. Authentication > URL Configuration: Site URL `https://jogador-pitonga.netlify.app`; autorize o domínio real e o callback de recuperação `https://jogador-pitonga.netlify.app/senha`. Só inclua `pitonga.netlify.app` se realmente pertencer à mesma aplicação.
7. Mantenha a confirmação de e-mail habilitada, teste o template de confirmação e de recuperação. Desabilite rastreamento de cliques no serviço SMTP para não reescrever links de uso único. Verifique a entrega no painel do provedor e em Auth Logs, sem repetir cadastros desnecessariamente. Em desenvolvimento use Supabase local + Mailpit.

## CAPTCHA (Cloudflare Turnstile)

1. Crie um widget Turnstile no Cloudflare e autorize os hostnames exatos da aplicação.
2. Configure **apenas a site key pública** como `VITE_TURNSTILE_SITE_KEY` nas variáveis de build do Netlify. Compile e publique o app primeiro; a tela exibirá o widget quando a variável estiver presente e repassará cada token ao Supabase em signup, login, recuperação e reenvio. Faça teste no domínio autorizado.
3. No dashboard do Supabase, em Authentication > Bot and Abuse Protection, habilite CAPTCHA, escolha Turnstile e informe a **secret key** apenas no campo privado do Supabase. Não publique essa chave. Teste token aceito, inválido, expirado e reenvio; se precisar desabilitar temporariamente, faça isso primeiro no Supabase. Nunca habilite o backend antes de publicar um cliente com o widget funcional.
4. CAPTCHA e SMTP são proteções complementares. O contador local melhora UX, mas não substitui limites de servidor nem validação do CAPTCHA.

## Referências oficiais

- https://supabase.com/docs/guides/auth/rate-limits
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/auth-captcha
- https://supabase.com/docs/guides/auth/testing-auth-flows
- https://supabase.com/docs/reference/javascript/auth-signup
- https://resend.com/docs/send-with-smtp
- https://postmarkapp.com/developer/user-guide/send-email-with-smtp
- https://www.twilio.com/docs/sendgrid/for-developers/sending-email/integrating-with-the-smtp-api
- https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
