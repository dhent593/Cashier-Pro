-- =============================================================================
-- In-Tech Management Migration 0007: Performance Indexes & Customer Stats RPC
-- File: supabase/migrations/0007_perf_indexes_rpc.sql
-- =============================================================================

-- Index gabungan untuk mempercepat Dashboard, Riwayat Penjualan & Pelunasan Nota
create index if not exists idx_sales_orders_branch_status_date
  on public.sales_orders(branch_id, status, created_at desc);

create index if not exists idx_sales_orders_branch_receivables
  on public.sales_orders(branch_id, status, payment_status, due_date);

create index if not exists idx_sales_orders_customer_completed
  on public.sales_orders(customer_id)
  where status = 'completed';

-- RPC agregasi statistik pelanggan langsung di PostgreSQL (menghindari tarik semua sales_orders ke Next.js)
create or replace function public.get_customer_stats()
returns table (
  customer_id uuid,
  order_count bigint,
  total_spent numeric(14,2),
  total_debt numeric(14,2)
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.customer_id,
    count(*)::bigint as order_count,
    coalesce(sum(o.grand_total), 0)::numeric(14,2) as total_spent,
    coalesce(
      sum(
        case
          when o.payment_status <> 'paid'
            then greatest(0, o.grand_total - o.amount_paid)
          else 0
        end
      ),
      0
    )::numeric(14,2) as total_debt
  from public.sales_orders o
  where o.customer_id is not null
    and o.status = 'completed'
    and public.current_user_is_active()
    and public.current_user_role() in ('owner', 'admin', 'kasir')
    and public.can_access_branch(o.branch_id)
  group by o.customer_id;
$$;

revoke execute on function public.get_customer_stats() from public, anon;
grant execute on function public.get_customer_stats() to authenticated;
