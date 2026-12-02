-- Disparo dos avisos a cada minuto (aplicar à mão no SQL Editor de cada projeto; não é migração).
-- Antes: Database → Extensions → habilitar pg_cron e pg_net.
-- Troque os dois valores entre <> pelos do ambiente. Eles ficam no Vault (cifrados), nunca no git.

select vault.create_secret('<AVISOS_SECRET do ambiente>', 'avisos_secret');
select vault.create_secret('https://<domínio do ambiente>/api/avisos/disparar', 'avisos_url');

select cron.schedule(
  'avisos',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_url'),
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'avisos_secret'),
      'Content-Type', 'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Conferir: select * from cron.job_run_details order by start_time desc limit 5;
-- Parar:    select cron.unschedule('avisos');
