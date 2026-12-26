# Bia virtual: publicações de teste agendadas

1. Aplique `supabase/006_bia_automation.sql` no projeto correto após 005.
2. No Supabase, habilite a extensão **pg_cron** pela área Database > Extensions (ou Cron). No SQL Editor, com papel postgres, crie **uma única** tarefa:

```sql
select cron.schedule('bia-publicacoes-teste', '*/5 * * * *',
  $$select jogador.bia_publish_due();$$);
```

A tarefa verifica o cronograma a cada cinco minutos e nunca posta enquanto a automação estiver desativada. Antes de criar, verifique `select jobid, jobname, schedule, active from cron.job where jobname = 'bia-publicacoes-teste';`. Se precisar desinstalar, pause pelo painel ADM e execute `select cron.unschedule('bia-publicacoes-teste');` no SQL Editor.

No Painel ADM > Bia IA, cadastre até 12 legendas (uma por linha), selecione foto ou vídeo e intervalo de 1 a 168 horas. Salvar agenda a próxima publicação; “Publicar teste agora” publica uma das mensagens salvas, atualiza o cursor e reinicia o relógio se a automação estiver ligada. Limpar testes apaga **somente** os posts demonstrativos da Bia e desativa a automação. As datas aparecem no fuso local de quem acessa. No feed Para você, as publicações são explicitamente rotuladas como automação de teste; não são contas falsas, nem postagens de atletas, não aparecem em Seguindo e não usam serviços pagos de IA. O histórico fica limitado a 30 registros; o feed exibe os posts mais recentes em ordem cronológica junto às demais publicações.

Sem instalar a tarefa Cron, só o botão manual funciona. A interface inicial mantém o guia original mesmo sem a migração; a automação permanece desligada até a configuração explícita pelo ADM.

## Campanhas (migração 010)

Aplique `supabase/010_bia_campaigns.sql` depois de 009. O job Cron existente não muda: ele continua chamando `jogador.bia_publish_due()` a cada cinco minutos. A migração preserva os posts/horários anteriores, transforma o intervalo legado em minutos e limita o ciclo anterior a uma campanha finita. Caso a campanha esteja ativa, contabiliza as legendas já usadas no ciclo e preserva a próxima data; se houver legendas duplicadas, conserva a primeira ocorrência. Confirme o estado no painel antes de habilitar.

No Painel ADM > Bia IA, indique 1–100 publicações no total, intervalo de 5 minutos a 7 dias e escolha texto aleatório ou legendas manuais (uma por publicação, até 12, sem repetir). Salvar cria uma campanha; pausar e retomar preservam a quantidade restante. A campanha para ao atingir a quantidade escolhida. Os horários podem atrasar até uma rodada do Cron. Não são recuperadas publicações vencidas em sequência.

O modo aleatório usa 800 combinações de frases educativas em português, sem API externa ou geração paga. A base de hashes de frases usadas persiste após limpar os posts ou iniciar outra campanha; ao esgotar as combinações não repete, informa o estado e para. Retire ou acrescente novas combinações apenas mediante uma revisão de código/migração. O teste manual não consome a quantidade programada, não muda o próximo horário nem reativa campanha pausada, mas ocupa uma combinação inédita se estiver no modo aleatório. O feed mantém as 30 publicações mais recentes no banco; mescla as publicações da Bia com os posts de atletas e times, pela data de criação.

O botão de síntese de voz do navegador foi retirado. A locução em PT-BR é reproduzida no próprio vídeo, ao dar play; fotos têm apenas legenda.

## Visual e apresentação (homologação)

A imagem `public/campo/bia.webp` é uma revisão gerada por IA da personagem fictícia adulta Bia Reis, com uniforme roxo e verde menta; não representa uma pessoa real. A foto e o avatar usam o mesmo arquivo vertical 720 × 1280. O vídeo `public/campo/bia-intro.mp4` é uma apresentação fixa de 12 segundos, com movimento leve de câmera, legendas em PT-BR e voz sintética. Não é uma animação labial e não lê as legendas variáveis da campanha. O conteúdo do post permanece em texto. Vídeo sem autoplay; reprodução controlada pelo usuário. O clipe anterior `public/campo/bia.mp4` foi preservado. Não houve alteração na automação, nas permissões ou no banco.

Locução original em PT-BR produzida localmente com Kokoro-82M, voz feminina genérica pf_dora (Apache-2.0, [projeto e licença](https://huggingface.co/hexgrad/Kokoro-82M), [vozes](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)), sem clonagem de pessoa real. Texto: “Oi, eu sou a Bia, a apresentadora virtual do Jogador! Quer encontrar um time ou mostrar seu melhor lance? Abra a aba Jogadores, filtre pela sua cidade e comece a jogar.” Sem música, API paga ou assinatura adicional.

O feed Para você intercala posts dos atletas, times e Bia por data de criação decrescente, com anúncios após as publicações; o feed Seguindo mantém seus filtros e também é cronológico. A lista visível é atualizada a cada 30 segundos e ao retornar à aba.
