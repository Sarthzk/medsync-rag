-- Saved chat history: one session per conversation, messages in order.
-- RLS is the authority: users only ever see and change their own rows.

create table public.chat_sessions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  title      text not null default 'New chat' check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chat_sessions_user_updated_idx on public.chat_sessions (user_id, updated_at desc);

create trigger chat_sessions_set_updated_at before update on public.chat_sessions
  for each row execute function private.set_updated_at();

create table public.chat_messages (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.chat_sessions (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null check (role in ('user', 'assistant')),
  content      text not null check (char_length(content) between 1 and 20000),
  sources      jsonb,
  faithfulness jsonb,
  created_at   timestamptz not null default now()
);
create index chat_messages_session_created_idx on public.chat_messages (session_id, created_at);
create index chat_messages_user_idx on public.chat_messages (user_id);

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

create policy "chat_sessions: owner read" on public.chat_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "chat_sessions: owner insert" on public.chat_sessions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "chat_sessions: owner update" on public.chat_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "chat_sessions: owner delete" on public.chat_sessions
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "chat_messages: owner read" on public.chat_messages
  for select to authenticated using ((select auth.uid()) = user_id);
-- A message may only be added to a session the user owns, so one user cannot write into another's chat.
create policy "chat_messages: owner insert" on public.chat_messages
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.chat_sessions s
      where s.id = session_id and s.user_id = (select auth.uid())
    )
  );
create policy "chat_messages: owner delete" on public.chat_messages
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Data API grants (the init migration only covered tables that existed then): signed-in users only, never anon.
revoke all on public.chat_sessions, public.chat_messages from anon;
grant select, insert, update, delete on public.chat_sessions to authenticated;
grant select, insert, delete on public.chat_messages to authenticated;
