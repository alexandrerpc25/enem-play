begin;
create table if not exists public.administradores(usuario_id uuid primary key references auth.users(id) on delete cascade);
create table if not exists public.progresso(usuario_id uuid references auth.users(id) on delete cascade, video_id bigint references public.videos(id) on delete cascade, criado_em timestamptz default now(), primary key(usuario_id,video_id));
create table if not exists public.acessos_premium(pedido_id text primary key, usuario_id uuid references auth.users(id) on delete cascade, validade timestamptz not null, revogado boolean not null default false);
create table if not exists public.pedidos_revogados(pedido_id text primary key);
create table if not exists public.checkout_intencoes(token uuid primary key, usuario_id uuid not null references auth.users(id) on delete cascade, expira timestamptz not null);
alter table public.administradores enable row level security;
alter table public.progresso enable row level security;
alter table public.acessos_premium enable row level security;
alter table public.pedidos_revogados enable row level security;
alter table public.checkout_intencoes enable row level security;
revoke all on public.administradores,public.progresso,public.acessos_premium,public.pedidos_revogados,public.checkout_intencoes from anon,authenticated;
create or replace function public.liberar_pedido(p_pedido text,p_token uuid,p_pago timestamptz) returns void language plpgsql set search_path=public as $$
declare uid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_pedido,0));
 if exists(select 1 from pedidos_revogados where pedido_id=p_pedido) or exists(select 1 from acessos_premium where pedido_id=p_pedido) then return; end if;
 delete from checkout_intencoes where token=p_token and expira>=p_pago returning usuario_id into uid;
 if uid is null then return; end if;
 insert into acessos_premium values(p_pedido,uid,p_pago+interval '30 days',false);
end; $$;
create or replace function public.revogar_pedido(p_pedido text) returns void language plpgsql set search_path=public as $$ begin
 perform pg_advisory_xact_lock(hashtextextended(p_pedido,0));
 insert into pedidos_revogados values(p_pedido) on conflict do nothing;
 update acessos_premium set revogado=true where pedido_id=p_pedido;
end; $$;
revoke all on function public.liberar_pedido(text,uuid,timestamptz),public.revogar_pedido(text) from public,anon,authenticated;
grant execute on function public.liberar_pedido(text,uuid,timestamptz),public.revogar_pedido(text) to service_role;
commit;
