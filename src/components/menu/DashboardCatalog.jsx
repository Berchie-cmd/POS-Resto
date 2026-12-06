import { useMemo, useState } from "react";
import {
  BarChart3,
  History,
  PackageSearch,
  MoonStar,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { money } from "../../utils/money";
import { getMaxServings } from "../../utils/inventory";

const posFeatures = [
  {
    icon: PackageSearch,
    title: "Inventory & Low-Stock Alerts",
    description: "Live ingredient counts with automatic low-stock warnings.",
    badge: "2 Low Stock",
  },
  {
    icon: BarChart3,
    title: "Sales Reports",
    description: "Daily revenue breakdown across Cash, Card, and E-Wallet.",
    badge: "Live Shift",
  },
  {
    icon: History,
    title: "Order History",
    description: "Completed dine-in and takeout tickets with payment method.",
    badge: "Audit Log",
  },
  {
    icon: MoonStar,
    title: "Light & Dark Mode",
    description: "Switch between crisp daylight and low-glare night themes.",
    badge: "Dual Theme",
  },
  {
    icon: Smartphone,
    title: "Responsive POS",
    description: "A synced interface tailored for handheld, counter, and desktop screens.",
    badge: "Responsive",
  },
  {
    icon: ShieldCheck,
    title: "Sign-In & Log-Out",
    description: "Employee and Owner access with role-based permissions.",
    badge: "Role Access",
  },
];

export default function DashboardCatalog({ activePage, menu, inventory, recipes, cart, cartCount, onAdd, onCheckout }) {
  const [search, setSearch] = useState("");
  const [orderType, setOrderType] = useState("Dine-in");

  const items = useMemo(() => {
    const source =
      activePage === "FOODS" ? menu.foods :
      activePage === "DRINKS" ? menu.drinks :
      activePage === "DESERTS" ? menu.desserts :
      [...menu.foods, ...menu.drinks, ...menu.desserts];

    const query = search.trim().toLowerCase();
    return query
      ? source.filter((item) => `${item.name} ${item.detail}`.toLowerCase().includes(query))
      : source;
  }, [activePage, menu, search]);

  const titles = {
    FEATURES: ["POS Features", "Core capabilities built into RD's Fudhaws POS."],
    FOODS: ["Foods", "Choose a meal for the active ticket."],
    DRINKS: ["Drinks", "Add a chilled drink or beverage."],
    DESERTS: ["For Sharing", "Add dishes made for sharing to the active ticket."],
  };
  const [title, subtitle] = titles[activePage] || titles.FEATURES;

  return (
    <main className="min-h-screen p-4 sm:p-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-bold leading-8">{title}</h1>
          <p className="mt-1 text-sm text-[#496552] dark:text-[#AFCEB7]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activePage !== "FEATURES" && (
            <label className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#6F7A71]">⌕</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                type="search"
                placeholder="Search dishes..."
                className="min-h-10 w-44 rounded-full border border-[#BFC9BF] bg-white pl-8 pr-3 text-sm outline-none focus:border-[#005230] focus:ring-2 focus:ring-[#005230]/20 dark:border-[#3F4942] dark:bg-[#181D19]"
              />
            </label>
          )}

          {activePage !== "FEATURES" && (
            <>
              <div className="flex rounded-full bg-[#E6E9E3] p-1 dark:bg-[#272B27]">
                {["Dine-in", "Takeout"].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setOrderType(type)}
                    className={`min-h-8 rounded-full px-3 text-sm font-semibold ${orderType === type ? "bg-[#005230] text-white dark:bg-[#8AD7A7] dark:text-[#003920]" : "text-[#496552] dark:text-[#AFCEB7]"}`}
                  >
                    {type}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onCheckout}
                className="min-h-10 rounded-full bg-[#005230] px-4 text-sm font-semibold text-white dark:bg-[#8AD7A7] dark:text-[#003920]"
              >
                Checkout ({cartCount})
              </button>
            </>
          )}
        </div>
      </header>

      {activePage === "FEATURES" ? (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {posFeatures.map(({ icon: Icon, title: featureTitle, description, badge }) => (
            <article
              key={featureTitle}
              className="flex min-h-52 flex-col justify-between rounded-lg border border-[#BFC9BF] bg-white p-5 transition hover:border-[#005230] dark:border-[#3F4942] dark:bg-[#181D19]"
            >
              <div>
                <div className="mb-4 flex items-center justify-between gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-lg bg-[#C8E7D0] text-[#1B3626] dark:bg-[#314D3B] dark:text-[#CBEAD2]">
                    <Icon aria-hidden="true" size={22} strokeWidth={2} />
                  </span>
                  <span className="rounded-full bg-[#E6E9E3] px-2.5 py-1 text-xs font-semibold text-[#496552] dark:bg-[#272B27] dark:text-[#AFCEB7]">
                    {badge}
                  </span>
                </div>
                <h2 className="text-lg font-semibold">{featureTitle}</h2>
                <p className="mt-2 text-sm leading-6 text-[#496552] dark:text-[#AFCEB7]">{description}</p>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const maxServings = getMaxServings(item.name, inventory, cart, recipes);
            const isOutOfStock = maxServings === 0;
            return (
          <article
            key={item.name}
            className="flex min-h-85 flex-col justify-between overflow-hidden rounded-lg border border-[#BFC9BF] bg-white transition hover:border-[#005230] dark:border-[#3F4942] dark:bg-[#181D19]"
          >
            <div>
              <img src={item.image} alt={item.name} className="h-36 w-full object-cover" />
              <div className="flex flex-col gap-1 px-4 pt-4">
                <span className="text-xs font-semibold text-[#005230] dark:text-[#8AD7A7]">{item.tag}</span>
                <h2 className="text-base font-semibold">{item.name}</h2>
                <p className="line-clamp-2 text-sm text-[#496552] dark:text-[#AFCEB7]">{item.detail}</p>
              </div>
            </div>
            <footer className="flex items-center justify-between px-4 pb-4 pt-3">
              <div>
                <span className="block font-mono text-sm font-semibold text-[#005230] dark:text-[#8AD7A7]">{money.format(item.price / 100)}</span>
                <span className={`mt-1 block text-xs font-semibold ${isOutOfStock ? "text-[#BA1A1A] dark:text-[#FFB4AB]" : maxServings <= 5 ? "text-[#8A5A00] dark:text-[#FFE08A]" : "text-[#496552] dark:text-[#AFCEB7]"}`}>
                  {isOutOfStock ? "Out of stock" : `${maxServings} more servings`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onAdd(item)}
                aria-label={`Add ${item.name}`}
                aria-disabled={isOutOfStock}
                title={isOutOfStock ? "Out of stock" : `Add ${item.name}`}
                className={`grid h-9 w-9 place-items-center rounded bg-[#005230] text-white dark:bg-[#8AD7A7] dark:text-[#003920] ${isOutOfStock ? "cursor-not-allowed opacity-40" : ""}`}
              >
                <span aria-hidden="true" className="text-xl leading-none">+</span>
              </button>
            </footer>
          </article>
            );
          })}
        </section>
      )}

      {activePage !== "FEATURES" && items.length === 0 && (
        <div className="rounded-lg border border-[#BFC9BF] px-6 py-16 text-center text-sm text-[#496552] dark:border-[#3F4942] dark:text-[#AFCEB7]">
          No menu items match your search.
        </div>
      )}
    </main>
  );
}
