function getRecipeRows(menuItemName, recipes) {
  const amounts = new Map();
  recipes
    .filter((row) => row.menuItemName === menuItemName)
    .forEach((row) => amounts.set(row.ingredientId, (amounts.get(row.ingredientId) || 0) + row.quantityNeeded));
  return [...amounts].map(([ingredientId, quantityNeeded]) => ({ ingredientId, quantityNeeded }));
}

export function getMaxServings(menuItemName, branchInventory, cartItems, recipes) {
  const itemRecipe = getRecipeRows(menuItemName, recipes);
  if (!itemRecipe.length) return 0;

  const consumedByIngredient = {};
  cartItems.forEach((item) => {
    getRecipeRows(item.name, recipes).forEach((row) => {
      consumedByIngredient[row.ingredientId] =
        (consumedByIngredient[row.ingredientId] || 0) + row.quantityNeeded * item.quantity;
    });
  });

  return Math.min(
    ...itemRecipe.map((row) => {
      const remaining = (branchInventory[row.ingredientId] || 0) - (consumedByIngredient[row.ingredientId] || 0);
      return Math.max(0, Math.floor((remaining + 1e-9) / row.quantityNeeded));
    }),
  );
}

export function getUnavailableIngredient(menuItemName, branchInventory, cartItems, recipes, ingredients) {
  const itemRecipe = getRecipeRows(menuItemName, recipes);
  if (!itemRecipe.length) return null;

  const consumedByIngredient = {};
  cartItems.forEach((item) => {
    getRecipeRows(item.name, recipes).forEach((row) => {
      consumedByIngredient[row.ingredientId] =
        (consumedByIngredient[row.ingredientId] || 0) + row.quantityNeeded * item.quantity;
    });
  });

  const unavailable = itemRecipe.find((row) =>
    (branchInventory[row.ingredientId] || 0) - (consumedByIngredient[row.ingredientId] || 0) + 1e-9 < row.quantityNeeded,
  );
  return ingredients.find(({ id }) => id === unavailable?.ingredientId) || null;
}

export function getOrderShortage(items, branchInventory, recipes, ingredients) {
  const requiredByIngredient = {};
  items.forEach((item) => {
    getRecipeRows(item.name, recipes).forEach((row) => {
      requiredByIngredient[row.ingredientId] =
        (requiredByIngredient[row.ingredientId] || 0) + row.quantityNeeded * item.quantity;
    });
  });

  const ingredientId = Object.keys(requiredByIngredient).find(
    (id) => (branchInventory[id] || 0) + 1e-9 < requiredByIngredient[id],
  );
  return ingredients.find(({ id }) => id === ingredientId) || null;
}

export function deductOrderIngredients(items, branchInventory, recipes) {
  const updatedInventory = { ...branchInventory };
  items.forEach((item) => {
    getRecipeRows(item.name, recipes).forEach((row) => {
      const remaining = updatedInventory[row.ingredientId] - row.quantityNeeded * item.quantity;
      updatedInventory[row.ingredientId] = Math.max(0, Math.round(remaining * 1e6) / 1e6);
    });
  });
  return updatedInventory;
}