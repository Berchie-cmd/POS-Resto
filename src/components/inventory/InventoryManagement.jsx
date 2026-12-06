import { useState } from "react";
import { money } from "../../utils/money";
import { pesosToCents } from "../../lib/mappers";

export default function InventoryManagement({ ingredients, categories, inventory, branchName, onSetStock, onAddIngredient }) {
  const [drafts, setDrafts] = useState({});
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("kg");
  const [costPerUnit, setCostPerUnit] = useState("");
  const [category, setCategory] = useState(categories[0] || "");

  function saveStock(event, ingredient) {
    event.preventDefault();
    const quantity = Number(drafts[ingredient.id] ?? inventory[ingredient.id] ?? 0);
    if (!Number.isFinite(quantity) || quantity < 0) return;
    onSetStock(ingredient.id, Math.round(quantity * 1e6) / 1e6);
  }

  async function addNewIngredient(event) {
    event.preventDefault();
    const parsedCost = Number(costPerUnit);
    if (!name.trim() || !unit.trim() || !Number.isFinite(parsedCost) || parsedCost < 0) return;
    const normalizedName = name.trim();
    const id = `${normalizedName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now()}`;
    const saved = await onAddIngredient({ id, name: normalizedName, unit: unit.trim(), costPerUnit: pesosToCents(parsedCost), category });
    if (!saved) return;
    setName("");
    setUnit("kg");
    setCostPerUnit("");
  }

  return (
    <main className="min-h-screen p-4 sm:p-6">
      <header className="mb-6">
        <h1 className="text-[28px] font-bold leading-8">Inventory</h1>
        <p className="mt-1 text-sm text-[#496552] dark:text-[#AFCEB7]">
          {branchName} ingredient stock only. Stock is deducted when an order is paid.
        </p>
      </header>

      <form onSubmit={addNewIngredient} className="mb-6 rounded-lg border border-[#BFC9BF] bg-white p-4 dark:border-[#3F4942] dark:bg-[#1C211D]">
        <h2 className="mb-3 font-semibold">Add Ingredient</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} required className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Unit
            <input value={unit} onChange={(event) => setUnit(event.target.value)} required placeholder="kg, L, piece" className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Cost per unit
            <input type="number" min="0" step="0.01" value={costPerUnit} onChange={(event) => setCostPerUnit(event.target.value)} required className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)} required className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]">
              {categories.map((ingredientCategory) => <option key={ingredientCategory} value={ingredientCategory}>{ingredientCategory}</option>)}
            </select>
          </label>
          <button type="submit" className="self-end min-h-10 rounded-lg bg-[#005230] px-4 text-sm font-semibold text-white dark:bg-[#8AD7A7] dark:text-[#003920]">
            Add ingredient
          </button>
        </div>
      </form>

      <section className="flex flex-col gap-6">
        {categories.map((ingredientCategory) => {
          const categoryIngredients = ingredients.filter((ingredient) => ingredient.category === ingredientCategory);
          if (categoryIngredients.length === 0) return null;
          return (
            <section key={ingredientCategory}>
              <div className="mb-3 border-b border-[#BFC9BF] pb-3 dark:border-[#3F4942]">
                <h2 className="text-lg font-semibold">{ingredientCategory} · {categoryIngredients.length} items</h2>
              </div>
              <div className="overflow-hidden rounded-lg border border-[#BFC9BF] bg-white divide-y divide-[#BFC9BF] dark:border-[#3F4942] dark:bg-[#1C211D] dark:divide-[#3F4942]">
                {categoryIngredients.map((ingredient) => {
                  const quantity = inventory[ingredient.id] ?? 0;
                  const isOutOfStock = quantity === 0;
                  const isLowStock = quantity <= 5;
                  return (
                    <form key={ingredient.id} onSubmit={(event) => saveStock(event, ingredient)} className="grid grid-cols-1 items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto_180px_auto]">
                      <div className="min-w-0">
                        <h3 className="font-semibold">{ingredient.name}</h3>
                        <p className="text-xs text-[#6F7A71] dark:text-[#BFC9BF]">{ingredient.unit} · cost {money.format(ingredient.costPerUnit / 100)} per {ingredient.unit}</p>
                      </div>
                      <p className={`text-sm font-semibold ${isOutOfStock ? "text-[#BA1A1A] dark:text-[#FFB4AB]" : isLowStock ? "text-[#8A5A00] dark:text-[#FFE08A]" : "text-[#496552] dark:text-[#AFCEB7]"}`}>
                        {isOutOfStock ? "Out of stock" : isLowStock ? "Low stock" : "In stock"} · {quantity} {ingredient.unit}
                      </p>
                      <label>
                        <span className="sr-only">Set {ingredient.name} stock</span>
                        <input type="number" min="0" step="0.001" required value={drafts[ingredient.id] ?? String(quantity)} onChange={(event) => setDrafts((current) => ({ ...current, [ingredient.id]: event.target.value }))} className="min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm outline-none focus:border-[#005230] focus:ring-2 focus:ring-[#005230]/20 dark:border-[#3F4942] dark:bg-[#101411]" />
                      </label>
                      <button type="submit" className="min-h-10 rounded-lg bg-[#005230] px-4 text-sm font-semibold text-white dark:bg-[#8AD7A7] dark:text-[#003920]">Set stock</button>
                    </form>
                  );
                })}
              </div>
            </section>
          );
        })}
      </section>
    </main>
  );
}
