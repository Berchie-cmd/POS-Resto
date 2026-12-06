import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { money } from "../../utils/money";
import { pesosToCents } from "../../lib/mappers";

const categories = [
  ["foods", "Foods"],
  ["drinks", "Drinks"],
  ["desserts", "For Sharing"],
];

function resizeImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const imageElement = new Image();

    imageElement.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxDimension = 1200;
      const scale = Math.min(1, maxDimension / Math.max(imageElement.width, imageElement.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(imageElement.width * scale);
      canvas.height = Math.round(imageElement.height * scale);

      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("Could not process this image."));
        return;
      }

      context.fillStyle = "#FFFFFF";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(imageElement, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Could not process this image."));
          return;
        }

        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read this image."));
        reader.readAsDataURL(blob);
      }, "image/jpeg", 0.8);
    };

    imageElement.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not load this image."));
    };
    imageElement.src = objectUrl;
  });
}

export default function MenuManagement({ menu, ingredients, recipes, onSave, onSaveRecipe, onSavePrice, onRequestRemove }) {
  const [category, setCategory] = useState("foods");
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const [price, setPrice] = useState("");
  const [image, setImage] = useState("");
  const [imageError, setImageError] = useState("");
  const [imageProcessing, setImageProcessing] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [editingPriceItem, setEditingPriceItem] = useState(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [isSavingPrice, setIsSavingPrice] = useState(false);
  const [recipeRows, setRecipeRows] = useState([{ ingredientId: "", quantityNeeded: "" }]);
  const [isSaving, setIsSaving] = useState(false);

  async function handleImageChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setImageError("");
    setImageProcessing(true);
    try {
      setImage(await resizeImage(file));
    } catch (error) {
      console.error("Could not upload menu image.", error);
      setImageError(error.message);
    } finally {
      setImageProcessing(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const parsedRecipe = recipeRows.map((row) => ({
      ingredientId: row.ingredientId,
      quantityNeeded: Number(row.quantityNeeded),
    }));
    if (!parsedRecipe.length || parsedRecipe.some((row) => !row.ingredientId || !Number.isFinite(row.quantityNeeded) || row.quantityNeeded <= 0)) return;

    const parsedPrice = Number(price);
    if (!editingItem && (!name.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0)) return;

    setIsSaving(true);
    let saved;
    try {
      if (editingItem) {
        saved = await onSaveRecipe(editingItem.name, parsedRecipe);
      } else {
        saved = await onSave(category, {
          name: name.trim().toUpperCase(),
          detail: detail.trim() || "Menu item",
          price: pesosToCents(parsedPrice),
          image: image || "/drink-cup.png",
          tag: "Menu item",
        }, parsedRecipe);
      }
    } finally {
      setIsSaving(false);
    }
    if (!saved) return;
    if (editingItem) setEditingItem(null);

    setName("");
    setDetail("");
    setPrice("");
    setImage("");
    setImageError("");
    setRecipeRows([{ ingredientId: "", quantityNeeded: "" }]);
  }

  function startRecipeEdit(categoryKey, item) {
    setCategory(categoryKey);
    setEditingItem(item);
    const savedRows = recipes
      .filter((row) => row.menuItemName === item.name)
      .map((row) => ({ ingredientId: row.ingredientId, quantityNeeded: String(row.quantityNeeded) }));
    setRecipeRows(savedRows.length ? savedRows : [{ ingredientId: "", quantityNeeded: "" }]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startPriceEdit(item) {
    setEditingPriceItem(item);
    setPriceDraft((item.price / 100).toFixed(2));
  }

  async function handlePriceSave(categoryKey, item) {
    const parsedPrice = Number(priceDraft);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) return;

    setIsSavingPrice(true);
    try {
      const saved = await onSavePrice(categoryKey, item, pesosToCents(parsedPrice));
      if (saved) setEditingPriceItem(null);
    } finally {
      setIsSavingPrice(false);
    }
  }

  return (
    <main className="min-h-screen p-4 sm:p-6">
      <header className="mb-6">
        <h1 className="text-[28px] font-bold leading-8">Menu Management</h1>
        <p className="mt-1 text-sm text-[#496552] dark:text-[#AFCEB7]">
          Add or remove items shown in the POS menu.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="mb-8 rounded-lg border border-[#BFC9BF] bg-white p-4 dark:border-[#3F4942] dark:bg-[#181D19]">
        <h2 className="mb-4 font-semibold">{editingItem ? `Edit Recipe: ${editingItem.name}` : "Add Menu Item"}</h2>
        {!editingItem && <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]">
              {categories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} required className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Price
            <input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} required className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
            Upload image
            <input type="file" accept="image/*" onChange={handleImageChange} className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-2 py-2 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
          <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7] md:col-span-2 lg:col-span-1">
            Description
            <input value={detail} onChange={(event) => setDetail(event.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
          </label>
        </div>}
        <section className="mt-4 border-t border-[#BFC9BF] pt-4 dark:border-[#3F4942]">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Recipe ingredients</h3>
            <button type="button" onClick={() => setRecipeRows((current) => [...current, { ingredientId: "", quantityNeeded: "" }])} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#BFC9BF] px-3 text-xs font-semibold dark:border-[#3F4942]">
              <Plus aria-hidden="true" size={16} /> Add row
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {recipeRows.map((row, index) => {
              const selectedIngredient = ingredients.find(({ id }) => id === row.ingredientId);
              return (
                <div key={index} className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[minmax(0,1fr)_160px_100px]">
                  <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
                    Ingredient
                    <select required value={row.ingredientId} onChange={(event) => setRecipeRows((current) => current.map((entry, rowIndex) => rowIndex === index ? { ...entry, ingredientId: event.target.value } : entry))} className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]">
                      <option value="">Select ingredient</option>
                      {ingredients.map((ingredient) => <option key={ingredient.id} value={ingredient.id}>{ingredient.name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
                    Quantity needed {selectedIngredient ? `(${selectedIngredient.unit})` : ""}
                    <input type="number" min="0.001" step="0.001" required value={row.quantityNeeded} onChange={(event) => setRecipeRows((current) => current.map((entry, rowIndex) => rowIndex === index ? { ...entry, quantityNeeded: event.target.value } : entry))} className="mt-1 min-h-10 w-full rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#101411]" />
                  </label>
                  <button type="button" aria-label="Remove recipe row" onClick={() => setRecipeRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} className="grid h-10 w-10 place-items-center rounded-lg text-[#BA1A1A] hover:bg-[#FFDAD6]/60 dark:text-[#FFB4AB] dark:hover:bg-[#93000A]/30">
                    <Trash2 aria-hidden="true" size={17} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
        {imageError && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]">
            {imageError}
          </p>
        )}
        {image && (
          <img src={image} alt="Uploaded menu item preview" className="mt-3 h-20 w-20 rounded-lg object-cover" />
        )}
        <button type="submit" disabled={imageProcessing || isSaving || ingredients.length === 0} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#005230] px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60 dark:bg-[#8AD7A7] dark:text-[#003920]">
          <Plus aria-hidden="true" size={18} /> {imageProcessing ? "Processing image..." : isSaving ? "Saving..." : editingItem ? "Save Recipe" : "Add Item"}
        </button>
        {editingItem && <button type="button" onClick={() => { setEditingItem(null); setRecipeRows([{ ingredientId: "", quantityNeeded: "" }]); }} className="ml-2 min-h-10 rounded-lg border border-[#BFC9BF] px-4 text-sm font-semibold dark:border-[#3F4942]">Cancel</button>}
      </form>

      <section className="flex flex-col gap-8">
        {categories.map(([categoryKey, categoryLabel]) => (
          <div key={categoryKey}>
            <div className="mb-3 flex items-center justify-between border-b border-[#BFC9BF] pb-3 dark:border-[#3F4942]">
              <h2 className="text-lg font-semibold">{categoryLabel}</h2>
              <span className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">{menu[categoryKey]?.length || 0} items</span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {(menu[categoryKey] || []).map((item) => (
                <article key={item.name} className="overflow-hidden rounded-lg border border-[#BFC9BF] bg-white dark:border-[#3F4942] dark:bg-[#181D19]">
                  <div className="flex items-center gap-3 p-4">
                    <img src={item.image} alt={item.name} className="h-14 w-14 rounded-md object-cover" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate font-semibold">{item.name}</h3>
                      <p className="mt-1 line-clamp-2 text-xs text-[#496552] dark:text-[#AFCEB7]">{item.detail}</p>
                    </div>
                    <button type="button" aria-label={`Remove ${item.name}`} onClick={() => onRequestRemove(categoryKey, item)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[#BA1A1A] hover:bg-[#FFDAD6]/60 dark:text-[#FFB4AB] dark:hover:bg-[#93000A]/30">
                      <Trash2 aria-hidden="true" size={18} />
                    </button>
                  </div>
                  <div className="border-t border-[#BFC9BF] px-4 py-3 dark:border-[#3F4942]">
                    {editingPriceItem?.name === item.name ? (
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#496552] dark:text-[#AFCEB7]">Price</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={priceDraft}
                          onChange={(event) => setPriceDraft(event.target.value)}
                          disabled={isSavingPrice}
                          className="min-h-9 min-w-0 flex-1 rounded-lg border border-[#BFC9BF] px-3 text-sm font-semibold dark:border-[#3F4942] dark:bg-[#101411]"
                        />
                        <button
                          type="button"
                          disabled={isSavingPrice}
                          onClick={() => handlePriceSave(categoryKey, item)}
                          className="min-h-9 rounded-lg bg-[#005230] px-3 text-xs font-semibold text-white disabled:opacity-60 dark:bg-[#8AD7A7] dark:text-[#003920]"
                        >
                          {isSavingPrice ? "Saving..." : "Save"}
                        </button>
                        <button
                          type="button"
                          disabled={isSavingPrice}
                          onClick={() => setEditingPriceItem(null)}
                          className="min-h-9 rounded-lg border border-[#BFC9BF] px-3 text-xs font-semibold dark:border-[#3F4942]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-semibold text-[#005230] dark:text-[#8AD7A7]">
                          {money.format(item.price / 100)}
                        </span>
                        <button
                          type="button"
                          onClick={() => startPriceEdit(item)}
                          className="text-sm font-semibold text-[#005230] dark:text-[#8AD7A7]"
                        >
                          Edit price
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between border-t border-[#BFC9BF] px-4 py-3 dark:border-[#3F4942]">
                    <span className="text-xs text-[#496552] dark:text-[#AFCEB7]">{recipes.filter((row) => row.menuItemName === item.name).length} recipe ingredients</span>
                    <button type="button" onClick={() => startRecipeEdit(categoryKey, item)} className="text-sm font-semibold text-[#005230] dark:text-[#8AD7A7]">Edit recipe</button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ))}
      </section>
    </main>
  );
}
