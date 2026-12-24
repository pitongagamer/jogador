# Jogador

PWA em React, TypeScript e Vite. O Netlify publica dist após npm run build na branch main. Os links diretos usam a regra de reescrita de netlify.toml.

## 1. Banco

O arquivo supabase/schema.sql é a migração inicial, já aplicada ao projeto Jogador. Execute uma vez em um Supabase vazio. As tabelas de perfis, esporte, jogos e publicações são públicas para leitura. Mídias do feed são públicas e anexos de conversa usam o bucket privado chat. A função action concentra as operações de times, mensagens e súmulas. O teste npm test usa PostgreSQL local em memória, com papéis, auth e storage simulados. Nenhum dado de demonstração é inserido no servidor.

## 2. Autenticação e valor

Configure Site URL no Auth com o domínio da aplicação. A URL e a chave publicável do cliente ficam em src/core.ts. Nunca coloque credenciais administrativas no cliente. Para outro ambiente, substitua as duas constantes antes de testar. Cadastre-se, confirme o e-mail e complete a ficha. A idade é autodeclarada. Cada atleta começa com J$ 1.000. Presença +20, gol +50, assistência +30, MVP +100, cartão −15 e ausência −40. Somente um capitão envolvido pode fechar a súmula, após o início do jogo. Não há arbitragem de disputas. O valor é virtual.

## 3. Interface

Os componentes de perfil, mapa, Recharts, feed, upload, convites, desafio e inbox ficam em src/main.tsx. Os estilos responsivos ficam em src/style.css. A PWA oferece aviso offline e exige conexão para dados reais.

## 4. Execução e verificação

Use Node 22 ou superior. Execute npm ci, npm test, npm run build e npm run dev. Rotas principais incluem /cadastro, /entrar, /atleta/:username, /postar, /explorar, /salvos, /mensagens, /times/novo, /times/:slug, /desafios e /avisos.

Para homologar, use duas contas de e-mail controladas em ambiente separado. Complete dois perfis, publique e siga, verifique mensagens e recibos nas duas sessões. Crie dois times da mesma modalidade, desafie, contraproponha e aceite. Após o início, registre o resultado e confira o gráfico. Um atleta tem apenas um time ativo. O fundador permanece vinculado. A lista de descoberta carrega a primeira página padrão do Supabase. Antes de ampliar o uso, implementar paginação global, moderação, exclusão de conta, política de privacidade e SMTP próprio.

## 5. Clubes e Jogador Pro

Após o esquema inicial, aplicar supabase/002_clubes.sql uma vez. O acesso é controlado por my_plan e conferido em cada criação de time. Para cadastrar administradores, o operador do banco deve inserir em jogador.administrators apenas o UUID verificado da conta. Trocar o username não transfere o acesso. O ADM pode visualizar o painel dos times e criar um time sem pagamento. As permissões de edição e mensagens continuam restritas à equipe. A data de contrato é informativa, sem desligamento automático. Cada vínculo tem uma avaliação atual do clube, com cinco critérios de mesmo peso.

Em produção, configurar MP_ACCESS_TOKEN (Mercado Pago) e SUPABASE_SECRET_KEY (Supabase do Jogador) como segredos restritos a Functions na Netlify e publicar novamente. Não incluir chaves privadas no código, no cliente ou em variáveis VITE_. A função pro cria uma preferência de R$ 19,99, sem recorrência. A notificação é apenas um aviso para consultar o pagamento na API do Mercado Pago. O retorno do navegador não libera benefícios. Validar o recebimento das notificações, as formas de pagamento habilitadas na conta e a conciliação de estornos antes da divulgação. Se mudar o domínio, atualizar a origem na função e o Site URL do Auth.
