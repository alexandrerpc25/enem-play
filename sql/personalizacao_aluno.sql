begin;

create table if not exists public.videos_ocultos (
  usuario_id uuid not null references auth.users(id) on delete cascade,
  video_id bigint not null references public.videos(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, video_id)
);

create table if not exists public.materias_ocultas (
  usuario_id uuid not null references auth.users(id) on delete cascade,
  materia_id bigint not null references public.materias(id) on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, materia_id)
);

alter table public.videos_ocultos enable row level security;
alter table public.materias_ocultas enable row level security;

revoke all on public.videos_ocultos, public.materias_ocultas
from anon, authenticated;

grant all on public.videos_ocultos, public.materias_ocultas
to service_role;

commit;
