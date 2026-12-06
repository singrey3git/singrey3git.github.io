-- Урок чтения: комнаты «учитель + ученик».
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить всё → Run.
-- Таблицы «Групповых проб» этот скрипт не трогает.

create extension if not exists pgcrypto;

-- Комната = один ученик на одном уроке. По коду ученик открывает свою ссылку.
-- state.s — то, что делает ученик (ответы, слова, где он сейчас);
-- state.t — то, что учитель показывает ученику (оценки, таймеры, открытые слова);
-- priv    — то, что видит только учитель (его слова до того, как он их покажет).
create table if not exists public.lesson_rooms (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  teacher_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson        text not null default 'antarktida',
  student_name  text not null default '',
  state         jsonb not null default '{"s":{},"t":{}}'::jsonb,
  priv          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists lesson_rooms_teacher_idx on public.lesson_rooms(teacher_id);

alter table public.lesson_rooms enable row level security;

-- Учитель видит, создаёт и удаляет только свои комнаты.
drop policy if exists "own lesson rooms" on public.lesson_rooms;
create policy "own lesson rooms" on public.lesson_rooms
  for all to authenticated
  using (teacher_id = auth.uid()) with check (teacher_id = auth.uid());

-- Ученик не входит в систему и работает только через эти функции.
-- Колонку priv (скрытые слова учителя) ученик не получает никогда.
create or replace function public.lesson_get(p_code text)
returns json language sql security definer set search_path = public as $$
  select json_build_object('code', code, 'lesson', lesson, 'student_name', student_name, 'state', state)
  from lesson_rooms where code = upper(trim(p_code));
$$;

create or replace function public.lesson_save_student(p_code text, p_s jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if octet_length(p_s::text) > 200000 then raise exception 'too_big'; end if;
  update lesson_rooms set state = jsonb_set(state, '{s}', coalesce(p_s, '{}'::jsonb)), updated_at = now()
    where code = upper(trim(p_code));
  if not found then raise exception 'room_not_found'; end if;
end $$;

-- Учитель меняет свою часть, не затирая часть ученика.
create or replace function public.lesson_save_teacher(p_code text, p_t jsonb, p_priv jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  if octet_length(p_t::text) + octet_length(coalesce(p_priv, '{}'::jsonb)::text) > 200000 then raise exception 'too_big'; end if;
  update lesson_rooms
    set state = jsonb_set(state, '{t}', coalesce(p_t, '{}'::jsonb)),
        priv = coalesce(p_priv, priv),
        updated_at = now()
    where code = upper(trim(p_code)) and teacher_id = auth.uid();
  if not found then raise exception 'room_not_found'; end if;
end $$;

revoke all on function public.lesson_get(text) from public;
revoke all on function public.lesson_save_student(text, jsonb) from public;
revoke all on function public.lesson_save_teacher(text, jsonb, jsonb) from public;
grant execute on function public.lesson_get(text) to anon, authenticated;
grant execute on function public.lesson_save_student(text, jsonb) to anon, authenticated;
grant execute on function public.lesson_save_teacher(text, jsonb, jsonb) to authenticated;

-- Живая связь (курсор, прокрутка, мгновенные обновления) идёт через Realtime Broadcast:
-- для него таблицы и настройки не нужны.
