import { useEffect, useRef, useState } from "react";
import DashboardNav from "./components/navigation/DashboardNav";

import About from "./components/about/About";
import DashboardCatalog from "./components/menu/DashboardCatalog";
import ExtractedCheckoutSection from "./components/checkout/CheckoutSection";
import OrderHistory from "./components/history/OrderHistory";
import PendingOrders from "./components/pending/PendingOrders";
import InventoryManagement from "./components/inventory/InventoryManagement";
import SalesReport from "./components/reports/SalesReport";
import MenuManagement from "./components/menu/MenuManagement";
import { menu } from "./data/menuData";
import { branches, defaultBranchId } from "./data/branches";
import { money } from "./utils/money";
import { deductOrderIngredients, getMaxServings, getOrderShortage, getUnavailableIngredient } from "./utils/inventory";
import { defaultInventoryByBranch, ingredientCategories, ingredients as defaultIngredients, recipes as defaultRecipes } from "./data/inventoryData";
import LoginForm from "./components/auth/LoginForm";
import { ConfirmDialog } from "./components/ui/DashboardDialog";

function loadMenu() {
  try {
    const savedMenu = JSON.parse(localStorage.getItem("rd-menu") || "null");
    if (!savedMenu || typeof savedMenu !== "object") return menu;

    return {
      foods: Array.isArray(savedMenu.foods) ? savedMenu.foods : menu.foods,
      drinks: Array.isArray(savedMenu.drinks) ? savedMenu.drinks : menu.drinks,
      desserts: Array.isArray(savedMenu.desserts) ? savedMenu.desserts : menu.desserts,
    };
  } catch (error) {
    console.error("Could not load saved menu.", error);
    return menu;
  }
}

function loadOrders(storageKey) {
  try {
    const savedOrders = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(savedOrders)) return [];
    return savedOrders.map((order) => ({
      ...order,
      branchId: order.branchId || defaultBranchId,
    }));
  } catch (error) {
    console.error(`Could not load ${storageKey}.`, error);
    return [];
  }
}

function loadSavedArray(storageKey, fallback) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    return Array.isArray(saved) ? saved : fallback;
  } catch (error) {
    console.error(`Could not load ${storageKey}; using starting data.`, error);
    return fallback;
  }
}

function loadRecipes() {
  const savedRecipes = loadSavedArray("rd-recipes", null);
  if (savedRecipes) return savedRecipes;
  try {
    localStorage.setItem("rd-recipes", JSON.stringify(defaultRecipes));
  } catch (error) {
    console.error("Could not save starting recipes.", error);
  }
  return defaultRecipes;
}

function migrateIngredientCategories(savedIngredients) {
  const defaultsById = new Map(defaultIngredients.map((ingredient) => [ingredient.id, ingredient]));
  const defaultsByName = new Map(defaultIngredients.map((ingredient) => [ingredient.name.toLowerCase(), ingredient]));
  return savedIngredients.map((ingredient) => {
    const defaultIngredient = defaultsById.get(ingredient.id)
      || defaultsByName.get(String(ingredient.name || "").toLowerCase());
    const category = ingredientCategories.includes(ingredient.category)
      ? ingredient.category
      : defaultIngredient?.category || "Others";
    return ingredient.category === category ? ingredient : { ...ingredient, category };
  });
}

function loadIngredients() {
  const savedIngredients = loadSavedArray("rd-ingredients", null);
  const normalizedIngredients = savedIngredients
    ? migrateIngredientCategories(savedIngredients)
    : defaultIngredients;
  try {
    localStorage.setItem("rd-ingredients", JSON.stringify(normalizedIngredients));
  } catch (error) {
    console.error("Could not save ingredient categories.", error);
  }
  return normalizedIngredients;
}

function loadInventoryByBranch() {
  try {
    const savedByBranch = JSON.parse(localStorage.getItem("rd-inventory-by-branch") || "null");
    const savedIngredients = loadSavedArray("rd-ingredients", defaultIngredients);
    const knownIngredients = [...defaultIngredients, ...savedIngredients.filter(
      ({ id }) => !defaultIngredients.some((ingredient) => ingredient.id === id),
    )];
    const ingredientIds = new Set(knownIngredients.map(({ id }) => id));
    const branchValues = Object.values(savedByBranch || {}).filter(
      (value) => value && typeof value === "object" && !Array.isArray(value),
    );
    const hasIngredientKeys = branchValues.some((value) =>
      Object.keys(value).some((key) => ingredientIds.has(key)),
    );
    const hasLegacyKeys = branchValues.some((value) =>
      Object.keys(value).some((key) => !ingredientIds.has(key)),
    );
    const isLegacyInventory = hasLegacyKeys && !hasIngredientKeys;
    const inventorySource = isLegacyInventory ? null : savedByBranch;
    const normalized = Object.fromEntries(
      branches.map(({ id }) => {
        const savedStock = inventorySource?.[id];
        return [id, Object.fromEntries(knownIngredients.map(({ id: ingredientId }) => {
          const startingQuantity = defaultInventoryByBranch[id]?.[ingredientId] ?? 0;
          const savedQuantity = savedStock?.[ingredientId];
          return [ingredientId, Number.isFinite(savedQuantity) && savedQuantity >= 0 ? savedQuantity : startingQuantity];
        }))];
      }),
    );
    if (isLegacyInventory || !savedByBranch) {
      localStorage.setItem("rd-inventory-by-branch", JSON.stringify(normalized));
    }
    return normalized;
  } catch (error) {
    console.error("Could not load saved inventory; using starting stock.", error);
    return defaultInventoryByBranch;
  }
}

function App() {
  // Keep the theme state here so the navbar can toggle it.
  const [darkMode, setDarkMode] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [operatorRole, setOperatorRole] = useState("");
  const [operatorName, setOperatorName] = useState("");
  const [activeBranchId, setActiveBranchId] = useState(defaultBranchId);
  const activeBranch = branches.find((branch) => branch.id === activeBranchId) || branches[0];
  const canViewReports = operatorRole === "owner";
  const canManageInventory = operatorRole === "owner";
  const [cart, setCart] = useState([]);
  const [cartNotice, setCartNotice] = useState("");
  const [orderHistory, setOrderHistory] = useState(() => loadOrders("rd-order-history"));
  const [pendingOrders, setPendingOrders] = useState(() => loadOrders("rd-pending-orders"));
  const [inventoryByBranch, setInventoryByBranch] = useState(loadInventoryByBranch);
  const inventory = inventoryByBranch[activeBranchId] || defaultInventoryByBranch[activeBranchId];
  const [editingPendingId, setEditingPendingId] = useState(null);
  const [deletePendingId, setDeletePendingId] = useState(null);
  const [clearHistoryScope, setClearHistoryScope] = useState(undefined);
  const [menuData, setMenuData] = useState(loadMenu);
  const [ingredientsData, setIngredientsData] = useState(loadIngredients);
  const [recipesData, setRecipesData] = useState(loadRecipes);
  const [removeMenuItem, setRemoveMenuItem] = useState(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [appNotice, setAppNotice] = useState(null);
  const cartNoticeTimer = useRef(null);
  const appNoticeTimer = useRef(null);

  // The navbar uses this value to highlight the selected menu option.
  const [activePage, setActivePage] = useState("FEATURES");

  const cartItemCount = cart.reduce((count, item) => count + item.quantity, 0);
  const cartTotalCents = cart.reduce(
    (total, item) => total + Math.round(item.price * 100) * item.quantity,
    0,
  );
  const visiblePendingOrders = pendingOrders.filter(
    (order) => order.branchId === activeBranchId,
  );

  useEffect(() => () => {
    window.clearTimeout(cartNoticeTimer.current);
    window.clearTimeout(appNoticeTimer.current);
  }, []);

  function showAppNotice(message, tone = "success") {
    window.clearTimeout(appNoticeTimer.current);
    setAppNotice({ message, tone });
    appNoticeTimer.current = window.setTimeout(() => setAppNotice(null), 2800);
  }

  function addToCart(item) {
    if (getMaxServings(item.name, inventory, cart, recipesData) <= 0) {
      const missingIngredient = getUnavailableIngredient(item.name, inventory, cart, recipesData, ingredientsData);
      showAppNotice(
        missingIngredient ? `Not enough ${missingIngredient.name} for ${item.name}` : `No recipe is set for ${item.name}`,
        "error",
      );
      return;
    }

    setCart((currentCart) => {
      const existingItem = currentCart.find(
        (cartItem) => cartItem.name === item.name,
      );

      if (existingItem) {
        return currentCart.map((cartItem) =>
          cartItem.name === item.name
            ? { ...cartItem, quantity: cartItem.quantity + 1 }
            : cartItem,
        );
      }

      return [...currentCart, { ...item, quantity: 1 }];
    });
    window.clearTimeout(cartNoticeTimer.current);
    setCartNotice(`${item.name} added to your order`);
    cartNoticeTimer.current = window.setTimeout(() => {
      setCartNotice("");
    }, 2500);
  }

  function changeQuantity(itemName, change) {
    const item = cart.find((cartItem) => cartItem.name === itemName);
    if (change > 0 && item && getMaxServings(itemName, inventory, cart, recipesData) <= 0) {
      const missingIngredient = getUnavailableIngredient(itemName, inventory, cart, recipesData, ingredientsData);
      showAppNotice(
        missingIngredient ? `Not enough ${missingIngredient.name} for ${itemName}` : `No recipe is set for ${itemName}`,
        "error",
      );
      return;
    }

    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.name === itemName
            ? { ...item, quantity: item.quantity + change }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }

  function saveMenuAndRecipes(nextMenu, nextRecipes) {
    let previousMenu;
    let previousRecipes;
    try {
      previousMenu = localStorage.getItem("rd-menu");
      previousRecipes = localStorage.getItem("rd-recipes");
      localStorage.setItem("rd-menu", JSON.stringify(nextMenu));
      localStorage.setItem("rd-recipes", JSON.stringify(nextRecipes));
      setMenuData(nextMenu);
      setRecipesData(nextRecipes);
      return true;
    } catch (error) {
      console.error("Could not save menu and recipe changes.", error);
      try {
        if (previousMenu !== undefined) {
          if (previousMenu === null) localStorage.removeItem("rd-menu");
          else localStorage.setItem("rd-menu", previousMenu);
        }
        if (previousRecipes !== undefined) {
          if (previousRecipes === null) localStorage.removeItem("rd-recipes");
          else localStorage.setItem("rd-recipes", previousRecipes);
        }
      } catch (rollbackError) {
        console.error("Could not roll back partially saved menu changes.", rollbackError);
      }
      showAppNotice("Menu and recipe changes could not be saved.", "error");
      return false;
    }
  }

  function addMenuItem(category, item, recipeRows) {
    const categoryItems = menuData[category] || [];
    if (categoryItems.some((existingItem) => existingItem.name.toLowerCase() === item.name.toLowerCase())) {
      showAppNotice("An item with this name already exists.", "error");
      return;
    }

    const nextRecipes = [...recipesData, ...recipeRows.map((row) => ({ ...row, menuItemName: item.name }))];
    if (saveMenuAndRecipes({ ...menuData, [category]: [...categoryItems, item] }, nextRecipes)) {
      showAppNotice(`${item.name} added to ${category}`);
    }
  }

  function updateMenuRecipe(itemName, recipeRows) {
    const nextRecipes = [
      ...recipesData.filter((row) => row.menuItemName !== itemName),
      ...recipeRows.map((row) => ({ ...row, menuItemName: itemName })),
    ];
    if (saveMenuAndRecipes(menuData, nextRecipes)) showAppNotice(`${itemName} recipe updated`);
  }

  function removeMenuItemConfirmed(category, item) {
    const nextMenu = {
      ...menuData,
      [category]: (menuData[category] || []).filter((existingItem) => existingItem.name !== item.name),
    };

    const nextRecipes = recipesData.filter((row) => row.menuItemName !== item.name);
    if (saveMenuAndRecipes(nextMenu, nextRecipes)) {
      setCart((currentCart) => currentCart.filter((cartItem) => cartItem.name !== item.name));
      showAppNotice(`${item.name} removed from the menu`);
    }
  }

  function addIngredient(ingredient) {
    if (ingredientsData.some(({ name }) => name.toLowerCase() === ingredient.name.toLowerCase())) {
      showAppNotice("An ingredient with this name already exists.", "error");
      return;
    }
    const nextIngredients = [...ingredientsData, ingredient];
    const nextInventoryByBranch = Object.fromEntries(branches.map(({ id }) => [
      id,
      { ...(inventoryByBranch[id] || {}), [ingredient.id]: 0 },
    ]));
    try {
      localStorage.setItem("rd-ingredients", JSON.stringify(nextIngredients));
      localStorage.setItem("rd-inventory-by-branch", JSON.stringify(nextInventoryByBranch));
    } catch (error) {
      console.error("Could not save the new ingredient.", error);
      showAppNotice("Ingredient could not be saved.", "error");
      return;
    }
    setIngredientsData(nextIngredients);
    setInventoryByBranch(nextInventoryByBranch);
    showAppNotice(`${ingredient.name} added`);
  }

  function navigateTo(label) {
    if ((label === "HISTORY" || label === "REPORTS") && !canViewReports) {
      return;
    }
    if (label === "INVENTORY" && !canManageInventory) {
      return;
    }
    if (label === "MENU-MANAGEMENT" && operatorRole !== "owner") {
      return;
    }

    setActivePage(label);

    if (
      label === "CHECKOUT" ||
      label === "ABOUT" ||
      label === "HISTORY" ||
      label === "REPORTS" ||
      label === "PENDING" ||
      label === "INVENTORY" ||
      label === "MENU-MANAGEMENT"
    ) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    window.requestAnimationFrame(() => {
      const sectionId = label === "DESERTS" ? "deserts" : label.toLowerCase();
      document
        .getElementById(sectionId)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function saveInventoryByBranch(nextInventoryByBranch, errorMessage) {
    try {
      localStorage.setItem(
        "rd-inventory-by-branch",
        JSON.stringify(nextInventoryByBranch),
      );
    } catch (error) {
      console.error("Could not save inventory changes.", error);
      showAppNotice(errorMessage, "error");
      return false;
    }
    setInventoryByBranch(nextInventoryByBranch);
    return true;
  }

  function openCheckout() {
    navigateTo("CHECKOUT");
  }

  function backToMenu() {
    setActivePage("FOODS");

    window.requestAnimationFrame(() => {
      document
        .getElementById("foods")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  return (
    // Tailwind dark-mode styles activate when this wrapper has the "dark" class.
    <div className={darkMode ? "dark" : ""}>
      {!isSignedIn ? (
        <LoginForm
          darkMode={darkMode}
          toggleDark={() => setDarkMode((current) => !current)}
          onLogin={({ role, username, branchId }) => {
            setOperatorRole(role);
            setOperatorName(username);
            setActiveBranchId(branchId);
            setIsSignedIn(true);
          }}
        />
      ) : (
        <div className="min-h-screen overflow-x-hidden bg-[#F7FAF4] text-[#181D19] transition-colors dark:bg-[#101411] dark:text-[#E0E3DE] md:pl-60">
          <DashboardNav
            darkMode={darkMode}
            toggleDark={() => setDarkMode((current) => !current)}
            activePage={activePage}
            onNavigate={navigateTo}
            cartCount={cartItemCount}
            operatorRole={operatorRole}
            operatorName={operatorName}
            branchName={activeBranch.name}
            onLogout={() => setLogoutConfirmOpen(true)}
          />

          {appNotice && (
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="fixed right-4 top-4 z-[70] flex max-w-sm items-center gap-3 rounded-lg border border-[#BFC9BF] bg-white px-4 py-3 shadow-lg shadow-[#181D19]/10 dark:border-[#3F4942] dark:bg-[#181D19] md:right-6"
            >
              <span
                aria-hidden="true"
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-semibold ${appNotice.tone === "error" ? "bg-[#FFDAD6] text-[#93000A] dark:bg-[#93000A] dark:text-[#FFDAD6]" : "bg-[#C8E7D0] text-[#1B3626] dark:bg-[#314D3B] dark:text-[#CBEAD2]"}`}
              >
                {appNotice.tone === "error" ? "!" : "✓"}
              </span>
              <p className="text-sm font-semibold text-[#181D19] dark:text-[#E0E3DE]">
                {appNotice.message}
              </p>
            </div>
          )}

          {cartNotice && (
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="fixed left-4 right-4 top-4 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-lg border border-[#BFC9BF] bg-white px-4 py-3 shadow-lg shadow-[#181D19]/10 dark:border-[#3F4942] dark:bg-[#181D19] sm:left-auto sm:right-6 md:left-[272px] md:right-6"
            >
              <span
                aria-hidden="true"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#C8E7D0] text-sm font-semibold text-[#1B3626] dark:bg-[#314D3B] dark:text-[#CBEAD2]"
              >
                ✓
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
                  Current order
                </p>
                <p className="mt-0.5 truncate text-sm font-semibold text-[#181D19] dark:text-[#E0E3DE]">
                  {cartNotice}
                </p>
              </div>
            </div>
          )}

          {cartItemCount > 0 && activePage !== "CHECKOUT" && (
            <div
              role="region"
              aria-label="Current order"
              className="fixed bottom-4 left-4 right-4 z-40 mx-auto flex max-w-xl items-center justify-between gap-4 rounded-lg border border-[#BFC9BF] bg-white px-4 py-3 shadow-lg shadow-[#181D19]/10 dark:border-[#3F4942] dark:bg-[#181D19] md:left-[272px]"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#496552] dark:text-[#AFCEB7]">
                  Current order
                </p>
                <p className="mt-1 truncate text-sm font-semibold text-[#181D19] dark:text-[#E0E3DE]">
                  {cartItemCount} {cartItemCount === 1 ? "item" : "items"} ·{" "}
                  {money.format(cartTotalCents / 100)}
                </p>
              </div>
              <button
                type="button"
                onClick={openCheckout}
                className="min-h-10 shrink-0 rounded-lg bg-[#005230] px-4 text-sm font-semibold text-white transition hover:bg-[#1B6B44] focus:outline-none focus:ring-2 focus:ring-[#005230]/30 dark:bg-[#8AD7A7] dark:text-[#003920] dark:hover:bg-[#AFCEB7]"
              >
                Check orders
              </button>
            </div>
          )}

          {activePage === "CHECKOUT" ? (
            <ExtractedCheckoutSection
              cart={cart}
              operatorRole={operatorRole}
              branchId={activeBranchId}
              branchName={activeBranch.name}
              canIncreaseQuantity={(itemName) => getMaxServings(itemName, inventory, cart, recipesData) > 0}
              onQuantityChange={changeQuantity}
              onRemove={(itemName) =>
                setCart((currentCart) =>
                  currentCart.filter((item) => item.name !== itemName),
                )
              }
              onClear={() => setCart([])}
              onComplete={(completedOrder) => {
                const itemWithoutRecipe = completedOrder.items.find(
                  (item) => !recipesData.some((row) => row.menuItemName === item.name),
                );
                if (itemWithoutRecipe) {
                  showAppNotice(`No recipe is set for ${itemWithoutRecipe.name}. Payment was not completed.`, "error");
                  return false;
                }
                const unavailableIngredient = getOrderShortage(
                  completedOrder.items,
                  inventory,
                  recipesData,
                  ingredientsData,
                );
                if (unavailableIngredient) {
                  showAppNotice(
                    `Not enough ${unavailableIngredient.name} in stock. Update the order or inventory.`,
                    "error",
                  );
                  return false;
                }

                const updatedInventory = deductOrderIngredients(completedOrder.items, inventory, recipesData);
                const updatedInventoryByBranch = {
                  ...inventoryByBranch,
                  [activeBranchId]: updatedInventory,
                };
                const updatedHistory = [completedOrder, ...orderHistory];
                let previousInventory;
                let previousHistory;
                try {
                  previousInventory = localStorage.getItem("rd-inventory-by-branch");
                  previousHistory = localStorage.getItem("rd-order-history");
                  localStorage.setItem(
                    "rd-inventory-by-branch",
                    JSON.stringify(updatedInventoryByBranch),
                  );
                  localStorage.setItem(
                    "rd-order-history",
                    JSON.stringify(updatedHistory),
                  );
                } catch (error) {
                  console.error("Could not save the completed order.", error);
                  try {
                    if (previousInventory !== undefined) {
                      if (previousInventory === null) localStorage.removeItem("rd-inventory-by-branch");
                      else localStorage.setItem("rd-inventory-by-branch", previousInventory);
                    }
                    if (previousHistory !== undefined) {
                      if (previousHistory === null) localStorage.removeItem("rd-order-history");
                      else localStorage.setItem("rd-order-history", previousHistory);
                    }
                  } catch (rollbackError) {
                    console.error("Could not roll back a partially saved order.", rollbackError);
                  }
                  showAppNotice("The order could not be saved. Payment was not completed.", "error");
                  return false;
                }
                setInventoryByBranch(updatedInventoryByBranch);
                setOrderHistory(updatedHistory);
                setCart([]);
                if (editingPendingId) {
                  setPendingOrders((currentOrders) => {
                    const updatedOrders = currentOrders.filter((order) => order.id !== editingPendingId);
                    localStorage.setItem("rd-pending-orders", JSON.stringify(updatedOrders));
                    return updatedOrders;
                  });
                  setEditingPendingId(null);
                }

                return true;
              }}
              onSavePending={() => {
                const now = new Date();
                const pendingOrder = {
                  id: editingPendingId || `pending-${now.getTime()}`,
                  orderNumber: editingPendingId
                    ? pendingOrders.find((order) => order.id === editingPendingId)?.orderNumber
                    : `PENDING-${now.getTime()}`,
                  createdAt: now.toLocaleString(),
                  branchId: activeBranchId,
                  items: cart.map((item) => ({ ...item })),
                  totalCents: cart.reduce(
                    (total, item) => total + Math.round(item.price * 100) * item.quantity,
                    0,
                  ),
                };
                setPendingOrders((currentOrders) => {
                  const updatedOrders = editingPendingId
                    ? currentOrders.map((order) => order.id === editingPendingId ? pendingOrder : order)
                    : [pendingOrder, ...currentOrders];
                  localStorage.setItem("rd-pending-orders", JSON.stringify(updatedOrders));
                  return updatedOrders;
                });
                setCart([]);
                setEditingPendingId(null);
                navigateTo("PENDING");
              }}
              onBack={backToMenu}
            />
          ) : activePage === "PENDING" ? (
            <PendingOrders
              orders={visiblePendingOrders}
              onResume={(order) => {
                setCart(order.items);
                setEditingPendingId(order.id);
                navigateTo("CHECKOUT");
              }}
              onDelete={(orderId) => setDeletePendingId(orderId)}
            />
          ) : activePage === "INVENTORY" && canManageInventory ? (
            <InventoryManagement
              key={activeBranchId}
              ingredients={ingredientsData}
              inventory={inventory}
              branchName={activeBranch.name}
              onSetStock={(ingredientId, quantity) => {
                const updatedInventory = { ...inventory, [ingredientId]: quantity };
                const updatedInventoryByBranch = {
                  ...inventoryByBranch,
                  [activeBranchId]: updatedInventory,
                };
                if (!saveInventoryByBranch(updatedInventoryByBranch, "Inventory could not be saved.")) return;
                showAppNotice("Ingredient stock updated");
              }}
              onAddIngredient={addIngredient}
            />
          ) : activePage === "MENU-MANAGEMENT" && operatorRole === "owner" ? (
            <MenuManagement
              menu={menuData}
              ingredients={ingredientsData}
              recipes={recipesData}
              onSave={addMenuItem}
              onSaveRecipe={updateMenuRecipe}
              onRequestRemove={(category, item) => setRemoveMenuItem({ category, item })}
            />
          ) : activePage === "REPORTS" && canViewReports ? (
            <SalesReport
              orders={orderHistory}
              menu={menuData}
              branches={branches}
              activeBranchId={activeBranchId}
              canViewAllBranches={operatorRole === "owner"}
            />
          ) : activePage === "HISTORY" && canViewReports ? (
            <OrderHistory
              orders={orderHistory}
              branches={branches}
              canViewAllBranches={operatorRole === "owner"}
              activeBranchId={activeBranchId}
              onClear={(branchId) => setClearHistoryScope(branchId)}
            />
          ) : activePage === "ABOUT" ? (
            <About onBack={() => navigateTo("FEATURES")} />
          ) : (
            <DashboardCatalog
              activePage={activePage}
              menu={menuData}
              inventory={inventory}
              recipes={recipesData}
              cart={cart}
              cartCount={cartItemCount}
              onAdd={addToCart}
              onCheckout={openCheckout}
            />
          )}

          <ConfirmDialog
            open={deletePendingId !== null}
            title="Delete pending order?"
            message="This order will be removed from pending orders and cannot be restored."
            confirmLabel="Delete order"
            onCancel={() => setDeletePendingId(null)}
            onConfirm={() => {
              setPendingOrders((currentOrders) => {
                const updatedOrders = currentOrders.filter((order) => order.id !== deletePendingId);
                localStorage.setItem("rd-pending-orders", JSON.stringify(updatedOrders));
                return updatedOrders;
              });
              setDeletePendingId(null);
              showAppNotice("Pending order deleted", "success");
            }}
          />
          <ConfirmDialog
            open={removeMenuItem !== null}
            title="Remove menu item?"
            message={removeMenuItem ? `${removeMenuItem.item.name} will be removed from the menu.` : ""}
            confirmLabel="Remove item"
            onCancel={() => setRemoveMenuItem(null)}
            onConfirm={() => {
              if (removeMenuItem) {
                removeMenuItemConfirmed(removeMenuItem.category, removeMenuItem.item);
              }
              setRemoveMenuItem(null);
            }}
          />
          <ConfirmDialog
            open={logoutConfirmOpen}
            title="Log out?"
            message="Your current sign-in session will end. Unsaved cart items will be cleared."
            confirmLabel="Log out"
            onCancel={() => setLogoutConfirmOpen(false)}
            onConfirm={() => {
              setCart([]);
              setEditingPendingId(null);
              setLogoutConfirmOpen(false);
              setOperatorRole("");
              setOperatorName("");
              setActiveBranchId(defaultBranchId);
              setActivePage("FEATURES");
              setIsSignedIn(false);
            }}
          />
          <ConfirmDialog
            open={clearHistoryScope !== undefined}
            title={clearHistoryScope ? `Clear ${branches.find((branch) => branch.id === clearHistoryScope)?.name || "branch"} history?` : "Clear all order history?"}
            message={clearHistoryScope
              ? "Completed orders for this branch will be permanently removed from this browser."
              : "Completed orders from both branches will be permanently removed from this browser."}
            confirmLabel="Clear history"
            onCancel={() => setClearHistoryScope(undefined)}
            onConfirm={() => {
              const updatedHistory = clearHistoryScope
                ? orderHistory.filter((order) => order.branchId !== clearHistoryScope)
                : [];
              try {
                localStorage.setItem("rd-order-history", JSON.stringify(updatedHistory));
              } catch (error) {
                console.error("Could not clear order history.", error);
                showAppNotice("Order history could not be cleared.", "error");
                setClearHistoryScope(undefined);
                return;
              }
              setOrderHistory(updatedHistory);
              setClearHistoryScope(undefined);
              showAppNotice("Order history cleared", "success");
            }}
          />
        </div>
      )}
    </div>
  );
}

export default App;
