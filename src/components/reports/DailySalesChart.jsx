import { money } from "../../utils/money";

const chartHeight = 240;

function formatPeso(cents) {
  const amount = money.formatToParts(cents / 100)
    .filter(({ type }) => ["integer", "group", "decimal", "fraction"].includes(type))
    .map(({ value }) => value)
    .join("")
    .replace(/\.00$/, "");
  return `P${amount}`;
}

function formatCompactPeso(cents) {
  const pesos = cents / 100;
  if (pesos >= 1000) {
    const thousands = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
      .format(pesos / 1000);
    return `P${thousands}k`;
  }
  return formatPeso(cents);
}

function getNiceMaximum(value) {
  if (value <= 0) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * magnitude;
}

function getMonth(dateKey) {
  return dateKey.slice(0, 7);
}

export default function DailySalesChart({
  dailySales,
  startKey,
  endKey,
  branchName,
  todayKey,
  totalSalesCents,
  formatDay,
  hasMoreThan31Days,
  hasOrders,
}) {
  const largestDailyTotal = Math.max(0, ...dailySales.map(({ totalCents }) => totalCents));
  const yAxisMaximum = getNiceMaximum(largestDailyTotal);
  const ticks = Array.from({ length: 5 }, (_, index) => yAxisMaximum * (4 - index) / 4);
  const bestDay = dailySales.reduce(
    (best, day) => !best || day.totalCents > best.totalCents ? day : best,
    null,
  );
  const shortRange = `${formatDay(startKey)} - ${formatDay(endKey)}`;
  const ariaLabel = `Daily sales from ${formatDay(startKey)} to ${formatDay(endKey)}, total ${formatPeso(totalSalesCents)}`;
  const isCompact = dailySales.length > 14;

  return (
    <article className="mb-6 rounded-lg border border-[#BFC9BF] bg-white p-5 dark:border-[#3F4942] dark:bg-[#181D19]">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Daily sales</h2>
          <p className="mt-1 text-xs text-[#6F7A71] dark:text-[#BFC9BF]">
            {shortRange} - {branchName}
          </p>
        </div>
        <p className="text-right text-xs font-semibold text-[#1B6B44] dark:text-[#8AD7A7]">
          Best day: {bestDay ? `${formatDay(bestDay.dateKey)} - ${formatPeso(bestDay.totalCents)}` : "No sales"}
        </p>
      </header>

      {hasMoreThan31Days && (
        <p className="mt-3 text-xs text-[#6F7A71] dark:text-[#BFC9BF]">
          Showing the latest 31 days.
        </p>
      )}

      {!hasOrders ? (
        <p className="mt-6 rounded-md bg-[#F1F5EF] p-6 text-center text-sm text-[#496552] dark:bg-[#1C211D] dark:text-[#AFCEB7]">
          No sales in this period yet
        </p>
      ) : (
        <div className="mt-5 flex min-w-0">
          <div aria-hidden="true" className="w-12 shrink-0">
            <div className="relative h-[240px] text-right text-[11px] text-[#6F7A71] dark:text-[#BFC9BF]">
              {ticks.map((tick, index) => (
                <span
                  key={tick}
                  className="absolute right-2 -translate-y-1/2"
                  style={{ top: `${index * 25}%` }}
                >
                  {formatCompactPeso(tick)}
                </span>
              ))}
            </div>
          </div>
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div
              role="img"
              aria-label={ariaLabel}
              className="relative"
              style={{ minWidth: `${Math.max(dailySales.length * 36, 280)}px` }}
            >
              <div className="relative h-[240px]">
                {ticks.map((tick, index) => (
                  <div
                    key={tick}
                    aria-hidden="true"
                    className="absolute inset-x-0 border-t border-[#E6E9E3] dark:border-[#3F4942]"
                    style={{ top: `${index * 25}%` }}
                  />
                ))}
                <div className="absolute inset-0 flex justify-around gap-1 px-1">
                  {dailySales.map((day, index) => {
                    const height = largestDailyTotal
                      ? Math.max((day.totalCents / yAxisMaximum) * (chartHeight - 24), day.totalCents ? 2 : 2)
                      : 2;
                    const paidOrderLabel = day.paidOrders === 1 ? "paid order" : "paid orders";
                    const tooltip = `${formatDay(day.dateKey)} - ${formatPeso(day.totalCents)} - ${day.paidOrders} ${paidOrderLabel}`;
                    const isBestDay = bestDay?.dateKey === day.dateKey;
                    const isToday = day.dateKey === todayKey;
                    const startsMonth = index === 0 || getMonth(dailySales[index - 1].dateKey) !== getMonth(day.dateKey);
                    const date = new Date(`${day.dateKey}T12:00:00`);

                    return (
                      <div
                        key={day.dateKey}
                        className="flex h-full min-w-9 max-w-24 flex-1 flex-col items-center"
                      >
                        <div className="relative min-h-0 w-full flex-1">
                          {dailySales.length <= 10 && (
                            <span
                              className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] ${day.totalCents ? "font-semibold text-[#496552] dark:text-[#AFCEB7]" : "text-[#9AA49B] dark:text-[#8A948B]"}`}
                              style={{ bottom: `${height + 3}px` }}
                            >
                              {formatPeso(day.totalCents)}
                            </span>
                          )}
                          <div
                            title={tooltip}
                            aria-label={tooltip}
                            tabIndex={0}
                            className={`absolute bottom-0 left-1/2 w-[min(100%,96px)] -translate-x-1/2 rounded-t-md transition-[height] duration-[400ms] motion-reduce:transition-none ${isBestDay ? "bg-[#005230] dark:bg-[#B4F1C5]" : "bg-[#1B6B44] dark:bg-[#8AD7A7]"} ${isToday ? "outline outline-1 outline-offset-[-1px] outline-[#005230] dark:outline-[#E0E3DE]" : ""}`}
                            style={{ height: `${height}px` }}
                          />
                        </div>
                        <div className="flex h-9 flex-col items-center justify-start text-center text-[10px] leading-4 text-[#496552] dark:text-[#AFCEB7]">
                          {isCompact ? (
                            <>
                              <span>{date.getDate()}</span>
                              {startsMonth && <span className="text-[9px]">{date.toLocaleDateString(undefined, { month: "short" })}</span>}
                            </>
                          ) : (
                            <span className="whitespace-nowrap">{formatDay(day.dateKey)}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}