import { useState } from "react";
import { money } from "../../utils/money";
import { formatOrderNumber } from "../../utils/orderNumber";

export default function OrderHistory({
    orders,
    onClear,
    branches,
    canViewAllBranches,
    activeBranchId,
}) {
    const [selectedBranchId, setSelectedBranchId] = useState(
        canViewAllBranches ? "all" : activeBranchId,
    );
    const visibleOrders = orders.filter(
        (order) => selectedBranchId === "all" || order.branchId === selectedBranchId,
    );
    const selectedBranchName = branches.find(
        (branch) => branch.id === selectedBranchId,
    )?.name;

    return (
        <section className="min-h-[calc(100vh-4rem)] px-5 py-16 sm:px-8">
            <div className="mx-auto max-w-5xl">
                <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <h2 className="text-3xl font-bold">Order History</h2>
                    <div className="flex flex-wrap items-center gap-3">
                        {canViewAllBranches ? (
                            <label className="flex items-center gap-2 text-sm font-semibold">
                                Branch
                                <select
                                    value={selectedBranchId}
                                    onChange={(event) => setSelectedBranchId(event.target.value)}
                                    className="min-h-10 rounded-lg border border-[#BFC9BF] bg-white px-3 text-sm dark:border-[#3F4942] dark:bg-[#181D19]"
                                >
                                    <option value="all">All branches</option>
                                    {branches.map((branch) => (
                                        <option key={branch.id} value={branch.id}>{branch.name}</option>
                                    ))}
                                </select>
                            </label>
                        ) : (
                            <span className="text-sm font-semibold text-gray-500">{selectedBranchName}</span>
                        )}
                        {canViewAllBranches && visibleOrders.length > 0 && (
                            <button
                                type="button"
                                onClick={() => onClear(selectedBranchId === "all" ? null : selectedBranchId)}
                                className="rounded-xl border border-red-300 px-4 py-2 font-bold text-red-700 dark:border-red-900 dark:text-red-300"
                            >
                                {selectedBranchId === "all" ? "Clear all history" : "Clear branch history"}
                            </button>
                        )}
                    </div>
                </div>

                {visibleOrders.length === 0 ? (
                    <p className="rounded-xl border p-8 text-center text-gray-500">No completed orders for {selectedBranchId === "all" ? "these branches" : selectedBranchName} yet.</p>
                ) : (
                    <div className="grid gap-5 lg:grid-cols-2">
                        {visibleOrders.map((order) => (
                            <article key={order.id} className="rounded-2xl border border-green-200 bg-white p-6 dark:border-gray-700 dark:bg-gray-800">
                                <div className="flex justify-between gap-4">
                                    <div>
                                        <p className="font-bold">{formatOrderNumber(order.orderNumber)}</p>
                                        <p className="text-sm text-gray-500">{order.completedAt}</p>
                                        <p className="text-sm font-semibold text-green-800 dark:text-green-300">
                                            {branches.find((branch) => branch.id === order.branchId)?.name || order.branchName || "Branch"}
                                        </p>
                                        <span className="mt-2 inline-flex rounded-full bg-[#E6E9E3] px-2.5 py-1 text-xs font-bold text-[#496552] dark:bg-[#272B27] dark:text-[#AFCEB7]">
                                            {order.orderType || "Dine-in"}
                                        </span>
                                    </div>
                                    <p className="font-bold">{money.format(order.totalCents / 100)}</p>
                                </div>
                                <ul className="mt-4 space-y-2 border-t pt-4">
                                    {order.items.map((item) => (
                                        <li key={item.name} className="flex justify-between gap-4">
                                            <span>{item.name} × {item.quantity}</span>
                                            <span>{money.format((item.price * item.quantity) / 100)}</span>
                                        </li>
                                    ))}
                                </ul>
                                <p className="mt-4 text-sm">Payment: {{ cash: "Cash", card: "Card", "e-wallet": "E-wallet" }[order.paymentMethod]}</p>
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}
