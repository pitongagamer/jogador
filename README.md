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

## 6. Atualização social (homologação)

A versão requer as migrações `supabase/003_social.sql` `supabase/004_team_social.sql` e `supabase/005_recruitment_guard.sql`, na ordem, depois de 002. Não execute novamente uma migração já aplicada. Faça backup e teste primeiro em banco separado. Sem essas migrações a interface nova não está pronta para produção.

Na mesma conta, capitães alternam entre seu perfil pessoal e o do clube no cabeçalho. As publicações do time têm autoria própria; os torcedores seguem clubes independentemente de seguir atletas. Encontre atletas livres em Explorar, filtre pelo cachê, envie propostas no perfil e gerencie em Propostas. O cachê em R$ é separado do valor virtual J$ e do plano Pro; pagamentos são acordados entre as partes.

No editor, escolha até cinco mídias, filtro, enquadramento, texto de sobreposição e trilha de arquivo próprio ou autorizado. A trilha é reproduzida por controle separado, não incorporada ao vídeo. Edição preserva a autoria. Use Enviar a alguém para compartilhar publicações numa conversa privada. Não há catálogo musical nem API externa paga. Limites de armazenamento e hospedagem continuam aplicáveis.

Antes de publicação: testar em duas contas de homologação (capitão e atleta), trocar de perfil, editar próprio post, tentar alterar de conta sem permissão, enviar e abrir publicação em conversa, aceitar e recusar proposta, conferir valores, seguir clube, testar editor no desktop e no telefone.

### Central de Jogadores
A rota `/jogadores` reúne os perfis públicos, time atual, posição, idade,
altura, estatísticas, valor esportivo J$ e cachê por partida. Os filtros usam
dados cadastrados na própria rede. O raio é calculado em linha reta entre
referências municipais brasileiras, não a partir de GPS ou endereço pessoal.
A base local de municípios e a licença estão em `public/data/`.

Teste de interface opcional, usando dados fictícios e sem enviar nada ao Supabase:
com Playwright e Chromium instalados, execute `npm run dev -- --port 4173` e,
em outro terminal, `node tests/directory-browser.cjs`.

O roteiro `node tests/journey-browser.cjs` simula capitão, troca de perfil,
proposta de contratação e aceite do atleta usando apenas respostas fictícias.

O cadastro inicial permite um avatar padrão (foto real é opcional), sugere
municípios por UF e organiza os dados em três grupos. O roteiro
`node tests/auth-onboarding-browser.cjs` simula cadastro, limite de e-mail,
login, recuperação de acesso, criação de perfil e retorno à rota solicitada
sem criar contas ou enviar e-mails reais.

### Desempenho e conexão
O gráfico de valor de mercado e o validador de cadastro são carregados só
quando necessários. A ficha carrega as abas sob demanda e a interface
mostra um erro com opção de tentar novamente quando uma leitura falha.
O cache PWA guarda apenas arquivos estáticos da versão e uma tela offline,
com limite de 48 assets; não guarda dados de conversas ou da API.

Para validar os recursos divididos e a recuperação de falhas, execute
`npm run build`, `npx vite preview --port 4173` e, em outro terminal com
Playwright, `node tests/performance-browser.cjs`. Os dados e falhas são simulados.

O roteiro `node tests/pwa-browser.cjs` usa a mesma prévia de produção
para simular perda e retorno da internet e verificar a retomada da busca.

### Oportunidades e contratos
A página inicial oferece atalhos de descoberta a 50 km da cidade do perfil
ativo, propostas pendentes e edição de disponibilidade/cachê quando aplicável.
O cachê e as condições aceitos ficam no painel privado do contrato, visível
ao atleta e aos capitães autorizados, separados do cachê público atual.
A migração 003 já contempla a tabela e suas políticas de privacidade.

Para publicar, siga o [checklist de release](docs/RELEASE.md).
