-- Run once in the existing PlotMap Booking database.
create table if not exists public.plot_quotations (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  token text not null unique check (token ~ '^[a-f0-9]{64}$'),
  owner_id text not null,
  owner_name text not null,
  quote jsonb not null,
  valid_until date not null,
  status text not null default 'published' check (status in ('published','accepted','revoked')),
  created_at timestamptz not null default now(),
  viewed_at timestamptz,
  accepted_at timestamptz
);
create index if not exists plot_quotations_owner_idx on public.plot_quotations(owner_id,created_at desc);
alter table public.plot_quotations enable row level security;
revoke all on public.plot_quotations from anon,authenticated;
grant select,insert,update,delete on public.plot_quotations to service_role;
