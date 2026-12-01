import { Link } from "react-router-dom";
import { ShoppingBasket, Package, CheckCircle2 } from "lucide-react";
import { getMyOrders } from "@/services/orderService";
import { useAsyncData } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, EmptyState, Spinner } from "@/components/ui/primitives";
import { formatMoney, formatDate } from "@/lib/format";

const STATUS_TONE = {
  pending: "amber",
  paid: "green",
  packed: "blue",
  shipped: "blue",
  delivered: "green",
  cancelled: "red",
};

export default function MyOrders() {
  const { data, loading, error } = useAsyncData(() => getMyOrders().then((r) => r.data.orders), []);

  if (loading) return <Spinner label="Loading your orders…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const orders = data || [];

  if (orders.length === 0) {
    return (
      <EmptyState
        icon="📦"
        title="No orders yet"
        description="Once you buy produce from the marketplace, your orders and their status will appear here."
        action={
          <Link to="/buyer">
            <Button>
              <ShoppingBasket className="h-4 w-4" />
              Browse marketplace
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">My orders</h2>
        <p className="mt-0.5 text-sm text-stone-500">{orders.length} order{orders.length === 1 ? "" : "s"} placed</p>
      </div>

      <div className="space-y-4">
        {orders.map((order) => (
          <Card key={order._id}>
            <CardBody className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-stone-400">
                    Order {String(order._id).slice(-8).toUpperCase()} · {formatDate(order.createdAt)}
                  </p>
                  <p className="mt-1 text-base font-semibold text-stone-900">
                    {formatMoney(order.totalAmount)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={STATUS_TONE[order.status] || "neutral"}>{order.status}</Badge>
                  {order.status === "paid" && (
                    <span className="flex items-center gap-1 text-xs text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Payment verified
                    </span>
                  )}
                </div>
              </div>

              <ul className="divide-y divide-stone-100 rounded-lg bg-stone-50 px-3">
                {order.items.map((item, index) => (
                  <li key={index} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Package className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                      <span className="truncate text-sm text-stone-700">
                        {item.name || item.crop?.name || "Crop"} × {item.quantity} {item.unit}
                      </span>
                    </div>
                    <span className="shrink-0 text-sm tabular-nums text-stone-900">
                      {formatMoney(item.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>

              {order.shippingAddress?.line1 && (
                <p className="text-xs text-stone-500">
                  Delivering to {order.shippingAddress.line1}, {order.shippingAddress.city}{" "}
                  {order.shippingAddress.pincode}
                </p>
              )}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
