import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { money } from "../../utils/money";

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

export default function MenuManagement({ menu, onSave, onRequestRemove }) {
  const [category, setCategory] = useState("foods");
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const [price, setPrice] = useState("");
  const [image, setImage] = useState("");
  const [imageError, setImageError] = useState("");
  const [imageProcessing, setImageProcessing] = useState(false);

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

  function handleSubmit(event) {
    event.preventDefault();

    const parsedPrice = Number(price);
    if (!name.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) return;

    onSave(category, {
      name: name.trim().toUpperCase(),
      detail: detail.trim() || "Menu item",
      price: parsedPrice,
      image: image || "/drink-cup.png",
      tag: "Menu item",
    });

    setName("");
    setDetail("");
    setPrice("");
    setImage("");
    setImageError("");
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
        <h2 className="mb-4 font-semibold">Add Menu Item</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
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
        </div>
        {imageError && (
          <p role="alert" className="mt-3 text-sm font-semibold text-[#BA1A1A] dark:text-[#FFB4AB]">
            {imageError}
          </p>
        )}
        {image && (
          <img src={image} alt="Uploaded menu item preview" className="mt-3 h-20 w-20 rounded-lg object-cover" />
        )}
        <button type="submit" disabled={imageProcessing} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#005230] px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60 dark:bg-[#8AD7A7] dark:text-[#003920]">
          <Plus aria-hidden="true" size={18} /> {imageProcessing ? "Processing image..." : "Add Item"}
        </button>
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
                  <div className="border-t border-[#BFC9BF] px-4 py-3 font-mono text-sm font-semibold text-[#005230] dark:border-[#3F4942] dark:text-[#8AD7A7]">
                    {money.format(item.price)}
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
