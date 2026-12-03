-- Higher daily limits for Pako during the pilot and Demo Day.
-- Searches and listings: 150 per student, 2,000 across the app. Reading replies: 400 per student, 6,000 across the app.
begin;

alter table public.ai_daily_usage drop constraint ai_daily_usage_requests_check,
 add constraint ai_daily_usage_requests_check check(requests between 0 and 150);
alter table public.ai_daily_totals drop constraint ai_daily_totals_requests_check,
 add constraint ai_daily_totals_requests_check check(requests between 0 and 2000);
alter table public.ai_thread_usage drop constraint ai_thread_usage_requests_check,
 add constraint ai_thread_usage_requests_check check(requests between 0 and 400);
alter table public.ai_thread_totals drop constraint ai_thread_totals_requests_check,
 add constraint ai_thread_totals_requests_check check(requests between 0 and 6000);

create or replace function public.ai_quota_spend(p_user uuid,p_kind text,p_spend boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 today date:=(now() at time zone 'UTC')::date;
 resets timestamptz:=(today+1)::timestamp at time zone 'UTC';
 usage_table text;
 totals_table text;
 user_limit integer;
 project_limit integer;
 used integer;
 total integer;
 allowed boolean;
begin
 if p_user is null then raise exception 'sign_in_required'; end if;
 perform takeover_admin.check_student(p_user);
 case p_kind
  when 'marketplace' then
   usage_table:='ai_daily_usage'; totals_table:='ai_daily_totals';
   user_limit:=150; project_limit:=2000;
  when 'thread' then
   usage_table:='ai_thread_usage'; totals_table:='ai_thread_totals';
   user_limit:=400; project_limit:=6000;
  else raise exception 'quota_kind_invalid';
 end case;
 if p_spend then
  execute format('insert into public.%I(day,requests) values($1,0) on conflict do nothing',totals_table) using today;
  -- Lock the shared row so concurrent reservations cannot overdraw either limit.
  execute format('select requests from public.%I where day=$1 for update',totals_table) into total using today;
 else
  execute format('select requests from public.%I where day=$1',totals_table) into total using today;
 end if;
 execute format('select requests from public.%I where day=$1 and user_id=$2',usage_table) into used using today,p_user;
 total:=coalesce(total,0);
 used:=coalesce(used,0);
 allowed:=used<user_limit and total<project_limit;
 if p_spend and allowed then
  execute format('insert into public.%I as usage(day,user_id,requests) values($1,$2,1)
   on conflict(day,user_id) do update set requests=usage.requests+1',usage_table) using today,p_user;
  execute format('update public.%I set requests=requests+1 where day=$1',totals_table) using today;
  used:=used+1;
  total:=total+1;
 end if;
 return jsonb_build_object('allowed',allowed,'limit',user_limit,
  'remaining',greatest(0,least(user_limit-used,project_limit-total)),'resetAt',resets);
end $$;
revoke all on function public.ai_quota_spend(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.ai_quota_spend(uuid,text,boolean) to service_role;

commit;
