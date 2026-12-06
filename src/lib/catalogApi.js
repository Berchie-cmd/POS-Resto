import { getSupabaseClient } from "./supabase";
import {
  mapBranchIds,
  mapBranchStockRows,
  mapIngredientRows,
  mapInventoryCategories,
  mapMenuRows,
  mapRecipeRows,
  centsToPesos,
  toInventoryItemRow,
  toMenuItemRow,
  toRecipeRows,
} from "./mappers";

function requireData(result, action) {
  if (result.error) throw new Error(`${action}: ${result.error.message}`);
  return result.data;
}

async function findMenuItemId(supabase, item) {
  if (item.menuItemId) return item.menuItemId;
  const result = await supabase
    .from("menu_items")
    .select("menu_item_id")
    .eq("item_name", item.name)
    .single();
  return requireData(result, "Could not find the menu item").menu_item_id;
}

export async function loadMenu() {
  const supabase = getSupabaseClient();
  const [categoriesResult, itemsResult] = await Promise.all([
    supabase.from("categories").select("category_id, category_name"),
    supabase.from("menu_items").select("menu_item_id, category_id, item_name, description, price, image, tag, availability"),
  ]);
  const categories = requireData(categoriesResult, "Could not load menu categories");
  const items = requireData(itemsResult, "Could not load menu items");
  return mapMenuRows(categories, items);
}

export async function loadIngredients() {
  const supabase = getSupabaseClient();
  const [categoriesResult, itemsResult] = await Promise.all([
    supabase.from("inventory_categories").select("inventory_category_id, category_name, sort_order"),
    supabase.from("inventory_items").select("inventory_item_id, inventory_category_id, item_name, unit, description, cost_per_unit"),
  ]);
  const categories = requireData(categoriesResult, "Could not load inventory categories");
  const items = requireData(itemsResult, "Could not load inventory ingredients");
  return mapIngredientRows(items, categories);
}

export async function loadInventoryCategories() {
  const result = await getSupabaseClient()
    .from("inventory_categories")
    .select("inventory_category_id, category_name, sort_order");
  return mapInventoryCategories(requireData(result, "Could not load inventory categories"));
}

export async function loadRecipes() {
  const supabase = getSupabaseClient();
  const [recipesResult, menuItemsResult, ingredientsResult] = await Promise.all([
    supabase.from("recipes").select("recipe_id, menu_item_id, inventory_item_id, quantity_needed"),
    supabase.from("menu_items").select("menu_item_id, item_name"),
    supabase.from("inventory_items").select("inventory_item_id, item_name"),
  ]);
  const recipeRows = requireData(recipesResult, "Could not load recipes");
  const menuItems = requireData(menuItemsResult, "Could not load recipe menu items");
  const ingredients = requireData(ingredientsResult, "Could not load recipe ingredients");
  return mapRecipeRows(recipeRows, menuItems, ingredients);
}

export async function loadBranchIds() {
  const result = await getSupabaseClient().from("branches").select("branch_id, branch_name");
  return mapBranchIds(requireData(result, "Could not load branches"));
}

export async function loadBranchStock(branchDbId) {
  const result = await getSupabaseClient()
    .from("branch_inventory")
    .select("inventory_item_id, quantity_on_hand")
    .eq("branch_id", branchDbId);
  return mapBranchStockRows(requireData(result, "Could not load branch stock"));
}

export async function addMenuItem(categoryName, item, recipeRows) {
  const supabase = getSupabaseClient();
  const categoryResult = await supabase
    .from("categories")
    .select("category_id")
    .eq("category_name", categoryName)
    .single();
  const category = requireData(categoryResult, "Could not find the menu category");
  const itemResult = await supabase
    .from("menu_items")
    .insert(toMenuItemRow(item, category.category_id))
    .select("menu_item_id")
    .single();
  const savedItem = requireData(itemResult, "Could not add the menu item");

  const recipeResult = await supabase
    .from("recipes")
    .insert(toRecipeRows(savedItem.menu_item_id, recipeRows));
  if (recipeResult.error) {
    const rollbackResult = await supabase
      .from("menu_items")
      .delete()
      .eq("menu_item_id", savedItem.menu_item_id)
      .select("menu_item_id");
    if (rollbackResult.error || rollbackResult.data?.length !== 1) {
      const rollbackMessage = rollbackResult.error?.message || "no menu item was deleted";
      throw new Error(`Could not save the recipe (${recipeResult.error.message}); menu item rollback failed (${rollbackMessage}).`);
    }
    throw new Error(`Could not save the recipe: ${recipeResult.error.message}`);
  }

  return { ...item, menuItemId: savedItem.menu_item_id };
}

export async function removeMenuItem(item) {
  const supabase = getSupabaseClient();
  const menuItemId = await findMenuItemId(supabase, item);
  const previousRecipesResult = await supabase
    .from("recipes")
    .select("recipe_id, menu_item_id, inventory_item_id, quantity_needed")
    .eq("menu_item_id", menuItemId);
  const previousRecipes = requireData(previousRecipesResult, "Could not load the menu item's recipes");
  const recipesResult = await supabase
    .from("recipes")
    .delete()
    .eq("menu_item_id", menuItemId)
    .select("recipe_id");
  const deletedRecipes = requireData(recipesResult, "Could not delete the menu item's recipes");
  if (deletedRecipes.length !== previousRecipes.length) {
    throw new Error("Could not delete all recipes for the menu item.");
  }
  const itemResult = await supabase
    .from("menu_items")
    .delete()
    .eq("menu_item_id", menuItemId)
    .select("menu_item_id");
  if (itemResult.error || itemResult.data?.length !== 1) {
    if (previousRecipes.length) {
      const restoreResult = await supabase.from("recipes").insert(previousRecipes.map(({ recipe_id: _recipeId, ...row }) => row));
      if (restoreResult.error) {
        throw new Error(`Could not delete the menu item (${itemResult.error?.message || "no menu item was deleted"}); recipe rollback failed (${restoreResult.error.message}).`);
      }
    }
    throw new Error(`Could not delete the menu item: ${itemResult.error?.message || "no menu item was deleted"}`);
  }
}

export async function replaceMenuItemRecipe(itemName, recipeRows) {
  const supabase = getSupabaseClient();
  const menuItemId = await findMenuItemId(supabase, { name: itemName });
  const previousResult = await supabase
    .from("recipes")
    .select("recipe_id, menu_item_id, inventory_item_id, quantity_needed")
    .eq("menu_item_id", menuItemId);
  const previousRecipes = requireData(previousResult, "Could not load the existing recipe");
  const deleteResult = await supabase
    .from("recipes")
    .delete()
    .eq("menu_item_id", menuItemId)
    .select("recipe_id");
  const deletedRecipes = requireData(deleteResult, "Could not clear the existing recipe");
  if (deletedRecipes.length !== previousRecipes.length) {
    throw new Error("Could not clear all rows from the existing recipe.");
  }
  const insertResult = await supabase.from("recipes").insert(toRecipeRows(menuItemId, recipeRows));
  if (insertResult.error) {
    if (previousRecipes.length) {
      const restoreResult = await supabase.from("recipes").insert(previousRecipes.map(({ recipe_id: _recipeId, ...row }) => row));
      if (restoreResult.error) {
        throw new Error(`Could not save the updated recipe (${insertResult.error.message}); previous recipe rollback failed (${restoreResult.error.message}).`);
      }
    }
    throw new Error(`Could not save the updated recipe: ${insertResult.error.message}`);
  }
}

export async function updateMenuItemPrice(item, priceCents) {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new Error("Price must be zero or a positive amount.");
  }
  const supabase = getSupabaseClient();
  const menuItemId = await findMenuItemId(supabase, item);
  const result = await supabase
    .from("menu_items")
    .update({ price: centsToPesos(priceCents) })
    .eq("menu_item_id", menuItemId)
    .select("menu_item_id")
    .single();
  requireData(result, "Could not update the menu item price");
  return priceCents;
}

export async function addIngredient(ingredient, branchDbIds) {
  const supabase = getSupabaseClient();
  const branchIds = Object.values(branchDbIds);
  if (!branchIds.length || branchIds.some((branchId) => !branchId)) {
    throw new Error("Could not find database IDs for all branches.");
  }

  const categoryResult = await supabase
    .from("inventory_categories")
    .select("inventory_category_id")
    .eq("category_name", ingredient.category)
    .single();
  const category = requireData(categoryResult, "Could not find the inventory category");
  const itemResult = await supabase
    .from("inventory_items")
    .insert(toInventoryItemRow(ingredient, category.inventory_category_id))
    .select("inventory_item_id, inventory_category_id, item_name, unit, description, cost_per_unit")
    .single();
  const savedItem = requireData(itemResult, "Could not add the ingredient");
  const stockResult = await supabase.from("branch_inventory").insert(branchIds.map((branchId) => ({
    branch_id: branchId,
    inventory_item_id: savedItem.inventory_item_id,
    quantity_on_hand: 0,
    minimum_stock: 0,
  })));

  if (stockResult.error) {
    const rollbackResult = await supabase
      .from("inventory_items")
      .delete()
      .eq("inventory_item_id", savedItem.inventory_item_id)
      .select("inventory_item_id");
    if (rollbackResult.error || rollbackResult.data?.length !== 1) {
      const rollbackMessage = rollbackResult.error?.message || "no ingredient was deleted";
      throw new Error(`Could not create branch stock (${stockResult.error.message}); ingredient rollback failed (${rollbackMessage}).`);
    }
    throw new Error(`Could not create branch stock: ${stockResult.error.message}`);
  }

  return mapIngredientRows([savedItem], [{
    inventory_category_id: category.inventory_category_id,
    category_name: ingredient.category,
  }])[0];
}

export async function setBranchStock({ branchDbId, ingredientId, quantityOnHand, employeeId }) {
  const supabase = getSupabaseClient();
  const stockResult = await supabase
    .from("branch_inventory")
    .select("branch_inventory_id, quantity_on_hand")
    .eq("branch_id", branchDbId)
    .eq("inventory_item_id", ingredientId)
    .single();
  const stock = requireData(stockResult, "Could not read the current branch stock");
  const previousQuantity = Number(stock.quantity_on_hand);
  const updateResult = await supabase
    .from("branch_inventory")
    .update({ quantity_on_hand: quantityOnHand, updated_at: new Date().toISOString() })
    .eq("branch_inventory_id", stock.branch_inventory_id)
    .select("branch_inventory_id")
    .single();
  requireData(updateResult, "Could not update branch stock");

  const movementResult = await supabase
    .from("stock_movements")
    .insert({
      branch_inventory_id: stock.branch_inventory_id,
      employee_id: employeeId,
      movement_type: "adjustment",
      quantity: quantityOnHand - previousQuantity,
      reason: "Manual stock change",
    })
    .select("movement_id")
    .single();
  if (movementResult.error) {
    const rollbackResult = await supabase
      .from("branch_inventory")
      .update({ quantity_on_hand: previousQuantity, updated_at: new Date().toISOString() })
      .eq("branch_inventory_id", stock.branch_inventory_id)
      .select("branch_inventory_id")
      .single();
    if (rollbackResult.error) {
      throw new Error(`Could not record stock movement (${movementResult.error.message}); stock rollback failed (${rollbackResult.error.message}).`);
    }
    throw new Error(`Could not record stock movement: ${movementResult.error.message}`);
  }

  return quantityOnHand;
}
