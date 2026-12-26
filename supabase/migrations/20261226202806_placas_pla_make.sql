-- Uma autorização da linha comercial, revogável sem republicar a aplicação.
-- Nenhuma chave do Make, telefone de cliente ou mensagem nesta tabela.
create table leo_placas.pla_make (
  canal text primary key check (canal='wa') references leo_placas.pla_canais(id),
  conta text not null check (conta ~ '^[0-9]{5,32}$'),
  negocio text not null check (negocio ~ '^[0-9]{5,32}$'),
  impressao text not null check (impressao ~ '^[a-f0-9]{64}$'),
  coexistencia boolean not null default false,
  sem_custo boolean not null default false,
  autorizado_em timestamptz not null default clock_timestamp()
);
alter table leo_placas.pla_make enable row level security;
revoke all on leo_placas.pla_make from public,anon,authenticated,service_role;
grant select on leo_placas.pla_make to service_role;

create function public.leo_placas_pla_make()
returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
  select to_jsonb(p) from leo_placas.pla_make as p where canal='wa';
$$;
revoke all on function public.leo_placas_pla_make() from public,anon,authenticated,service_role;
grant execute on function public.leo_placas_pla_make() to service_role;
