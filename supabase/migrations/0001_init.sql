-- =====================================================================
-- DAM loyalty points + referral schema (off-chain, time-weighted).
-- Points are NON-transferable off-chain state. No token is minted.
-- Roadmap: periodically commit (wallet -> cumulative_points) merkle root
--          on-chain for tamper-evidence (Phase 1.5).
-- =====================================================================

create table users (
  wallet         text primary key,
  referral_code  text unique not null,
  referred_by    text references users(wallet),
  created_at     timestamptz not null default now()
);

create table vault_events (
  id         bigserial primary key,
  block      bigint  not null,
  tx_hash    text    not null,
  log_index  int     not null,
  from_addr  text    not null,
  to_addr    text    not null,
  shares     numeric(78,0) not null,
  ts         timestamptz not null,
  unique (tx_hash, log_index)
);

create table balance_intervals (
  id        bigserial primary key,
  wallet    text not null references users(wallet),
  shares    numeric(78,0) not null,
  start_ts  timestamptz not null,
  end_ts    timestamptz,
  unique (wallet, start_ts)
);

create table points_snapshots (
  wallet              text not null references users(wallet),
  epoch               int  not null,
  base_points         numeric not null default 0,
  referral_multiplier numeric not null default 1,
  total_points        numeric not null default 0,
  computed_at         timestamptz not null default now(),
  primary key (wallet, epoch)
);

create table point_config (
  id          int primary key default 1,
  base_rate   numeric not null default 1,
  k_time      numeric not null default 0.01,
  ref_bonus   numeric not null default 0.10,
  ref_cap     numeric not null default 2.0,
  updated_at  timestamptz not null default now()
);

create table indexer_state (
  id          int primary key default 1,
  last_block  bigint not null default 0,
  updated_at  timestamptz not null default now()
);

create index vault_events_to_addr_idx on vault_events (to_addr);
create index vault_events_from_addr_idx on vault_events (from_addr);
create index balance_intervals_wallet_idx on balance_intervals (wallet);
create index points_snapshots_epoch_idx on points_snapshots (epoch);

insert into point_config (id) values (1) on conflict do nothing;
insert into indexer_state (id) values (1) on conflict do nothing;

create view leaderboard as
  select left(wallet,6) || '…' || right(wallet,4) as wallet_masked,
         total_points
  from points_snapshots
  where epoch = (select max(epoch) from points_snapshots)
  order by total_points desc
  limit 100;

alter table users             enable row level security;
alter table points_snapshots  enable row level security;

create policy "public read points" on points_snapshots for select using (true);
create policy "service write points" on points_snapshots for all using (auth.role() = 'service_role');

create policy "public read users" on users for select using (true);
create policy "service write users" on users for all using (auth.role() = 'service_role');
