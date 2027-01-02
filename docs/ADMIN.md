# Administration

The dashboard is a separate app (`apps/admin`) with its own address and staff sign-in. When `NEXT_PUBLIC_ADMIN_URL` is set, old `/admin` links on the storefront redirect to it.

The main dashboard at `/en/admin` covers catalogue, inventory and marketing analytics. Order operations are at `/en/admin/orders` and are available to support, warehouse, admin and super-admin roles according to their database policies.

Home page reviews are added on the Reviews screen: words, a photo (5 MB) or a video (50 MB, the `review-media` bucket). Needs the `20270101220000_store_reviews` migration.

Role-scoped workspaces also manage products, shipping zones, size charts, discount campaigns, CMS banners (including one photo for each “Shop by category” box on the home page, kept in the `banners` bucket under `categories/`), commercial merchandising/returns and review moderation. Long collections use server-driven pagination. Product managers can edit localized content, pricing, COD deposits, statuses, colour/size inventory and colour-specific image galleries; permanent deletion uses a guarded database operation.

The order dashboard provides collected revenue, paid average-order value, proof-review queue and fulfilment queue. Staff can:

- inspect immutable product, price, colour, size and address snapshots;
- open short-lived signed links for private payment proofs;
- approve or reject transfer proofs;
- move an order on with one button per step, fix a mistake or cancel under “Tracking and corrections”, and send the customer a note;
- add a courier, shipment number and courier tracking URL;
- progress an order through confirmed, preparing, ready, shipped, out for delivery and delivered;
- cancel an undelivered order and release its inventory reservation.

Marking an order delivered converts its reservation into a sale and deducts on-hand stock atomically. Shipment numbers are required for shipped and out-for-delivery states. Cancelled and returned orders are terminal states; a partly returned order can only become returned.

For manual transfers, approve the screenshot and set payment to `paid` before changing the order to `confirmed`. For COD, use `cod_due` until delivery and `cod_collected` once cash is received.

The commercial workspace manages bundles, recommendations, low-stock alerts, operational exports and return/exchange/refund cases. Return review, warehouse receiving/restocking and final settlement have distinct authorization checks. Customer-facing notes are shown in the customer's return history.

Categories (`/en/admin/categories`) are available to product managers, admins and super admins. Each has English and Arabic names, a URL slug, a position and an active switch. Active categories that contain products appear in the shop filters.

## Returns and refunds on the orders screen

Each order shows its progress (confirmed, prepared, sent, received). The payment label is never chosen by hand when money goes back: it follows what is recorded (migration `20270102140000_order_returns.sql`, database action `order_record_return`).

- One form records which pieces came back, why, and the money: given back now (amount and account, never more than was paid), to be paid back later, or nothing to give back. Nothing is preselected.
- The pieces go to the workshop check queue. The order becomes “Partly returned” until every piece is back, and the rest can come back later.
- A parcel that was sent but not delivered comes back whole.
- Support and warehouse record the pieces; only admins record money and courier charges.
- A warning stays on a returned or cancelled order that was paid for until the money is recorded.
- An open return request from the customer is finished on the Returns screen instead.
- Moving an order back a step (for example a delivery marked by mistake) clears the sent and received dates, so the accounts stop counting it.

## Made to order and the workshop

`/admin/workshop` is for support, warehouse, admin and super admin; the database functions check the role again.

- While "take the order even without stock" is on (the default), checkout accepts every colour and size on sale. Pieces on the shelf are held for the order; the rest are "to make". The shop shows the making time (3–5 days unless changed) and never says sold out.
- **To make** lists what approved orders and waiting outside sales still need, grouped by colour and size. "Made" gives the pieces to whoever has waited longest; extra goes to stock. Admins can record what they paid the workshop at the same time, which is entered as a stock purchase. "Take from stock" uses free pieces instead of making them. On the orders screen an order waits under **To make** until its pieces are made, then moves to **To send**. Sending an order counts anything still missing as made.
- **Came back:** the return form on a sent or delivered order, a return request received, or a returned outside sale puts each piece in a queue to be checked. A good piece goes back to stock, so the next order for it needs no making. A faulty one is kept out of stock with what is wrong, its cost stays a loss, and "Fixed" puts it back.
- Low-stock alerts are off while made to order is on. Admins change the switch and the making days under the workshop's settings. Changing them needs the `20261231239000_made_to_order` migration.

## Workshop workers and piece pay

Needs the `20270101190000_workshop_workers` migration.

- **Who made it:** "Made" in the queue can name one worker for each kind of work (cutting, sewing, finishing and any added later). The pieces are split over the waiting orders, oldest first. A worker can also be added later from the order's **Workers** page, reached from the queue, the orders screen and the money book's sales.
- **Staff and admins:** support and warehouse staff choose workers and may remove what they added the same day. Only admins see prices and pay, manage workers and prices, pay, and correct entries. `/admin/workshop/team`, `/log` and `/prices` are for admins.
- **Prices:** each kind of work has a usual price per piece. An admin may set a special price for a worker, a product, or both; the most exact one wins. Work keeps the price it was recorded with. Work recorded with no price is listed so it can be priced.
- **Profit:** pay for work on an order or outside sale is taken off on the day the customer receives it (or the sale closes). Other work, bonuses and deductions count on their own date.
- **Paying:** a payment is money out and lowers what is owed. It is not a second cost. Do not also record it as a "Salaries" expense, and keep product costs to materials only, or pay is counted twice.
- **Removing:** entries and payments are cancelled, never deleted.
- **Deleting a kind of work:** on the prices screen, only a kind with no recorded work (cancelled work counts) can be deleted, with its special prices. Others are switched off with "In use". Needs the `20270101200000_workshop_delete_job` migration; without it no delete button appears.
- **Sent twice:** the forms that add pay or record a payment are saved once, even if the request is repeated.

## Money book

`/admin/money` is for admins and super admins only; the database functions behind it check the role again.

- **Profit** counts an order on the day the customer receives it: piece prices and delivery paid, less the cost of those pieces, the courier fee, returns, refunds, expenses, plus other income and count differences. The cost of a website order is the product cost on the day it was ordered, or the current product cost when none was set then. Costs for all active products are typed in one place, in the money settings (materials and outside making only; workshop pay is counted by itself).
- **Cash** counts when it moves: approved receipts, cash on delivery (held by the courier until handed over), refunds, and entries typed by hand. Buying stock and partner withdrawals are money out but not profit expenses. A move between places changes no totals.
- **Outside sales and stock:** a sale made outside the website can list the colours and sizes sold. They are taken from the same stock as the shop: held while the sale waits, gone once it is received, and free again if it is cancelled. A returned sale's pieces wait in the workshop to be checked before they go back to stock. A sale with no pieces picked leaves stock alone.
- **By hand:** sales made outside the website, expenses, stock purchases, other income, partner money, opening balances, moves between places and cash counts. Entries are cancelled, never deleted.
- **To check:** the summary lists products and delivered orders with no cost, delivered orders with no approved payment, estimated courier fees and returns with no refund recorded. Until a courier fee is typed in it is the area's delivery price, also when the customer got delivery free. It also shows what is still owed to workshop workers.
- **Refunds** recorded on an order and on the Returns screen together cannot pass what the customer paid.
- Approving or rejecting a receipt after the parcel left keeps the order's status (migration `20270102130000_money_fixes.sql`).
- Nothing before the start date (1 January 2027 unless changed in the money settings) is counted.

### Return losses

`/admin/money/returns` records what every order that comes back costs (migration `20270102120000_return_losses.sql`). An order counts when it becomes returned or partially returned, or is cancelled after it was shipped; a sale typed by hand counts when it is marked as came back.

- **Delivery out** is the courier fee of that order, which the book already counts.
- **Courier items** (by default the delivery back, equal to that order's delivery) are real money. For website orders they are filled into the order's return charge, unless one was already typed; for hand-typed sales they fill the box on the form. They come off the net profit.
- **Other items** (by default 200 EGP of advertising lost) show in the return's loss only. Advertising is already recorded as an expense, so taking it off again would count it twice. A partial return or an exchange records none of them and does not count the delivery out, because the sale stands.
- Admins add, edit and remove items on the same page. Names and amounts are copied onto each return, so a change applies to new returns only. Returns recorded before the migration show their courier charges alone.

Users & roles (`/en/admin/users`) is for super admins only. They can search users and grant or revoke staff roles. The database refuses to remove the last super admin, to let super admins remove their own super-admin role, or to grant roles to unverified accounts, and it records every change. The page needs the `20261021222209_super_admin_role_management` migration. Create the first super admin with `pnpm ops:set-role`.

The reviews workspace provides rating metrics, filtering and pagination. Authorized staff can approve or reject reviews, publish responses and feature selected approved reviews; moderation changes are retained in review history.
