# Administration

The dashboard is a separate app (`apps/admin`) with its own address and staff sign-in. When `NEXT_PUBLIC_ADMIN_URL` is set, old `/admin` links on the storefront redirect to it.

The main dashboard at `/en/admin` covers catalogue, inventory and marketing analytics. Order operations are at `/en/admin/orders` and are available to support, warehouse, admin and super-admin roles according to their database policies.

Role-scoped workspaces also manage products, shipping zones, size charts, discount campaigns, CMS banners, commercial merchandising/returns and review moderation. Long collections use server-driven pagination. Product managers can edit localized content, pricing, COD deposits, statuses, colour/size inventory and colour-specific image galleries; permanent deletion uses a guarded database operation.

The order dashboard provides collected revenue, paid average-order value, proof-review queue and fulfilment queue. Staff can:

- inspect immutable product, price, colour, size and address snapshots;
- open short-lived signed links for private payment proofs;
- approve or reject transfer proofs;
- update order and payment status with a customer-facing note;
- add a courier, shipment number and courier tracking URL;
- progress an order through confirmed, preparing, ready, shipped, out for delivery and delivered;
- cancel an undelivered order and release its inventory reservation.

Marking an order delivered converts its reservation into a sale and deducts on-hand stock atomically. Shipment numbers are required for shipped and out-for-delivery states. Cancelled and returned orders are treated as terminal states.

For manual transfers, approve the screenshot and set payment to `paid` before changing the order to `confirmed`. For COD, use `cod_due` until delivery and `cod_collected` once cash is received.

The commercial workspace manages bundles, recommendations, low-stock alerts, operational exports and return/exchange/refund cases. Return review, warehouse receiving/restocking and final settlement have distinct authorization checks. Customer-facing notes are shown in the customer's return history.

Categories (`/en/admin/categories`) are available to product managers, admins and super admins. Each has English and Arabic names, a URL slug, a position and an active switch. Active categories that contain products appear in the shop filters.

## Money book

`/admin/money` is for admins and super admins only; the database functions behind it check the role again.

- **Profit** counts an order on the day the customer receives it: piece prices and delivery paid, less the cost of those pieces, the courier fee, returns, refunds, expenses, plus other income and count differences. The cost of a website order is the product cost on the day it was ordered.
- **Cash** counts when it moves: approved receipts, cash on delivery (held by the courier until handed over), refunds, and entries typed by hand. Buying stock and partner withdrawals are money out but not profit expenses. A move between places changes no totals.
- **Outside sales and stock:** a sale made outside the website can list the colours and sizes sold. They are taken from the same stock as the shop: held while the sale waits, gone once it is received, back if it is cancelled or returned (unless the return is ticked as damaged, which also keeps the cost as a loss). A sale with no pieces picked leaves stock alone.
- **By hand:** sales made outside the website, expenses, stock purchases, other income, partner money, opening balances, moves between places and cash counts. Entries are cancelled, never deleted.
- **To check:** orders with no cost, an estimated courier fee (assumed to equal what the customer paid until typed in) or a return with no refund recorded are listed on the summary.
- Nothing before the start date (1 January 2027 unless changed in the money settings) is counted.

Users & roles (`/en/admin/users`) is for super admins only. They can search users and grant or revoke staff roles. The database refuses to remove the last super admin, to let super admins remove their own super-admin role, or to grant roles to unverified accounts, and it records every change. The page needs the `20261021222209_super_admin_role_management` migration. Create the first super admin with `pnpm ops:set-role`.

The reviews workspace provides rating metrics, filtering and pagination. Authorized staff can approve or reject reviews, publish responses and feature selected approved reviews; moderation changes are retained in review history.
