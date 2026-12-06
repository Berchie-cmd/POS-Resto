import { useEffect, useState } from "react";
import { loadOrderHistory, loadPendingOrders } from "../lib/ordersApi";

export default function useOrders({
  isSignedIn,
  activePage,
  operatorRole,
  activeBranchId,
  branchDbIds,
  menu,
  branches,
}) {
  const [orderHistory, setOrderHistory] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [pendingOrdersLoading, setPendingOrdersLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [pendingOrdersError, setPendingOrdersError] = useState("");

  function getAllowedBranchDbIds() {
    return operatorRole === "owner"
      ? branchDbIds
      : { [activeBranchId]: branchDbIds[activeBranchId] };
  }

  async function refreshPendingOrders() {
    setPendingOrdersLoading(true);
    setPendingOrdersError("");
    try {
      setPendingOrders(await loadPendingOrders(getAllowedBranchDbIds(), menu, branches));
    } catch (error) {
      setPendingOrdersError(error.message || "Could not load pending orders.");
    } finally {
      setPendingOrdersLoading(false);
    }
  }

  async function refreshOrderHistory() {
    setHistoryLoading(true);
    setHistoryError("");
    try {
      setOrderHistory(await loadOrderHistory(getAllowedBranchDbIds(), branches));
    } catch (error) {
      setHistoryError(error.message || "Could not load order history.");
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (!isSignedIn) return undefined;
    const allowedBranchDbIds = operatorRole === "owner"
      ? branchDbIds
      : { [activeBranchId]: branchDbIds[activeBranchId] };
    if (!Object.values(allowedBranchDbIds).some(Boolean)) return undefined;
    let cancelled = false;

    if (activePage === "PENDING") {
      setPendingOrdersLoading(true);
      setPendingOrdersError("");
      loadPendingOrders(allowedBranchDbIds, menu, branches)
        .then((orders) => { if (!cancelled) setPendingOrders(orders); })
        .catch((error) => { if (!cancelled) setPendingOrdersError(error.message || "Could not load pending orders."); })
        .finally(() => { if (!cancelled) setPendingOrdersLoading(false); });
    }

    if (activePage === "HISTORY" || activePage === "REPORTS") {
      setHistoryLoading(true);
      setHistoryError("");
      loadOrderHistory(allowedBranchDbIds, branches)
        .then((orders) => { if (!cancelled) setOrderHistory(orders); })
        .catch((error) => { if (!cancelled) setHistoryError(error.message || "Could not load order history."); })
        .finally(() => { if (!cancelled) setHistoryLoading(false); });
    }

    return () => { cancelled = true; };
  }, [isSignedIn, activePage, operatorRole, activeBranchId, branchDbIds, menu, branches]);

  return {
    orderHistory,
    pendingOrders,
    historyLoading,
    pendingOrdersLoading,
    historyError,
    pendingOrdersError,
    refreshPendingOrders,
    refreshOrderHistory,
  };
}
