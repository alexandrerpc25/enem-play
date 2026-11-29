begin;

create table if not exists public.videos_pessoais (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  titulo text not null,
  youtube_id text not null,
  canal text,
  assunto text,
  materia_id bigint not null references public.materias(id),
  criado_em timestamptz not null default now(),
  unique (usuario_id, youtube_id)
);

create table if not exists public.progresso_videos_pessoais (
  usuario_id uuid not null references auth.users(id) on delete cascade,
  video_id bigint not null references public.videos_pessoais(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, video_id)
);

alter table public.videos_pessoais enable row level security;
alter table public.progresso_videos_pessoais enable row level security;

revoke all on public.videos_pessoais, public.progresso_videos_pessoais
from anon, authenticated;

grant all on public.videos_pessoais, public.progresso_videos_pessoais
to service_role;

grant usage, select on sequence public.videos_pessoais_id_seq
to service_role;

commit;