-- Rode isso no SQL Editor do Supabase

create table materias (
  id bigint generated always as identity primary key,
  nome text not null unique,
  cor text not null default '#3b82f6',
  criado_em timestamptz not null default now()
);

create table videos (
  id bigint generated always as identity primary key,
  titulo text not null,
  youtube_id text not null unique,
  canal text,
  assunto text,
  materia_id bigint not null references materias(id),
  assistido boolean not null default false,
  criado_em timestamptz not null default now()
);

-- a API usa a chave service_role, que ignora o RLS.
-- Ligar o RLS aqui só impede que alguém acesse as tabelas direto com a chave pública.
alter table materias enable row level security;
alter table videos enable row level security;

insert into materias (nome, cor) values
  ('Matemática', '#2563eb'),
  ('Português', '#dc2626'),
  ('Biologia', '#16a34a'),
  ('Química', '#9333ea'),
  ('Física', '#ea580c'),
  ('História', '#a16207'),
  ('Geografia', '#0d9488'),
  ('Redação', '#db2777');
