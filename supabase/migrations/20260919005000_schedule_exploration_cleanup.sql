-- Leave ten minutes of scheduling headroom within the advertised 24-hour limit.
alter table public.exploration_sessions alter column expires_at
  set default (now() + interval '23 hours 50 minutes');

create or replace function public.cleanup_expired_exploration_data()
returns integer language plpgsql security definer set search_path = public
as $$
declare deleted_count integer;
begin
  delete from public.exploration_location_samples where expires_at <= now();
  delete from public.exploration_sessions
    where expires_at <= now() or started_at <= now() - interval '23 hours 50 minutes';
  get diagnostics deleted_count = row_count;
  delete from public.exploration_requests where created_at <= now() - interval '23 hours 50 minutes';
  return deleted_count;
end;
$$;
revoke execute on function public.cleanup_expired_exploration_data() from public, anon, authenticated;
grant execute on function public.cleanup_expired_exploration_data() to service_role;

create extension if not exists pg_cron;
select cron.schedule('ddubeok-exploration-cleanup', '* * * * *',
  'select public.cleanup_expired_exploration_data();');
