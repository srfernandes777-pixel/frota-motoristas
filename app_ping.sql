-- Função de batimento (para projetos Supabase criados antes do assistente). Seguro rodar mais de uma vez.
create or replace function public.app_ping() returns text language sql security definer set search_path to 'public' as $$ select 'ok'::text $$;
revoke all on function public.app_ping() from public;
grant execute on function public.app_ping() to anon, authenticated;
