const menuCategoryKeys = {
  Foods: "foods",
  Drinks: "drinks",
  Desserts: "desserts",
};

export function pesosToCents(amount) {
  return Math.round(Number(amount) * 100);
}

export function normalizeOrderType(orderType) {
  return orderType === "Takeout" ? "Takeout" : "Dine-in";
}

export function orderTypeId(orderType) {
  return normalizeOrderType(orderType) === "Takeout" ? 2 : 1;
}

export function centsToPesos(amount) {
  return Number(amount) / 100;
}

export function mapLocalOrderPrices(order) {
  if (order.priceUnit === "cents") return order;
  return {
    ...order,
    priceUnit: "cents",
    items: (order.items || []).map((item) => ({
      ...item,
      price: pesosToCents(item.price),
    })),
  };
}

function getRelationRows(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

function getBranchLookup(branchDbIds, branchList) {
  const branchIdByDatabaseId = new Map(
    Object.entries(branchDbIds).map(([branchId, databaseId]) => [String(databaseId), branchId]),
  );
  const branchNameById = new Map(branchList.map(({ id, name }) => [id, name]));
  return { branchIdByDatabaseId, branchNameById };
}

export function toCompleteOrderRpcParams({
  branchDbId,
  employeeId,
  items,
  paymentMethod,
  orderDiscount,
  pwdSeniorDiscount,
  pendingOrderId,
  amountPaidCents,
}) {
  return {
    p_branch_id: branchDbId,
    p_employee_id: employeeId,
    p_items: items.map(({ name, quantity }) => ({ name, quantity })),
    p_payment_method: paymentMethod,
    p_order_discount: Boolean(orderDiscount),
    p_pwd_senior_discount: Boolean(pwdSeniorDiscount),
    ...(pendingOrderId == null ? {} : { p_pending_order_id: pendingOrderId }),
    p_amount_paid: centsToPesos(amountPaidCents),
  };
}

export function mapCompletedOrderResult(result, { items, paymentMethod, operatorRole, branchId, branchName, orderType }) {
  const completedAt = new Date();
  return {
    orderNumber: result.order_number,
    completedAt: completedAt.toLocaleString(),
    completedAtIso: completedAt.toISOString(),
    items: items.map((item) => ({ ...item })),
    subtotalCents: pesosToCents(result.subtotal),
    orderDiscountCents: pesosToCents(result.order_discount),
    pwdSeniorDiscountCents: pesosToCents(result.pwd_senior_discount),
    discountCents: pesosToCents(result.discount),
    totalCents: pesosToCents(result.total),
    amountPaidCents: pesosToCents(result.amount_paid),
    changeAmountCents: pesosToCents(result.change_amount),
    paymentMethod,
    operatorRole,
    branchId,
    branchName,
    orderType: normalizeOrderType(orderType),
  };
}

export function mapPendingOrderRows(rows, branchDbIds, menu, branchList) {
  const { branchIdByDatabaseId } = getBranchLookup(branchDbIds, branchList);
  const menuByName = new Map(
    Object.values(menu).flat().map((item) => [item.name, item]),
  );
  return rows.map((row) => ({
    id: row.order_id,
    orderNumber: row.order_number,
    createdAt: new Date(row.order_date).toLocaleString(),
    branchId: branchIdByDatabaseId.get(String(row.branch_id)),
    orderType: Number(row.order_type_id) === 2 ? "Takeout" : "Dine-in",
    items: getRelationRows(row.order_items).map((item) => {
      const menuItem = menuByName.get(item.item_name);
      return {
        name: item.item_name,
        price: pesosToCents(item.unit_price),
        quantity: Number(item.quantity),
        image: menuItem?.image || "/drink-cup.png",
        category: menuItem ? Object.keys(menu).find((category) => menu[category].includes(menuItem)) : undefined,
      };
    }),
    totalCents: pesosToCents(row.subtotal),
  }));
}

export function mapOrderHistoryRows(rows, branchDbIds, branchList) {
  const { branchIdByDatabaseId, branchNameById } = getBranchLookup(branchDbIds, branchList);
  return rows.map((row) => {
    const discountRows = getRelationRows(row.order_discounts);
    const amountForDiscount = (discountName) => discountRows
      .filter((discountRow) => getRelationRows(discountRow.discounts)
        .some((discount) => discount.discount_name === discountName))
      .reduce((total, discountRow) => total + Number(discountRow.discount_amount || 0), 0);
    const orderDiscount = amountForDiscount("Order Discount");
    const pwdSeniorDiscount = amountForDiscount("PWD/Senior Discount");
    const branchId = branchIdByDatabaseId.get(String(row.branch_id));
    const payment = getRelationRows(row.payments)[0];
    const completedAt = new Date(row.order_date);
    return {
      id: row.order_id,
      orderNumber: row.order_number,
      completedAt: completedAt.toLocaleString(),
      completedAtIso: completedAt.toISOString(),
      items: getRelationRows(row.order_items).map((item) => ({
        name: item.item_name,
        price: pesosToCents(item.unit_price),
        quantity: Number(item.quantity),
        subtotalCents: pesosToCents(item.subtotal),
      })),
      subtotalCents: pesosToCents(row.subtotal),
      orderDiscountCents: pesosToCents(orderDiscount),
      pwdSeniorDiscountCents: pesosToCents(pwdSeniorDiscount),
      discountCents: pesosToCents(row.discount),
      totalCents: pesosToCents(row.total_amount),
      paymentMethod: payment?.payment_method || "",
      branchId,
      branchName: branchNameById.get(branchId) || "Branch",
      orderType: Number(row.order_type_id) === 2 ? "Takeout" : "Dine-in",
    };
  });
}

export function mapMenuRows(categories, menuItems) {
  const categoryById = new Map(categories.map(({ category_id, category_name }) => [category_id, category_name]));
  const mappedMenu = { foods: [], drinks: [], desserts: [] };

  menuItems.forEach((row) => {
    const categoryName = categoryById.get(row.category_id);
    const categoryKey = menuCategoryKeys[categoryName];
    if (!categoryKey) return;
    mappedMenu[categoryKey].push({
      menuItemId: row.menu_item_id,
      image: row.image || "/drink-cup.png",
      name: row.item_name,
      detail: row.description || "Menu item",
      price: pesosToCents(row.price),
      tag: row.tag || "Menu item",
    });
  });

  return mappedMenu;
}

export function mapInventoryCategories(rows) {
  return [...rows]
    .sort((first, second) => first.sort_order - second.sort_order)
    .map(({ category_name }) => category_name);
}

export function mapIngredientRows(inventoryItems, categories) {
  const categoryById = new Map(categories.map(({ inventory_category_id, category_name }) => [inventory_category_id, category_name]));
  return inventoryItems.map((row) => ({
    id: row.inventory_item_id,
    name: row.item_name.toLowerCase() === "veges" ? "VEGIES" : row.item_name,
    unit: row.unit,
    costPerUnit: pesosToCents(row.cost_per_unit),
    category: categoryById.get(row.inventory_category_id) || "Others",
  }));
}

export function mapRecipeRows(recipeRows, menuItems, inventoryItems) {
  const menuNameById = new Map(menuItems.map(({ menu_item_id, item_name }) => [menu_item_id, item_name]));
  const knownIngredientIds = new Set(inventoryItems.map(({ inventory_item_id }) => inventory_item_id));
  return recipeRows.map((row) => {
    if (!menuNameById.has(row.menu_item_id) || !knownIngredientIds.has(row.inventory_item_id)) {
      throw new Error("A recipe refers to a menu item or ingredient that could not be loaded.");
    }
    const quantityNeeded = Number(row.quantity_needed);
    if (!Number.isFinite(quantityNeeded) || quantityNeeded <= 0) {
      throw new Error("A recipe has an invalid ingredient quantity.");
    }
    return {
      menuItemName: menuNameById.get(row.menu_item_id),
      ingredientId: row.inventory_item_id,
      quantityNeeded,
    };
  });
}

export function mapBranchStockRows(rows) {
  return Object.fromEntries(rows.map((row) => [row.inventory_item_id, Number(row.quantity_on_hand)]));
}

export function mapBranchIds(rows) {
  const branchIdByName = {
    "Branch 1": "branch-1",
    Apalaya: "branch-1",
    "Branch 2": "branch-2",
    Perlas: "branch-2",
  };
  return Object.fromEntries(rows.map(({ branch_id, branch_name }) => [
    branchIdByName[branch_name] || branch_name,
    branch_id,
  ]));
}

export function toMenuItemRow(item, categoryId) {
  return {
    category_id: categoryId,
    item_name: item.name,
    description: item.detail,
    price: centsToPesos(item.price),
    image: item.image,
    tag: item.tag,
    availability: true,
  };
}

export function toRecipeRows(menuItemId, recipeRows) {
  return recipeRows.map((row) => ({
    menu_item_id: menuItemId,
    inventory_item_id: row.ingredientId,
    quantity_needed: row.quantityNeeded,
  }));
}

export function toInventoryItemRow(ingredient, inventoryCategoryId) {
  return {
    inventory_category_id: inventoryCategoryId,
    item_name: ingredient.name,
    unit: ingredient.unit,
    description: ingredient.description || "",
    cost_per_unit: centsToPesos(ingredient.costPerUnit),
  };
}