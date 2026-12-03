import { useState } from "react";

export default function InventoryManagement({ menu, inventory, branchName, onSetStock }) {
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(
      Object.values(menu)
        .flat()
        .map((item) => [item.name, String(inventory[item.name] ?? 0)]),
    ),
  );
  const items = Object.values(menu).flat();
  const toppingItems = [
    { name: "CUT PORK CHOP", image: "/cutporkchop.jpg", detail: "Inventory ingredient" },
    { name: "VEGES", image: "/veges.jpg", detail: "Inventory ingredient" },
  ];
  const categories = [
    ["Foods", menu.foods ?? [], "portions"],
    ["Drinks", menu.drinks ?? [], "portions"],
    ["For Sharing", menu.desserts ?? [], "portions"],
    ["Toppings", toppingItems, "kg"],
  ];
  const lowStockCount = items.filter((item) => inventory[item.name] <= 5).length;

  function saveStock(event, itemName, unit) {
    event.preventDefault();
    const quantity = Number(drafts[itemName]);
    if (!Number.isFinite(quantity) || quantity < 0) return;
    onSetStock(itemName, unit === "kg" ? Math.round(quantity * 100) / 100 : quantity);
  }

  return (
    <main className="min-h-screen p-4 sm:p-6">
      <header className="mb-6">
        <h1 className="text-[28px] font-bold leading-8">Inventory</h1>
        <p className="mt-1 text-sm text-[#496552] dark:text-[#AFCEB7]">
          {branchName} stock only. Update available portions; stock is deducted when an order is paid.
        </p>
        <p className="mt-3 inline-flex rounded-full bg-[#FFF1C2] px-3 py-1 text-sm font-semibold text-[#644B00] dark:bg-[#4A3900] dark:text-[#FFE08A]">
          {lowStockCount} {lowStockCount === 1 ? "item" : "items"} low or out of stock
        </p>
      </header>

      <section className="flex flex-col gap-8">
        {categories.map(([categoryName, categoryItems, unit]) => (
          <div key={categoryName} className="flex flex-col">
            <div className="mb-3 flex items-center justify-between border-b border-[#BFC9BF] pb-3 dark:border-[#3F4942]">
              <h2 className="text-lg font-semibold">{categoryName}</h2>
              <span className="rounded-full bg-[#E6E9E3] px-2.5 py-1 text-xs font-semibold text-[#496552] dark:bg-[#272B27] dark:text-[#AFCEB7]">
                {categoryItems.length} items
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {categoryItems.map((item) => {
                  const quantity = inventory[item.name] ?? 0;
                  const isOutOfStock = quantity === 0;
                  const isLowStock = quantity > 0 && quantity <= 5;

                  return (
                    <article
                      key={item.name}
                      className="overflow-hidden rounded-lg border border-[#BFC9BF] bg-white dark:border-[#3F4942] dark:bg-[#1C211D]"
                    >
                      <div className="flex items-center gap-3 p-4">
                        <img
                          src={item.image}
                          alt=""
                          aria-hidden="true"
                          className="h-14 w-14 shrink-0 rounded-md object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-semibold">{item.name}</h3>
                          <p
                            className={`mt-1 text-sm font-semibold ${isOutOfStock ? "text-[#BA1A1A] dark:text-[#FFB4AB]" : isLowStock ? "text-[#8A5A00] dark:text-[#FFE08A]" : "text-[#496552] dark:text-[#AFCEB7]"}`}
                          >
                            {isOutOfStock
                              ? "Out of stock"
                              : isLowStock
                                ? "Low stock"
                                : "In stock"}
                            {" · "}
                            {quantity} {unit === "kg" ? "kg" : "portions"}
                          </p>
                        </div>
                      </div>
                      <form
                        onSubmit={(event) => saveStock(event, item.name, unit)}
                        className="flex items-end gap-2 border-t border-[#BFC9BF] p-4 dark:border-[#3F4942]"
                      >
                        <label className="flex-1">
                          <span className="mb-1 block text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
                            {unit === "kg" ? "Set weight in kilograms" : "Set portion count"}
                          </span>
                          <input
                            type="number"
                            min="0"
                            step={unit === "kg" ? "0.01" : "1"}
                            required
                            value={drafts[item.name] ?? String(quantity)}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [item.name]: event.target.value,
                              }))
                            }
                            aria-label={`Set ${item.name} stock`}
                            className="min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm outline-none focus:border-[#005230] focus:ring-2 focus:ring-[#005230]/20 dark:border-[#3F4942] dark:bg-[#101411]"
                          />
                        </label>
                        <button
                          type="submit"
                          className="min-h-10 rounded-lg bg-[#005230] px-4 text-sm font-semibold text-white dark:bg-[#8AD7A7] dark:text-[#003920]"
                        >
                          Update
                        </button>
                      </form>
                    </article>
                  );
                })}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
