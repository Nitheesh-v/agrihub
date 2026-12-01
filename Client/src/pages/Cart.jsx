import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { Trash2, Minus, Plus, ShoppingBasket, ShieldCheck } from "lucide-react";
import {
  clearCart,
  increaseQty,
  decreaseQty,
  removeFromCart,
} from "@/redux/slices/cartSlice";
import { createOrderPayment, verifyOrderPayment } from "@/services/paymentService";
import { useRazorpay } from "@/hooks/useRazorpay";
import { useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Input } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/format";

/**
 * Cart and checkout.
 *
 * The order total shown here is illustrative only — the server recomputes it
 * from the database when the payment order is created, and the amount charged
 * comes back in that response. Previously the client sent `totalAmount` and
 * `amount` and the server trusted both.
 */
export default function Cart() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const razorpay = useRazorpay();
  const { user } = useSelector((state) => state.auth);
  const items = useSelector((state) => state.cart.items);

  const [address, setAddress] = useState({ line1: "", city: "", pincode: "", phone: "" });
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState("");

  const total = items.reduce((sum, item) => sum + item.crop.price * item.quantity, 0);

  const validate = () => {
    if (!address.line1.trim() || !address.city.trim() || !address.pincode.trim()) {
      setError("Enter a delivery address so the farmer knows where to send the produce");
      return false;
    }
    return true;
  };

  const handleCheckout = async () => {
    setError("");
    if (!validate()) return;

    setPlacing(true);
    try {
      const payload = {
        items: items.map((item) => ({ crop: item.crop._id, quantity: item.quantity })),
        shippingAddress: address,
      };

      // 1. Server prices the cart and creates the Razorpay order.
      const { data } = await createOrderPayment(payload);

      if (!razorpay.configured) {
        throw new Error(
          "Online payment is not configured on this server. Contact support to place this order."
        );
      }

      // 2. Collect payment against the server-created order.
      const callback = await razorpay.open(data.payment, {
        name: "AgriHub",
        description: `Order of ${items.length} item${items.length === 1 ? "" : "s"}`,
        email: user?.email,
      });

      // 3. Server verifies the signature AND the amount, then marks the order paid.
      await verifyOrderPayment({
        razorpay_order_id: callback.razorpay_order_id,
        razorpay_payment_id: callback.razorpay_payment_id,
        razorpay_signature: callback.razorpay_signature,
      });

      dispatch(clearCart());
      toast.success("Payment confirmed — your order is on its way");
      navigate("/buyer/orders");
    } catch (err) {
      const message = err.friendlyMessage || err.message || "Payment could not be completed";
      setError(message);
      toast.error(message);
    } finally {
      setPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <EmptyState
        icon="🛒"
        title="Your cart is empty"
        description="Browse the marketplace to add fresh produce from local farmers."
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
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader
            title={`Cart (${items.length} item${items.length === 1 ? "" : "s"})`}
            action={
              <Button variant="ghost" size="sm" onClick={() => dispatch(clearCart())}>
                Clear all
              </Button>
            }
          />
          <CardBody className="divide-y divide-stone-100 p-0">
            {items.map((item) => (
              <div key={item.crop._id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-900">{item.crop.name}</p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {formatMoney(item.crop.price)} per {item.crop.unit || "kg"}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => dispatch(decreaseQty(item.crop._id))}
                    disabled={item.quantity <= 1}
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-10 text-center text-sm font-medium tabular-nums">{item.quantity}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => dispatch(increaseQty(item.crop._id))}
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3 w-3" />
                  </Button>
                </div>

                <div className="w-20 text-right text-sm font-semibold text-stone-900 tabular-nums">
                  {formatMoney(item.crop.price * item.quantity)}
                </div>

                <button
                  onClick={() => dispatch(removeFromCart(item.crop._id))}
                  className="rounded-lg p-1.5 text-stone-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  aria-label={`Remove ${item.crop.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Delivery address" subtitle="Shared with the farmer after payment" />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Input
                label="Address line"
                placeholder="Door no, street, village"
                value={address.line1}
                onChange={(e) => setAddress({ ...address, line1: e.target.value })}
              />
            </div>
            <Input
              label="City"
              placeholder="Coimbatore"
              value={address.city}
              onChange={(e) => setAddress({ ...address, city: e.target.value })}
            />
            <Input
              label="PIN code"
              placeholder="641001"
              value={address.pincode}
              onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
            />
            <Input
              label="Phone (optional)"
              placeholder="+91 98765 43210"
              value={address.phone}
              onChange={(e) => setAddress({ ...address, phone: e.target.value })}
            />
          </CardBody>
        </Card>
      </div>

      <div className="space-y-4">
        <Card>
          <CardHeader title="Order summary" />
          <CardBody className="space-y-3">
            {items.map((item) => (
              <div key={item.crop._id} className="flex justify-between text-sm">
                <span className="truncate text-stone-600">
                  {item.crop.name} × {item.quantity}
                </span>
                <span className="tabular-nums text-stone-900">
                  {formatMoney(item.crop.price * item.quantity)}
                </span>
              </div>
            ))}

            <div className="flex justify-between border-t border-stone-100 pt-3 text-base font-semibold">
              <span className="text-stone-900">Total</span>
              <span className="tabular-nums text-stone-900">{formatMoney(total)}</span>
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            {!razorpay.configured && razorpay.checked && (
              <Alert tone="warning">
                Online payments are not configured on this server, so checkout is unavailable.
              </Alert>
            )}

            <Button
              className="w-full"
              size="lg"
              onClick={handleCheckout}
              loading={placing}
              disabled={!razorpay.configured}
            >
              Pay {formatMoney(total)}
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-xs text-stone-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Secured by Razorpay · amount verified server-side
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-2">
            <Badge tone="green">Buyer protection</Badge>
            <p className="text-xs leading-relaxed text-stone-500">
              Your payment is verified against the order total before the farmer is notified. If
              anything goes wrong, contact support with your order reference.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
