-- Read-only. Run in production before migration 045.
-- Must return 0 rows, otherwise the unique index in 045 fails: merge or clear
-- the duplicate stripe_customer_id values first.
select stripe_customer_id, count(*) as profiles, array_agg(id) as profile_ids, array_agg(email) as emails
from public.profiles
where stripe_customer_id is not null
group by stripe_customer_id
having count(*) > 1
order by count(*) desc;
