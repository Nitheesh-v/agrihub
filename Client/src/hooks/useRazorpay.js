import { useCallback, useEffect, useState } from "react";
import { getPaymentConfig } from "@/services/paymentService";

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

let scriptPromise = null;

/** Load Razorpay checkout once per page load. */
const loadScript = () => {
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return scriptPromise;
};

/**
 * Open Razorpay checkout for a server-created payment.
 *
 * The amount and order id always come from the server response — the browser
 * never decides how much to charge. The public key id is fetched from
 * `/payment/config` rather than being hardcoded in the bundle.
 */
export function useRazorpay() {
  const [config, setConfig] = useState({ configured: false, keyId: null, checked: false });

  useEffect(() => {
    let active = true;
    getPaymentConfig()
      .then(({ data }) => {
        if (active) setConfig({ configured: data.configured, keyId: data.keyId, checked: true });
      })
      .catch(() => {
        if (active) setConfig({ configured: false, keyId: null, checked: true });
      });
    return () => {
      active = false;
    };
  }, []);

  /**
   * @param {{ razorpayOrderId: string, amount: number, keyId: string }} payment
   *        Server-issued payment descriptor (amount in paise).
   * @param {{ name: string, description: string, email?: string }} meta
   * @returns {Promise<object>} the Razorpay handler response
   */
  const open = useCallback(
    async (payment, meta = {}) => {
      const loaded = await loadScript();

      if (!loaded) {
        throw new Error("Could not load the payment window. Check your connection and try again.");
      }

      return new Promise((resolve, reject) => {
        const checkout = new window.Razorpay({
          key: payment.keyId || config.keyId,
          amount: payment.amount,
          currency: payment.currency || "INR",
          order_id: payment.razorpayOrderId,
          name: meta.name || "AgriHub",
          description: meta.description || "Payment",
          prefill: meta.email ? { email: meta.email } : undefined,
          theme: { color: "#15803d" },
          handler: (response) => resolve(response),
          modal: {
            ondismiss: () => reject(new Error("Payment window closed before completing")),
          },
        });

        checkout.on("payment.failed", (response) => {
          reject(new Error(response?.error?.description || "Payment failed"));
        });

        checkout.open();
      });
    },
    [config.keyId]
  );

  return { ...config, open };
}
