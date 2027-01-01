-- The shop window leads with what sells. Only the order of the products leaves
-- this function, never how many were sold: anyone can call it.
create or replace function public.best_seller_ranks()
returns table (product_id bigint, rank integer)
language sql
stable
security definer
set search_path = ''
as $$
  with sold as (
    -- Website orders that were confirmed, less whatever was returned for good.
    select i.product_id,
           i.quantity - coalesce((
             select sum(r.quantity)
             from public.return_request_items r
             join public.return_requests q on q.id = r.return_request_id
             where r.order_item_id = i.id and q.request_type = 'return' and q.status = 'completed'
           ), 0) as quantity
    from public.order_items i
    join public.orders o on o.id = i.order_id
    where o.status::text in ('confirmed','processing','ready_to_ship','shipped','out_for_delivery','delivered','partially_returned')
    union all
    -- Sales made outside the website and written in the money book.
    select v.product_id, i.quantity
    from public.money_sale_items i
    join public.money_sales s on s.id = i.sale_id
    join public.product_variants v on v.id = i.variant_id
    where s.status in ('pending','delivered')
  )
  select s.product_id, (dense_rank() over (order by sum(s.quantity) desc))::integer
  from sold s
  join public.products p on p.id = s.product_id and p.status = 'active'
  group by s.product_id
  having sum(s.quantity) > 0
  order by 2, 1;
$$;
revoke all on function public.best_seller_ranks() from public;
grant execute on function public.best_seller_ranks() to anon, authenticated, service_role;
