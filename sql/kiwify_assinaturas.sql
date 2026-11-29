begin;

create table if not exists public.checkout_intencoes (
  token uuid primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  expira timestamptz not null,
  criada_em timestamptz not null default now()
);
create table if not exists public.kiwify_assinaturas (
  assinatura_id text primary key,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  pedido_atual_id text not null,
  validade timestamptz not null,
  status text not null default 'ativa'
    check (status in ('ativa', 'cancelada', 'revogada')),
  atualizada_em timestamptz not null default now()
);

create table if not exists public.kiwify_eventos (
  evento_id text primary key,
  processado_em timestamptz not null default now()
);

alter table public.checkout_intencoes enable row level security;
alter table public.kiwify_assinaturas enable row level security;
alter table public.kiwify_eventos enable row level security;

revoke all on public.checkout_intencoes from public, anon, authenticated;
revoke all on public.kiwify_assinaturas from public, anon, authenticated;
revoke all on public.kiwify_eventos from public, anon, authenticated;

grant all on public.checkout_intencoes to service_role;
grant all on public.kiwify_assinaturas to service_role;
grant all on public.kiwify_eventos to service_role;

create or replace function public.processar_evento_kiwify(
  p_evento_id text,
  p_acao text,
  p_assinatura_id text,
  p_pedido_id text,
  p_usuario_id uuid,
  p_validade timestamptz
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assinatura public.kiwify_assinaturas%rowtype;
  v_inserido integer;
begin
  if coalesce(p_evento_id, '') = ''
     or coalesce(p_assinatura_id, '') = ''
     or p_acao not in ('pagamento', 'reembolso', 'chargeback', 'cancelamento') then
    raise exception 'Evento Kiwify inválido';
  end if;

  insert into public.kiwify_eventos (evento_id)
  values (p_evento_id)
  on conflict do nothing;

  get diagnostics v_inserido = row_count;

  if v_inserido = 0 then
    return false;
  end if;

  select *
    into v_assinatura
    from public.kiwify_assinaturas
   where assinatura_id = p_assinatura_id
   for update;

  if p_acao = 'pagamento' then
    if coalesce(p_pedido_id, '') = '' or p_validade is null then
      raise exception 'Pagamento sem pedido ou validade';
    end if;

    if not found then
      if p_usuario_id is null then
        raise exception 'Assinatura nova sem usuário vinculado';
      end if;

      insert into public.kiwify_assinaturas (
        assinatura_id, usuario_id, pedido_atual_id, validade, status
      ) values (
        p_assinatura_id, p_usuario_id, p_pedido_id, p_validade, 'ativa'
      );
    else
      if p_usuario_id is not null
         and p_usuario_id <> v_assinatura.usuario_id then
        raise exception 'Usuário da assinatura não corresponde';
      end if;

      if v_assinatura.status <> 'revogada'
         and p_validade > v_assinatura.validade then
        update public.kiwify_assinaturas
           set pedido_atual_id = p_pedido_id,
               validade = p_validade,
               atualizada_em = now()
         where assinatura_id = p_assinatura_id;
      end if;
    end if;

    select *
      into v_assinatura
      from public.kiwify_assinaturas
     where assinatura_id = p_assinatura_id;

    insert into public.acessos_premium (
      pedido_id, usuario_id, validade, revogado
    ) values (
      'kiwify:' || p_assinatura_id,
      v_assinatura.usuario_id,
      v_assinatura.validade,
      v_assinatura.status = 'revogada'
    )
    on conflict (pedido_id) do update
       set validade = excluded.validade,
           revogado = excluded.revogado
     where public.acessos_premium.usuario_id = excluded.usuario_id;

  elsif p_acao in ('reembolso', 'chargeback') then
    if coalesce(p_pedido_id, '') = '' then
      raise exception 'Evento financeiro sem pedido';
    end if;

    if found and v_assinatura.pedido_atual_id = p_pedido_id then
      update public.kiwify_assinaturas
         set status = 'revogada', atualizada_em = now()
       where assinatura_id = p_assinatura_id;

      update public.acessos_premium
         set revogado = true
       where pedido_id = 'kiwify:' || p_assinatura_id;
    end if;

  elsif p_acao = 'cancelamento' then
    if found then
      update public.kiwify_assinaturas
         set status = case
           when validade > now() then 'cancelada'
           else 'revogada'
         end,
         atualizada_em = now()
       where assinatura_id = p_assinatura_id
         and status <> 'revogada';
    end if;
  end if;

  return true;
end;
$$;

revoke all on function public.processar_evento_kiwify(
  text, text, text, text, uuid, timestamptz
) from public, anon, authenticated;

grant execute on function public.processar_evento_kiwify(
  text, text, text, text, uuid, timestamptz
) to service_role;

commit;