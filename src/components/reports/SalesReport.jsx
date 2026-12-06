import { useState } from "react";
import { money } from "../../utils/money";

function getDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getOffsetDateKey(dateKey, offset) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(year, month - 1, day + offset);
  return getDateKey(date);
}

function getOrderDate(order) {
  const value = order.completedAtIso || order.completedAt;
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getOrderTotal(order) {
  if (Number.isFinite(order.totalCents)) return order.totalCents;
  return (order.subtotalCents || 0) - (order.discountCents || 0);
}

function formatDay(dateKey) {
  return new Date(`${dateKey}T12:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function SummaryCard({ label, value, detail }) {
  return (
    <article className="rounded-lg border border-[#BFC9BF] bg-white p-5 dark:border-[#3F4942] dark:bg-[#181D19]">
      <p className="text-sm font-semibold text-[#496552] dark:text-[#AFCEB7]">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold text-[#005230] dark:text-[#8AD7A7]">
        {value}
      </p>
      {detail && (
        <p className="mt-1 text-xs text-[#6F7A71] dark:text-[#BFC9BF]">
          {detail}
        </p>
      )}
    </article>
  );
}

export default function SalesReport({
  orders,
  menu,
  branches,
  activeBranchId,
  canViewAllBranches,
}) {
  const [todayKey] = useState(() => getDateKey(new Date()));
  const [period, setPeriod] = useState("today");
  const [customStart, setCustomStart] = useState(todayKey);
  const [customEnd, setCustomEnd] = useState(todayKey);
  const [selectedBranchId, setSelectedBranchId] = useState(
    canViewAllBranches ? "all" : activeBranchId,
  );
  const reportBranchId = canViewAllBranches ? selectedBranchId : activeBranchId;

  let startKey = todayKey;
  let endKey = todayKey;

  if (period === "7days") {
    startKey = getOffsetDateKey(todayKey, -6);
  } else if (period === "month") {
    startKey = `${todayKey.slice(0, 7)}-01`;
  } else if (period === "custom") {
    startKey = customStart;
    endKey = customEnd;
  }

  const hasValidRange = Boolean(startKey && endKey && startKey <= endKey);
  const branchOrders = orders.filter(
    (order) => reportBranchId === "all" || order.branchId === reportBranchId,
  );
  const reportOrders = hasValidRange
    ? branchOrders.filter((order) => {
        const orderDate = getOrderDate(order);
        if (!orderDate) return false;
        const orderDateKey = getDateKey(orderDate);
        return orderDateKey >= startKey && orderDateKey <= endKey;
      })
    : [];
  const branchTotals = branches.map((branch) => {
    const branchOrdersForPeriod = reportOrders.filter(
      (order) => order.branchId === branch.id,
    );
    return {
      ...branch,
      orderCount: branchOrdersForPeriod.length,
      salesCents: branchOrdersForPeriod.reduce(
        (total, order) => total + getOrderTotal(order),
        0,
      ),
    };
  });
  const totalSalesCents = reportOrders.reduce(
    (total, order) => total + getOrderTotal(order),
    0,
  );
  const discountCents = reportOrders.reduce(
    (total, order) => total + (order.discountCents || 0),
    0,
  );
  const averageOrderCents = reportOrders.length
    ? Math.round(totalSalesCents / reportOrders.length)
    : 0;
  const paymentTotals = reportOrders.reduce((totals, order) => {
    const method = order.paymentMethod || "other";
    totals[method] = (totals[method] || 0) + getOrderTotal(order);
    return totals;
  }, {});
  const orderTypeTotals = reportOrders.reduce((totals, order) => {
    const orderType = order.orderType || "Dine-in";
    totals[orderType] = totals[orderType] || { count: 0, salesCents: 0 };
    totals[orderType].count += 1;
    totals[orderType].salesCents += getOrderTotal(order);
    return totals;
  }, {});
  const itemCategoryByName = new Map(
    Object.entries(menu).flatMap(([category, items]) =>
      items.map((item) => [item.name, category]),
    ),
  );
  const itemTotals = reportOrders.reduce((totals, order) => {
    order.items.forEach((item) => {
      const category = item.category || itemCategoryByName.get(item.name);
      if (!category) return;
      const current = totals[category]?.[item.name] || { quantity: 0, salesCents: 0 };
      current.quantity += item.quantity;
      current.salesCents += item.price * item.quantity;
      totals[category] = { ...totals[category], [item.name]: current };
    });
    return totals;
  }, {});
  const bestSellersByCategory = [
    ["foods", "Foods"],
    ["drinks", "Drinks"],
    ["desserts", "For Sharing"],
  ].map(([category, label]) => [
    label,
    Object.entries(itemTotals[category] || {})
      .sort(([, first], [, second]) => second.quantity - first.quantity)
      .slice(0, 5),
  ]);
  const dailyTotals = reportOrders.reduce((totals, order) => {
    const day = getDateKey(getOrderDate(order));
    totals[day] = (totals[day] || 0) + getOrderTotal(order);
    return totals;
  }, {});
  const dailySales = Object.entries(dailyTotals)
    .sort(([first], [second]) => first.localeCompare(second))
    .slice(-14);
  const largestDailyTotal = Math.max(
    1,
    ...dailySales.map(([, total]) => total),
  );

  return (
    <main className="min-h-screen p-4 sm:p-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-8">Sales Report</h1>
          <p className="mt-1 text-sm text-[#496552] dark:text-[#AFCEB7]">
            Summary of completed, paid orders.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canViewAllBranches ? (
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
              Branch
              <select
                value={selectedBranchId}
                onChange={(event) => setSelectedBranchId(event.target.value)}
                className="min-h-10 rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm text-[#181D19] dark:border-[#3F4942] dark:bg-[#181D19] dark:text-[#E0E3DE]"
              >
                <option value="all">All branches</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <p className="flex items-end pb-2 text-sm font-semibold text-[#496552] dark:text-[#AFCEB7]">
              {branches.find((branch) => branch.id === activeBranchId)?.name}
            </p>
          )}
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Report period
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
              className="min-h-10 rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm text-[#181D19] dark:border-[#3F4942] dark:bg-[#181D19] dark:text-[#E0E3DE]"
            >
              <option value="today">Today</option>
              <option value="7days">Last 7 days</option>
              <option value="month">This month</option>
              <option value="custom">Custom range</option>
            </select>
          </label>
        </div>
      </header>

      {period === "custom" && (
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            From
            <input
              type="date"
              value={customStart}
              onChange={(event) => setCustomStart(event.target.value)}
              className="min-h-10 rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm text-[#181D19] dark:border-[#3F4942] dark:bg-[#181D19] dark:text-[#E0E3DE]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            To
            <input
              type="date"
              value={customEnd}
              onChange={(event) => setCustomEnd(event.target.value)}
              className="min-h-10 rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm text-[#181D19] dark:border-[#3F4942] dark:bg-[#181D19] dark:text-[#E0E3DE]"
            />
          </label>
        </div>
      )}

      {!hasValidRange ? (
        <p role="alert" className="rounded-lg border border-[#FFDAD6] bg-[#FFDAD6]/60 p-4 text-sm font-semibold text-[#93000A] dark:border-[#93000A] dark:bg-[#93000A]/30 dark:text-[#FFDAD6]">
          Choose a valid date range. The start date must be on or before the end date.
        </p>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard label="Total sales" value={money.format(totalSalesCents / 100)} />
            <SummaryCard label="Paid orders" value={reportOrders.length} />
            <SummaryCard
              label="Average order"
              value={money.format(averageOrderCents / 100)}
            />
            <SummaryCard
              label="Discounts given"
              value={money.format(discountCents / 100)}
            />
          </section>

          {canViewAllBranches && reportBranchId === "all" && (
            <section className="mt-6 grid gap-4 sm:grid-cols-2">
              {branchTotals.map((branch) => (
                <SummaryCard
                  key={branch.id}
                  label={`${branch.name} sales`}
                  value={money.format(branch.salesCents / 100)}
                  detail={`${branch.orderCount} paid ${branch.orderCount === 1 ? "order" : "orders"}`}
                />
              ))}
            </section>
          )}

          {reportOrders.length > 0 && (
            <section className="mt-6 grid gap-4 sm:grid-cols-2">
              {["Dine-in", "Takeout"].map((orderType) => (
                <SummaryCard
                  key={orderType}
                  label={orderType}
                  value={money.format((orderTypeTotals[orderType]?.salesCents || 0) / 100)}
                  detail={`${orderTypeTotals[orderType]?.count || 0} paid ${orderTypeTotals[orderType]?.count === 1 ? "order" : "orders"}`}
                />
              ))}
            </section>
          )}

          {reportOrders.length === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-[#BFC9BF] p-8 text-center text-sm text-[#496552] dark:border-[#3F4942] dark:text-[#AFCEB7]">
              No completed orders in this date range.
            </p>
          ) : (
            <section className="mt-6 grid gap-4 lg:grid-cols-2">
              <article className="rounded-lg border border-[#BFC9BF] bg-white p-5 dark:border-[#3F4942] dark:bg-[#181D19]">
                <h2 className="text-lg font-bold">Sales by payment method</h2>
                <ul className="mt-4 divide-y divide-[#E6E9E3] dark:divide-[#3F4942]">
                  {Object.entries(paymentTotals)
                    .sort(([, first], [, second]) => second - first)
                    .map(([method, total]) => (
                      <li key={method} className="flex justify-between gap-4 py-3 text-sm">
                        <span className="capitalize">{method.replace("-", " ")}</span>
                        <span className="font-semibold">{money.format(total / 100)}</span>
                      </li>
                    ))}
                </ul>
              </article>

              <article className="rounded-lg border border-[#BFC9BF] bg-white p-5 dark:border-[#3F4942] dark:bg-[#181D19] lg:col-span-2">
                <h2 className="text-lg font-bold">Best-selling items by category</h2>
                <div className="mt-4 grid divide-y divide-[#BFC9BF] dark:divide-[#3F4942] md:grid-cols-3 md:divide-x md:divide-y-0">
                  {bestSellersByCategory.map(([category, bestSellers]) => (
                    <section key={category} className="py-4 first:pt-0 last:pb-0 md:px-4 md:py-0 md:first:pl-0 md:last:pr-0">
                      <h3 className="font-semibold">{category}</h3>
                      {bestSellers.length === 0 ? (
                        <p className="mt-3 text-sm text-[#6F7A71] dark:text-[#BFC9BF]">
                          No item sales for this period.
                        </p>
                      ) : (
                        <ol className="mt-2 divide-y divide-[#E6E9E3] dark:divide-[#3F4942]">
                          {bestSellers.map(([name, item], index) => (
                            <li key={name} className="flex items-center justify-between gap-3 py-3 text-sm">
                              <span className="min-w-0">
                                <span className="mr-2 text-xs font-semibold text-[#6F7A71] dark:text-[#BFC9BF]">
                                  {index + 1}.
                                </span>
                                {name}
                              </span>
                              <span className="shrink-0 text-right">
                                <span className="block font-semibold">{item.quantity} sold</span>
                                <span className="text-xs text-[#6F7A71] dark:text-[#BFC9BF]">
                                  {money.format(item.salesCents / 100)}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>
                  ))}
                </div>
              </article>

              <article className="rounded-lg border border-[#BFC9BF] bg-white p-5 dark:border-[#3F4942] lg:col-span-2 dark:bg-[#181D19]">
                <h2 className="text-lg font-bold">Daily sales</h2>
                <p className="mt-1 text-xs text-[#6F7A71] dark:text-[#BFC9BF]">
                  Up to the 14 most recent days with completed orders.
                </p>
                <ul className="mt-4 space-y-3">
                  {dailySales.map(([day, total]) => (
                    <li key={day} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                      <span className="text-[#496552] dark:text-[#AFCEB7]">
                        {formatDay(day)}
                      </span>
                      <span className="h-2 overflow-hidden rounded-full bg-[#E6E9E3] dark:bg-[#272B27]">
                        <span
                          className="block h-full rounded-full bg-[#1B6B44] dark:bg-[#8AD7A7]"
                          style={{ width: `${(total / largestDailyTotal) * 100}%` }}
                        />
                      </span>
                      <span className="font-semibold">{money.format(total / 100)}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </section>
          )}
        </>
      )}
    </main>
  );
}
