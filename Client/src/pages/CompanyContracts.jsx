import { useState } from "react";
import { Check, X, Download, Wallet, Landmark, Flag } from "lucide-react";
import {
  getCompanyContracts,
  approveFarmer,
  rejectApplicant,
  signAgreement,
  downloadAgreement,
  createStageOrder,
  verifyStagePayment,
  createFinalOrder,
  verifyFinalPayment,
  recordManualPayment,
} from "@/services/contractService";
import { useRazorpay } from "@/hooks/useRazorpay";
import { useAsyncData, useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Input, Select, Spinner } from "@/components/ui/primitives";
import { formatMoney, formatDate } from "@/lib/format";

const STATUS_TONE = {
  open: "blue",
  approved: "amber",
  active: "green",
  completed: "neutral",
  cancelled: "red",
};

export default function CompanyContracts() {
  const toast = useToast();
  const razorpay = useRazorpay();
  const [busy, setBusy] = useState(null);
  const [manual, setManual] = useState({ contract: null, amount: "", type: "installment", reference: "" });

  const { data, loading, error, reload } = useAsyncData(
    () => getCompanyContracts().then((r) => r.data.contracts),
    []
  );

  const run = async (key, fn, successMessage) => {
    setBusy(key);
    try {
      await fn();
      if (successMessage) toast.success(successMessage);
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || err.message || "Action failed");
    } finally {
      setBusy(null);
    }
  };

  const handleApprove = (contractId, farmerId) =>
    run(`approve-${farmerId}`, () => approveFarmer(contractId, farmerId), "Farmer approved — agreement generated");

  const handleReject = (contractId, farmerId) =>
    run(`reject-${farmerId}`, () => rejectApplicant(contractId, farmerId), "Application rejected");

  const handleSign = (contractId) =>
    run(`sign-${contractId}`, () => signAgreement(contractId), "Agreement signed");

  const handleDownload = async (contract) => {
    setBusy(`pdf-${contract._id}`);
    try {
      const res = await downloadAgreement(contract._id);
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `agreement-${contract.cropName}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not download the agreement");
    } finally {
      setBusy(null);
    }
  };

  /**
   * Fund a stage.
   *
   * The amount is whatever the server says the stage costs — this flow never
   * sends an amount. Previously the UI prompted for an arbitrary figure and the
   * server accepted it.
   */
  const handleFundStage = async (contract, stage) => {
    setBusy(`stage-${contract._id}-${stage}`);
    try {
      const { data: created } = await createStageOrder(contract._id, stage);

      const callback = await razorpay.open(created.payment, {
        name: "AgriHub",
        description: `${stage} funding — ${contract.cropName}`,
      });

      await verifyStagePayment({
        contractId: contract._id,
        razorpay_order_id: callback.razorpay_order_id,
        razorpay_payment_id: callback.razorpay_payment_id,
        razorpay_signature: callback.razorpay_signature,
      });

      toast.success(`${stage} stage funded — ${formatMoney(created.amount)} released`);
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || err.message || "Payment could not be completed");
    } finally {
      setBusy(null);
    }
  };

  const handleFinalPayment = async (contract) => {
    setBusy(`final-${contract._id}`);
    try {
      const { data: created } = await createFinalOrder(contract._id);

      const callback = await razorpay.open(created.payment, {
        name: "AgriHub",
        description: `Final settlement — ${contract.cropName}`,
      });

      await verifyFinalPayment({
        contractId: contract._id,
        razorpay_order_id: callback.razorpay_order_id,
        razorpay_payment_id: callback.razorpay_payment_id,
        razorpay_signature: callback.razorpay_signature,
      });

      toast.success(`Final settlement of ${formatMoney(created.amount)} complete`);
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || err.message || "Payment could not be completed");
    } finally {
      setBusy(null);
    }
  };

  const handleManualPayment = async () => {
    const amount = Number(manual.amount);
    if (!amount || amount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    setBusy(`manual-${manual.contract._id}`);
    try {
      await recordManualPayment({
        contractId: manual.contract._id,
        amount,
        type: manual.type,
        reference: manual.reference || undefined,
      });
      toast.success("Offline payment recorded");
      setManual({ contract: null, amount: "", type: "installment", reference: "" });
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not record the payment");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Spinner label="Loading your contracts…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const contracts = data || [];

  if (contracts.length === 0) {
    return (
      <EmptyState
        icon="📋"
        title="No contracts yet"
        description="Create your first contract to start receiving applications from farmers."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">My contracts</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          Review applications, sign agreements, and release stage payments.
        </p>
      </div>

      {manual.contract && (
        <Card className="border-emerald-300">
          <CardHeader
            title="Record an offline payment"
            subtitle={`For ${manual.contract.cropName} — bank transfer, cheque, or cash`}
            action={
              <Button variant="ghost" size="sm" onClick={() => setManual({ ...manual, contract: null })}>
                Cancel
              </Button>
            }
          />
          <CardBody className="grid gap-4 sm:grid-cols-4">
            <Input
              label="Amount (₹)"
              type="number"
              min="1"
              value={manual.amount}
              onChange={(e) => setManual({ ...manual, amount: e.target.value })}
            />
            <Select
              label="Type"
              value={manual.type}
              onChange={(e) => setManual({ ...manual, type: e.target.value })}
            >
              <option value="advance">Advance</option>
              <option value="installment">Installment</option>
              <option value="final">Final settlement</option>
            </Select>
            <Input
              label="Reference (optional)"
              placeholder="UTR / cheque no."
              value={manual.reference}
              onChange={(e) => setManual({ ...manual, reference: e.target.value })}
            />
            <div className="flex items-end">
              <Button
                className="w-full"
                onClick={handleManualPayment}
                loading={busy === `manual-${manual.contract._id}`}
              >
                <Landmark className="h-4 w-4" />
                Record
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="space-y-5">
        {contracts.map((contract) => {
          const pendingApplicants = contract.applicants?.filter((a) => a.status === "pending") || [];
          const approved = contract.applicants?.find((a) => a.status === "approved");
          const funded = contract.payment?.fundedAmount || 0;
          const total = contract.payment?.totalAmount || 0;
          const pct = total > 0 ? Math.round((funded / total) * 100) : 0;
          const allStagesPaid =
            contract.paymentSchedule?.length > 0 &&
            contract.paymentSchedule.every((s) => s.status === "paid");
          const isSettled = contract.status === "completed";

          return (
            <Card key={contract._id}>
              <CardHeader
                title={`${contract.cropName} · ${contract.quantity} ${contract.unit}`}
                subtitle={`${contract.location} · ${formatMoney(contract.price)} per ${contract.unit}`}
                action={<Badge tone={STATUS_TONE[contract.status] || "neutral"}>{contract.status}</Badge>}
              />

              <CardBody className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg bg-stone-50 px-3 py-2">
                    <p className="text-[0.68rem] uppercase tracking-wide text-stone-400">Contract value</p>
                    <p className="text-sm font-semibold text-stone-900">{formatMoney(total)}</p>
                  </div>
                  <div className="rounded-lg bg-emerald-50 px-3 py-2">
                    <p className="text-[0.68rem] uppercase tracking-wide text-emerald-600">Funded</p>
                    <p className="text-sm font-semibold text-emerald-800">{formatMoney(funded)}</p>
                  </div>
                  <div className="rounded-lg bg-amber-50 px-3 py-2">
                    <p className="text-[0.68rem] uppercase tracking-wide text-amber-600">Outstanding</p>
                    <p className="text-sm font-semibold text-amber-800">
                      {formatMoney(contract.payment?.remainingAmount)}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {/* Applications */}
                {pendingApplicants.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">
                      Applications ({pendingApplicants.length})
                    </p>
                    <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
                      {pendingApplicants.map((applicant) => (
                        <li
                          key={applicant.farmer?._id || applicant.farmer}
                          className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                        >
                          <div>
                            <p className="text-sm font-medium text-stone-900">{applicant.farmer?.name}</p>
                            <p className="text-xs text-stone-500">{applicant.farmer?.email}</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              onClick={() => handleApprove(contract._id, applicant.farmer?._id)}
                              loading={busy === `approve-${applicant.farmer?._id}`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleReject(contract._id, applicant.farmer?._id)}
                              loading={busy === `reject-${applicant.farmer?._id}`}
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {approved && (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    Awarded to <strong>{approved.farmer?.name}</strong>
                    {contract.readyForSale && (
                      <span className="ml-1 inline-flex items-center gap-1">
                        <Flag className="h-3 w-3" /> harvest marked ready
                        {contract.readyForSaleAt ? ` on ${formatDate(contract.readyForSaleAt)}` : ""}
                      </span>
                    )}
                  </p>
                )}

                {/* Payment schedule */}
                {contract.paymentSchedule?.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">
                      Payment stages
                    </p>
                    <ul className="space-y-2">
                      {contract.paymentSchedule.map((stage) => (
                        <li
                          key={stage.stage}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2.5"
                        >
                          <div>
                            <p className="text-sm font-medium capitalize text-stone-900">{stage.stage}</p>
                            <p className="text-xs text-stone-500">
                              {formatMoney(stage.amount)}
                              {stage.paidAt ? ` · paid ${formatDate(stage.paidAt)}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone={stage.status === "paid" ? "green" : "neutral"}>{stage.status}</Badge>
                            {stage.status === "pending" && (
                              <Button
                                size="sm"
                                onClick={() => handleFundStage(contract, stage.stage)}
                                loading={busy === `stage-${contract._id}-${stage.stage}`}
                                disabled={!razorpay.configured || contract.status !== "active"}
                              >
                                <Wallet className="h-3.5 w-3.5" />
                                Fund
                              </Button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
                  {contract.agreement?.text && !contract.agreement?.companySigned && (
                    <Button
                      size="sm"
                      onClick={() => handleSign(contract._id)}
                      loading={busy === `sign-${contract._id}`}
                    >
                      Sign agreement
                    </Button>
                  )}

                  {contract.agreement?.isSigned && (
                    <Badge tone="green">Agreement executed</Badge>
                  )}

                  {contract.agreement?.text && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleDownload(contract)}
                      loading={busy === `pdf-${contract._id}`}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Agreement PDF
                    </Button>
                  )}

                  {allStagesPaid && !isSettled && (contract.payment?.remainingAmount || 0) > 0 && (
                    <Button
                      size="sm"
                      variant="accent"
                      onClick={() => handleFinalPayment(contract)}
                      loading={busy === `final-${contract._id}`}
                      disabled={!razorpay.configured}
                    >
                      Settle {formatMoney(contract.payment.remainingAmount)}
                    </Button>
                  )}

                  {contract.status === "active" && !isSettled && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setManual({ contract, amount: "", type: "installment", reference: "" })}
                    >
                      <Landmark className="h-3.5 w-3.5" />
                      Record offline payment
                    </Button>
                  )}

                  {isSettled && <Badge tone="green">Fully settled</Badge>}
                </div>

                {!razorpay.configured && razorpay.checked && contract.status === "active" && (
                  <Alert tone="warning">
                    Online payments are not configured on this server. You can still record offline
                    payments above.
                  </Alert>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
