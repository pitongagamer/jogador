# Bia virtual: publicações de teste agendadas

1. Aplique `supabase/006_bia_automation.sql` no projeto correto após 005.
2. No Supabase, habilite a extensão **pg_cron** pela área Database > Extensions (ou Cron). No SQL Editor, com papel postgres, crie **uma única** tarefa:

```sql
select cron.schedule('bia-publicacoes-teste', '*/5 * * * *',
  $$select jogador.bia_publish_due();$$);
```

A tarefa verifica o cronograma a cada cinco minutos e nunca posta enquanto a automação estiver desativada. Antes de criar, verifique `select jobid, jobname, schedule, active from cron.job where jobname = 'bia-publicacoes-teste';`. Se precisar desinstalar, pause pelo painel ADM e execute `select cron.unschedule('bia-publicacoes-teste');` no SQL Editor.

No Painel ADM > Bia IA, cadastre até 12 legendas (uma por linha), selecione foto ou vídeo e intervalo de 1 a 168 horas. Salvar agenda a próxima publicação; “Publicar teste agora” publica uma das mensagens salvas, atualiza o cursor e reinicia o relógio se a automação estiver ligada. Limpar testes apaga **somente** os posts demonstrativos da Bia e desativa a automação. As datas aparecem no fuso local de quem acessa. No feed Para você, as publicações são explicitamente rotuladas como automação de teste; não são contas falsas, nem postagens de atletas, não aparecem em Seguindo e não usam serviços pagos de IA. O histórico fica limitado a 30 registros; o feed exibe os 3 mais recentes.

Sem instalar a tarefa Cron, só o botão manual funciona. A interface inicial mantém o guia original mesmo sem a migração; a automação permanece desligada até a configuração explícita pelo ADM.
