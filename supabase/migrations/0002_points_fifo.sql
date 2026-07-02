-- =====================================================================
-- DAM loyalty points v2 — FIFO tranches, hourly accrual, vesting (Phase 1).
-- Referral overlay deferred to Phase 1.5.
-- Points are non-monetary; no on-chain asset claims.
-- =====================================================================

-- Extend indexer cursor state
alter table indexer_state
  add column if not exists last_block_hash text,
  add column if not exists last_accrual_at timestamptz,
  add column if not exists backfill_completed boolean not null default false,
  add column if not exists asset_decimals smallint,
  add column if not exists vault_address text;

-- Simplify point config (tier multipliers are code constants)
alter table point_config
  add column if not exists accrual_interval_hours smallint not null default 1;

comment on column point_config.base_rate is
  'Points per hour per 1 asset unit (human, not wei) at 1.0x multiplier';

-- Immutable on-chain event log
create table if not exists deposit_events (
  id           bigserial primary key,
  wallet       text not null,
  vault        text not null,
  event_type   text not null check (event_type in ('deposit', 'withdraw')),
  assets       numeric(78,0) not null,
  shares       numeric(78,0) not null,
  block        bigint not null,
  block_hash   text not null,
  tx_hash      text not null,
  log_index    int not null,
  ts           timestamptz not null,
  unique (tx_hash, log_index)
);

create index if not exists deposit_events_wallet_idx on deposit_events (wallet);
create index if not exists deposit_events_block_idx on deposit_events (block);

-- FIFO tranche state (assets = underlying token base units)
create table if not exists deposit_tranches (
  tranche_id         bigserial primary key,
  wallet             text not null,
  vault              text not null,
  amount_remaining   numeric(78,0) not null,
  deposited_ts       timestamptz not null,
  sequence           int not null default 0,
  is_active          boolean not null default true,
  accrual_gross_pre30 numeric not null default 0,
  vested_from_pre30   numeric not null default 0,
  unique (wallet, vault, deposited_ts, sequence)
);

create index if not exists deposit_tranches_active_idx
  on deposit_tranches (wallet, vault) where is_active;

-- Materialized position summary
create table if not exists positions (
  wallet               text not null,
  vault                text not null,
  current_assets       numeric(78,0) not null default 0,
  current_shares       numeric(78,0) not null default 0,
  effective_age_days   numeric not null default 0,
  current_multiplier   numeric not null default 1,
  updated_at           timestamptz not null default now(),
  primary key (wallet, vault)
);

-- Append-only accrual ledger
create table if not exists points_ledger (
  id                 bigserial primary key,
  wallet             text not null,
  vault              text not null,
  period_start       timestamptz not null,
  period_end         timestamptz not null,
  avg_deposited      numeric not null,
  multiplier_applied numeric not null,
  points_earned        numeric not null default 0,
  points_vested        numeric not null default 0,
  points_unvested      numeric not null default 0,
  points_forfeited     numeric not null default 0,
  tranche_id           bigint references deposit_tranches(tranche_id),
  created_at           timestamptz not null default now()
);

create index if not exists points_ledger_wallet_idx on points_ledger (wallet, period_end desc);

-- Read model for API / UI
create table if not exists points_balances (
  wallet          text primary key,
  total_vested    numeric not null default 0,
  total_unvested  numeric not null default 0,
  updated_at      timestamptz not null default now()
);

-- Ensure users row exists for FK-light wallet registry (referral Phase 1.5)
create table if not exists wallets (
  wallet     text primary key,
  created_at timestamptz not null default now()
);

-- Leaderboard: vested points only (sign-off #4)
drop view if exists leaderboard;
create view leaderboard as
  select left(b.wallet, 6) || '…' || right(b.wallet, 4) as wallet_masked,
         b.total_vested as total_points
  from points_balances b
  where b.total_vested > 0
  order by b.total_vested desc
  limit 100;

-- RLS (service role writes via indexer; public read on balances)
alter table deposit_events    enable row level security;
alter table deposit_tranches  enable row level security;
alter table positions         enable row level security;
alter table points_ledger     enable row level security;
alter table points_balances   enable row level security;
alter table wallets           enable row level security;

create policy "public read points_balances" on points_balances for select using (true);
create policy "service all points_balances" on points_balances for all using (auth.role() = 'service_role');

create policy "public read positions" on positions for select using (true);
create policy "service all positions" on positions for all using (auth.role() = 'service_role');

create policy "service all deposit_events" on deposit_events for all using (auth.role() = 'service_role');
create policy "service all deposit_tranches" on deposit_tranches for all using (auth.role() = 'service_role');
create policy "service all points_ledger" on points_ledger for all using (auth.role() = 'service_role');
create policy "service all wallets" on wallets for all using (auth.role() = 'service_role');
