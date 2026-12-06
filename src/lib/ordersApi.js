import { getSupabaseClient } from "./supabase";
import {
  mapCompletedOrderResult,
  mapOrderHistoryRows,
  mapPendingOrderRows,
  orderTypeId,
  toCompleteOrderRpcParams,
} from "./mappers";

function requireData(result, action) {
  if (result.error) throw new Error(result.error.message || action);
  return result.data;
}

function getBranchDatabaseIds(branchDbIds) {
  return Object.values(branchDbIds).filter(Boolean);
}

export async function completeOrder(order) {
  const result = await getSupabaseClient().rpc(
    "complete_order",
    toCompleteOrderRpcParams(order),
  );
  const savedOrder = requireData(result, "Payment was not completed.");
  const updateResult = await getSupabaseClient()
    .from("orders")
    .update({ order_type_id: orderTypeId(order.orderType) })
    .eq("order_number", savedOrder.order_number)
    .select("order_id");
  requireData(updateResult, "Payment completed, but the order type could not be saved.");
  return mapCompletedOrderResult(savedOrder, order);
}

export async function savePendingOrder({ branchDbId, employeeId, items, pendingOrderId, orderType }) {
  const result = await getSupabaseClient().rpc("save_pending_order", {
    p_branch_id: branchDbId,
    p_employee_id: employeeId,
    p_items: items.map(({ name, quantity }) => ({ name, quantity })),
    ...(pendingOrderId == null ? {} : { p_pending_order_id: pendingOrderId }),
  });
  const savedOrder = requireData(result, "Pending order could not be saved.");
  const savedOrderRow = Array.isArray(savedOrder) ? savedOrder[0] : savedOrder;
  const savedOrderId = typeof savedOrderRow === "object"
    ? (savedOrderRow?.order_id ?? savedOrderRow?.pending_order_id ?? savedOrderRow?.id ?? pendingOrderId)
    : savedOrderRow;
  if (savedOrderId == null) throw new Error("Pending order could not be identified.");
  const updateResult = await getSupabaseClient()
    .from("orders")
    .update({ order_type_id: orderTypeId(orderType) })
    .eq("order_id", savedOrderId)
    .select("order_id");
  requireData(updateResult, "Pending order could not be saved.");
  return savedOrder;
}

export async function loadPendingOrders(branchDbIds, menu, branchList) {
  const allowedBranchIds = getBranchDatabaseIds(branchDbIds);
  if (!allowedBranchIds.length) return [];

  const result = await getSupabaseClient()
    .from("orders")
    .select("order_id, order_number, order_date, subtotal, branch_id, order_type_id, order_items(item_name, quantity, unit_price)")
    .eq("order_status", "pending")
    .in("branch_id", allowedBranchIds)
    .order("order_date", { ascending: false });
  return mapPendingOrderRows(
    requireData(result, "Could not load pending orders."),
    branchDbIds,
    menu,
    branchList,
  );
}

export async function loadOrderHistory(branchDbIds, branchList) {
  const allowedBranchIds = getBranchDatabaseIds(branchDbIds);
  if (!allowedBranchIds.length) return [];

  const result = await getSupabaseClient()
    .from("orders")
    .select("order_id, order_number, order_date, subtotal, discount, total_amount, branch_id, order_type_id, order_items(item_name, quantity, unit_price, subtotal, menu_item_id), payments(payment_method, amount_paid, change_amount), order_discounts(discount_amount, discounts(discount_name))")
    .eq("order_status", "completed")
    .in("branch_id", allowedBranchIds)
    .order("order_date", { ascending: false })
    .limit(1000);
  return mapOrderHistoryRows(
    requireData(result, "Could not load order history."),
    branchDbIds,
    branchList,
  );
}

export async function deletePendingOrder(orderId) {
  const result = await getSupabaseClient()
    .from("orders")
    .delete()
    .eq("order_id", orderId)
    .eq("order_status", "pending")
    .select("order_id");
  const deletedRows = requireData(result, "Pending order could not be deleted.");
  if (!deletedRows.length) throw new Error("Pending order was not found or is no longer pending.");
}

export async function clearOrderHistory(branchDbId) {
  let query = getSupabaseClient()
    .from("orders")
    .delete()
    .eq("order_status", "completed");
  if (branchDbId != null) query = query.eq("branch_id", branchDbId);
  const result = await query.select("order_id");
  return requireData(result, "Order history could not be cleared.");
}
