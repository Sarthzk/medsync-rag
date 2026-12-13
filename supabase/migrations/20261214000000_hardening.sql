-- 1) Vector search that stays correct and fast as the table grows.
--
-- Before: ORDER BY embedding <=> q LIMIT n over the whole table. Postgres may satisfy that with the
-- global HNSW index and filter by user afterwards, which can return fewer than n rows (or none) once
-- other users' vectors crowd the index, and the index costs RAM and disk on the free tier.
-- Now: pick this user's rows first (MATERIALIZED stops the planner from using the global index), then
-- rank them exactly. A user holds tens to hundreds of chunks, so this is exact and fast.
-- shortcut: exact scan of one user's chunks, fine up to roughly 50k chunks per user; beyond that add a
-- partial or partitioned index per user.
create or replace function public.match_report_chunks(
  query_embedding extensions.vector(1536),
  match_count     int,
  p_filter        jsonb default '{}'::jsonb
)
returns table (
  id         bigint,
  report_id  uuid,
  content    text,
  metadata   jsonb,
  similarity float
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with mine as materialized (
    select c.id, c.report_id, c.content, c.metadata, c.embedding
    from public.report_chunks c
    where c.user_id = (select auth.uid())
      and c.metadata @> coalesce(p_filter, '{}'::jsonb)
  )
  select m.id, m.report_id, m.content, m.metadata, 1 - (m.embedding <=> query_embedding) as similarity
  from mine m
  order by m.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 50);
$$;

drop index if exists public.report_chunks_embedding_idx;

-- 2) One global daily budget for AI calls, on top of the per-user limits. With open signup the per-user
-- limits alone allow total spend = limit x accounts; this caps the whole app per day.
create table public.global_usage_daily (
  day   date not null default current_date,
  kind  text not null check (kind in ('chat', 'ingest')),
  count int  not null default 0 check (count >= 0),
  primary key (day, kind)
);
alter table public.global_usage_daily enable row level security;
revoke all on public.global_usage_daily from anon, authenticated;

-- Server only (service role): true while the app is under today's budget, and counts the use.
create or replace function public.consume_global_quota(p_kind text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_kind not in ('chat', 'ingest') or p_limit < 1 then
    raise exception 'Invalid quota request' using errcode = '22023';
  end if;
  insert into public.global_usage_daily as g (day, kind, count)
  values (current_date, p_kind, 1)
  on conflict (day, kind) do update set count = g.count + 1 where g.count < p_limit
  returning g.count into v_count;
  return v_count is not null;
end;
$$;
revoke execute on function public.consume_global_quota(text, int) from public, anon, authenticated;
grant execute on function public.consume_global_quota(text, int) to service_role;
