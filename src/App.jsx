import { useEffect, useRef, useState } from "react";
import DashboardNav from "./components/navigation/DashboardNav";

import About from "./components/about/About";
import DashboardCatalog from "./components/menu/DashboardCatalog";
import ExtractedCheckoutSection from "./components/checkout/CheckoutSection";
import OrderHistory from "./components/history/OrderHistory";
import PendingOrders from "./components/pending/PendingOrders";
import OrdersLoadState from "./components/orders/OrdersLoadState";
import InventoryManagement from "./components/inventory/InventoryManagement";
import SalesReport from "./components/reports/SalesReport";
import MenuManagement from "./components/menu/MenuManagement";
import { branches, defaultBranchId } from "./data/branches";
import { money } from "./utils/money";
import { getMaxServings, getOrderShortage, getUnavailableIngredient } from "./utils/inventory";
import LoginForm from "./components/auth/LoginForm";
import { ConfirmDialog } from "./components/ui/DashboardDialog";
import useOrders from "./hooks/useOrders";
import {
  addIngredient as addIngredientToDatabase,
  addMenuItem as addMenuItemToDatabase,
  loadBranchIds,
  loadBranchStock,
  loadIngredients,
  loadInventoryCategories,
  loadMenu,
  loadRecipes,
  removeMenuItem as removeMenuItemFromDatabase,
  replaceMenuItemRecipe,
  updateMenuItemPrice,
  setBranchStock,
} from "./lib/catalogApi";
import {
  clearOrderHistory,
  completeOrder,
  deletePendingOrder,
  savePendingOrder,
} from "./lib/ordersApi";
import { getSupabaseClient } from "./lib/supabase";

function App() {
  // Keep the theme state here so the navbar can toggle it.
  const [darkMode, setDarkMode] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [operatorRole, setOperatorRole] = useState("");
  const [operatorName, setOperatorName] = useState("");
  const [operatorEmployeeId, setOperatorEmployeeId] = useState(null);
  const [branchDbIds, setBranchDbIds] = useState({});
  const [activeBranchId, setActiveBranchId] = useState(defaultBranchId);
  const activeBranch = branches.find((branch) => branch.id === activeBranchId) || branches[0];
  const canViewReports = Boolean(operatorRole);
  const canManageInventory = operatorRole === "owner";
  const [cart, setCart] = useState([]);
  const [cartNotice, setCartNotice] = useState("");
  const [orderType, setOrderType] = useState("Dine-in");
  const [inventoryByBranch, setInventoryByBranch] = useState({});
  const inventory = inventoryByBranch[activeBranchId] || {};
  const [editingPendingId, setEditingPendingId] = useState(null);
  const [deletePendingId, setDeletePendingId] = useState(null);
  const [clearHistoryScope, setClearHistoryScope] = useState(undefined);
  const [menuData, setMenuData] = useState({ foods: [], drinks: [], desserts: [] });
  const [ingredientsData, setIngredientsData] = useState([]);
  const [inventoryCategoriesData, setInventoryCategoriesData] = useState([]);
  const [recipesData, setRecipesData] = useState([]);
  const [isCatalogLoading, setIsCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState("");
  const [catalogReloadKey, setCatalogReloadKey] = useState(0);
  const [removeMenuItem, setRemoveMenuItem] = useState(null);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [appNotice, setAppNotice] = useState(null);
  const cartNoticeTimer = useRef(null);
  const appNoticeTimer = useRef(null);

  // The navbar uses this value to highlight the selected menu option.
  const [activePage, setActivePage] = useState("FEATURES");

  const {
    orderHistory,
    pendingOrders,
    historyLoading,
    pendingOrdersLoading,
    historyError,
    pendingOrdersError,
    refreshPendingOrders,
    refreshOrderHistory,
  } = useOrders({
    isSignedIn,
    activePage,
    operatorRole,
    activeBranchId,
    branchDbIds,
    menu: menuData,
    branches,
  });

  const cartItemCount = cart.reduce((count, item) => count + item.quantity, 0);
  const cartTotalCents = cart.reduce((total, item) => total + item.price * item.quantity, 0);
  const visiblePendingOrders = pendingOrders.filter(
    (order) => order.branchId === activeBranchId,
  );

  useEffect(() => () => {
    window.clearTimeout(cartNoticeTimer.current);
    window.clearTimeout(appNoticeTimer.current);
  }, []);

  useEffect(() => {
    if (!isSignedIn) return undefined;
    let cancelled = false;

    async function loadCatalog() {
      try {
        const [nextMenu, nextIngredients, nextCategories, nextRecipes, nextBranchDbIds] = await Promise.all([
          loadMenu(),
          loadIngredients(),
          loadInventoryCategories(),
          loadRecipes(),
          loadBranchIds(),
        ]);
        const branchesToLoad = operatorRole === "owner"
          ? branches
          : branches.filter(({ id }) => id === activeBranchId);
        const stockEntries = await Promise.all(branchesToLoad.map(async ({ id }) => {
          const branchDbId = nextBranchDbIds[id];
          if (!branchDbId) throw new Error(`Could not find the database ID for ${id}.`);
          return [id, await loadBranchStock(branchDbId)];
        }));
        if (cancelled) return;

        const stockByBranch = Object.fromEntries(stockEntries.map(([id, stock]) => [
          id,
          Object.fromEntries(nextIngredients.map(({ id: ingredientId }) => [ingredientId, stock[ingredientId] ?? 0])),
        ]));
        setMenuData(nextMenu);
        setIngredientsData(nextIngredients);
        setInventoryCategoriesData(nextCategories);
        setRecipesData(nextRecipes);
        setInventoryByBranch(stockByBranch);
        setBranchDbIds(nextBranchDbIds);
      } catch {
        if (!cancelled) setCatalogError("Could not load restaurant data. Check your connection and database permissions, then retry.");
      } finally {
        if (!cancelled) setIsCatalogLoading(false);
      }
    }

    loadCatalog();
    return () => { cancelled = true; };
  }, [isSignedIn, operatorRole, activeBranchId, catalogReloadKey]);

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

  async function addMenuItem(category, item, recipeRows) {
    const categoryItems = menuData[category] || [];
    if (categoryItems.some((existingItem) => existingItem.name.toLowerCase() === item.name.toLowerCase())) {
      showAppNotice("An item with this name already exists.", "error");
      return false;
    }

    try {
      const categoryName = { foods: "Foods", drinks: "Drinks", desserts: "Desserts" }[category];
      const savedItem = await addMenuItemToDatabase(categoryName, item, recipeRows);
      setMenuData((current) => ({ ...current, [category]: [...current[category], savedItem] }));
      setRecipesData((current) => [...current, ...recipeRows.map((row) => ({ ...row, menuItemName: item.name }))]);
      showAppNotice(`${item.name} added to ${category}`);
      return true;
    } catch (error) {
      showAppNotice(error.message || "Menu item could not be saved.", "error");
      return false;
    }
  }

  async function updateMenuRecipe(itemName, recipeRows) {
    try {
      await replaceMenuItemRecipe(itemName, recipeRows);
      setRecipesData((current) => [
        ...current.filter((row) => row.menuItemName !== itemName),
        ...recipeRows.map((row) => ({ ...row, menuItemName: itemName })),
      ]);
      showAppNotice(`${itemName} recipe updated`);
      return true;
    } catch (error) {
      showAppNotice(error.message || "Recipe could not be saved.", "error");
      return false;
    }
  }

  async function updateMenuPrice(category, item, priceCents) {
    try {
      await updateMenuItemPrice(item, priceCents);
      setMenuData((current) => ({
        ...current,
        [category]: current[category].map((existingItem) =>
          existingItem.name === item.name
            ? { ...existingItem, price: priceCents }
            : existingItem,
        ),
      }));
      setCart((currentCart) =>
        currentCart.map((cartItem) =>
          cartItem.name === item.name
            ? { ...cartItem, price: priceCents }
            : cartItem,
        ),
      );
      showAppNotice(`${item.name} price updated`);
      return true;
    } catch (error) {
      showAppNotice(error.message || "Menu item price could not be saved.", "error");
      return false;
    }
  }

  async function removeMenuItemConfirmed(category, item) {
    try {
      await removeMenuItemFromDatabase(item);
      setMenuData((current) => ({
        ...current,
        [category]: current[category].filter((existingItem) => existingItem.name !== item.name),
      }));
      setRecipesData((current) => current.filter((row) => row.menuItemName !== item.name));
      setCart((currentCart) => currentCart.filter((cartItem) => cartItem.name !== item.name));
      showAppNotice(`${item.name} removed from the menu`);
      return true;
    } catch (error) {
      showAppNotice(error.message || "Menu item could not be removed.", "error");
      return false;
    }
  }

  async function addIngredient(ingredient) {
    if (ingredientsData.some(({ name }) => name.toLowerCase() === ingredient.name.toLowerCase())) {
      showAppNotice("An ingredient with this name already exists.", "error");
      return false;
    }
    try {
      const savedIngredient = await addIngredientToDatabase(ingredient, branchDbIds);
      setIngredientsData((current) => [...current, savedIngredient]);
      setInventoryByBranch((current) => Object.fromEntries(branches.map(({ id }) => [
        id,
        { ...(current[id] || {}), [savedIngredient.id]: 0 },
      ])));
      showAppNotice(`${savedIngredient.name} added`);
      return true;
    } catch (error) {
      showAppNotice(error.message || "Ingredient could not be saved.", "error");
      return false;
    }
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
          onLogin={({ role, username, branchId, employeeId, branchDbId }) => {
            setOperatorRole(role);
            setOperatorName(username);
            setOperatorEmployeeId(employeeId);
            setBranchDbIds((current) => ({ ...current, [branchId]: branchDbId }));
            setActiveBranchId(branchId);
            setCatalogError("");
            setIsCatalogLoading(true);
            setIsSignedIn(true);
          }}
        />
      ) : isCatalogLoading ? (
        <main className="grid min-h-screen place-items-center bg-[#F7FAF4] p-6 text-[#181D19] dark:bg-[#101411] dark:text-[#E0E3DE]">
          <p role="status" className="text-sm font-semibold">Loading restaurant data...</p>
        </main>
      ) : catalogError ? (
        <main className="grid min-h-screen place-items-center bg-[#F7FAF4] p-6 text-[#181D19] dark:bg-[#101411] dark:text-[#E0E3DE]">
          <section className="flex max-w-md flex-col items-center gap-4 text-center">
            <p role="alert" className="text-sm font-semibold">{catalogError}</p>
            <button
              type="button"
              onClick={() => {
                setCatalogError("");
                setIsCatalogLoading(true);
                setCatalogReloadKey((current) => current + 1);
              }}
              className="min-h-10 rounded bg-[#005230] px-4 text-sm font-semibold text-white dark:bg-[#8AD7A7] dark:text-[#003920]"
            >
              Retry
            </button>
          </section>
        </main>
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
              orderType={orderType}
              canIncreaseQuantity={(itemName) => getMaxServings(itemName, inventory, cart, recipesData) > 0}
              onQuantityChange={changeQuantity}
              onRemove={(itemName) =>
                setCart((currentCart) =>
                  currentCart.filter((item) => item.name !== itemName),
                )
              }
              onClear={() => setCart([])}
              onComplete={async (completedOrder) => {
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

                let savedOrder;
                try {
                  savedOrder = await completeOrder({
                    branchDbId: branchDbIds[activeBranchId],
                    employeeId: operatorEmployeeId,
                    items: completedOrder.items,
                    paymentMethod: completedOrder.paymentMethod,
                    orderDiscount: completedOrder.orderDiscount,
                    pwdSeniorDiscount: completedOrder.pwdSeniorDiscount,
                    pendingOrderId: editingPendingId,
                    amountPaidCents: completedOrder.amountPaidCents,
                    orderType: completedOrder.orderType,
                    branchId: activeBranchId,
                    branchName: activeBranch.name,
                  });
                } catch (error) {
                  showAppNotice(`${error.message || "Payment failed."} Payment was not completed.`, "error");
                  return false;
                }

                try {
                  const reloadedStock = await loadBranchStock(branchDbIds[activeBranchId]);
                  setInventoryByBranch((current) => ({
                    ...current,
                    [activeBranchId]: Object.fromEntries(ingredientsData.map(({ id }) => [id, reloadedStock[id] ?? 0])),
                  }));
                } catch (error) {
                  showAppNotice(`Payment completed, but stock could not be refreshed: ${error.message}`, "error");
                }
                setCart([]);
                if (editingPendingId) {
                  await refreshPendingOrders();
                  setEditingPendingId(null);
                }
                await refreshOrderHistory();
                return savedOrder;
              }}
              onSavePending={async () => {
                try {
                  await savePendingOrder({
                    branchDbId: branchDbIds[activeBranchId],
                    employeeId: operatorEmployeeId,
                    items: cart,
                    pendingOrderId: editingPendingId,
                    orderType,
                  });
                  setCart([]);
                  setEditingPendingId(null);
                  await refreshPendingOrders();
                  navigateTo("PENDING");
                } catch (error) {
                  showAppNotice(error.message || "Pending order could not be saved.", "error");
                }
              }}
              onBack={backToMenu}
            />
          ) : activePage === "PENDING" ? (
            pendingOrdersLoading || pendingOrdersError ? (
              <OrdersLoadState
                loading={pendingOrdersLoading}
                error={pendingOrdersError}
                onRetry={refreshPendingOrders}
              />
            ) : (
              <PendingOrders
                orders={visiblePendingOrders}
                onResume={(order) => {
                  setCart(order.items);
                  setOrderType(order.orderType || "Dine-in");
                  setEditingPendingId(order.id);
                  navigateTo("CHECKOUT");
                }}
                onDelete={(orderId) => setDeletePendingId(orderId)}
              />
            )
          ) : activePage === "INVENTORY" && canManageInventory ? (
            <InventoryManagement
              key={activeBranchId}
              ingredients={ingredientsData}
              categories={inventoryCategoriesData}
              inventory={inventory}
              branchName={activeBranch.name}
              onSetStock={async (ingredientId, quantity) => {
                try {
                  const savedQuantity = await setBranchStock({
                    branchDbId: branchDbIds[activeBranchId],
                    ingredientId,
                    quantityOnHand: quantity,
                    employeeId: operatorEmployeeId,
                  });
                  setInventoryByBranch((current) => ({
                    ...current,
                    [activeBranchId]: { ...current[activeBranchId], [ingredientId]: savedQuantity },
                  }));
                  showAppNotice("Ingredient stock updated");
                  return true;
                } catch (error) {
                  showAppNotice(error.message || "Inventory could not be saved.", "error");
                  return false;
                }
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
              onSavePrice={updateMenuPrice}
              onRequestRemove={(category, item) => setRemoveMenuItem({ category, item })}
            />
          ) : activePage === "REPORTS" && canViewReports ? (
            historyLoading || historyError ? (
              <OrdersLoadState loading={historyLoading} error={historyError} onRetry={refreshOrderHistory} />
            ) : (
              <SalesReport
                orders={orderHistory}
                menu={menuData}
                branches={branches}
                activeBranchId={activeBranchId}
                canViewAllBranches={operatorRole === "owner"}
              />
            )
          ) : activePage === "HISTORY" && canViewReports ? (
            historyLoading || historyError ? (
              <OrdersLoadState loading={historyLoading} error={historyError} onRetry={refreshOrderHistory} />
            ) : (
              <OrderHistory
                orders={orderHistory}
                branches={branches}
                canViewAllBranches={operatorRole === "owner"}
                activeBranchId={activeBranchId}
                onClear={(branchId) => setClearHistoryScope(branchId)}
              />
            )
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
              orderType={orderType}
              onOrderTypeChange={setOrderType}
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
            onConfirm={async () => {
              try {
                await deletePendingOrder(deletePendingId);
                setDeletePendingId(null);
                await refreshPendingOrders();
                showAppNotice("Pending order deleted", "success");
              } catch (error) {
                showAppNotice(error.message || "Pending order could not be deleted.", "error");
              }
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
            onConfirm={async () => {
              const { error } = await getSupabaseClient().auth.signOut();
              if (error) {
                showAppNotice("Could not sign out. Please try again.", "error");
                return;
              }
              setCart([]);
              setEditingPendingId(null);
              setLogoutConfirmOpen(false);
              setOperatorRole("");
              setOperatorName("");
              setOperatorEmployeeId(null);
              setBranchDbIds({});
              setIsCatalogLoading(false);
              setCatalogError("");
              setActiveBranchId(defaultBranchId);
              setActivePage("FEATURES");
              setIsSignedIn(false);
            }}
          />
          <ConfirmDialog
            open={clearHistoryScope !== undefined}
            title={clearHistoryScope ? `Clear ${branches.find((branch) => branch.id === clearHistoryScope)?.name || "branch"} history?` : "Clear all order history?"}
            message={clearHistoryScope
              ? "Completed orders for this branch will be permanently removed from the database."
              : "Completed orders from both branches will be permanently removed from the database."}
            confirmLabel="Clear history"
            onCancel={() => setClearHistoryScope(undefined)}
            onConfirm={async () => {
              try {
                const branchDbId = clearHistoryScope ? branchDbIds[clearHistoryScope] : null;
                await clearOrderHistory(branchDbId);
                setClearHistoryScope(undefined);
                await refreshOrderHistory();
                showAppNotice("Order history cleared", "success");
              } catch (error) {
                showAppNotice(error.message || "Order history could not be cleared.", "error");
                setClearHistoryScope(undefined);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}

export default App;
