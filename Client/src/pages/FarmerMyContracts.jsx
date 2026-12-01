import { useState } from "react";
import { useSelector } from "react-redux";
import { CheckCircle2, Download, Flag, Lock } from "lucide-react";
import {
  getFarmerContracts,
  signAgreement,
  markReadyForSale,
  downloadAgreement,
} from "@/services/contractService";
import { useAsyncData, useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, EmptyState, Spinner } from "@/components/ui/primitives";
import { formatMoney, formatDate } from "@/lib/format";

const STATUS_TONE = {
  open: "blue",
  approved: "amber",
  active: "green",
  completed: "neutral",
  cancelled: "red",
};

export default function FarmerMyContracts() {
  const { user } = useSelector((state) => state.auth);
  const toast = useToast();
  const [busy, setBusy] = useState(null);

  const { data, loading, error, reload } = useAsyncData(
    () => getFarmerContracts().then((r) => r.data.contracts),
    []
  );

  const handleSign = async (contract) => {
    setBusy(`sign-${contract._id}`);
    try {
      await signAgreement(contract._id);
      toast.success("Signature recorded");
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not sign");
    } finally {
      setBusy(null);
    }
  };

  const handleReady = async (contract) => {
    setBusy(`ready-${contract._id}`);
    try {
      await markReadyForSale(contract._id);
      toast.success("Harvest marked ready for sale");
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not update the contract");
    } finally {
      setBusy(null);
    }
  };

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

  if (loading) return <Spinner label="Loading your contracts…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const mine = (data || []).filter((c) =>
    c.applicants?.some((a) => String(a.farmer?._id || a.farmer) === String(user?._id))
  );

  if (mine.length === 0) {
    return (
      <EmptyState
        icon="📄"
        title="No applications yet"
        description="Once you apply to a contract it will appear here, along with its agreement and payment status."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">My contracts</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          {mine.length} application{mine.length === 1 ? "" : "s"} in total
        </p>
      </div>

      <div className="space-y-4">
        {mine.map((contract) => {
          const application = contract.applicants.find(
            (a) => String(a.farmer?._id || a.farmer) === String(user?._id)
          );
          const approved = application?.status === "approved";
          const funded = contract.payment?.fundedAmount || 0;
          const total = contract.payment?.totalAmount || 0;
          const pct = total > 0 ? Math.round((funded / total) * 100) : 0;

          return (
            <Card key={contract._id}>
              <CardBody className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-stone-900">
                      {contract.cropName} · {contract.quantity} {contract.unit}
                    </h3>
                    <p className="mt-0.5 text-sm text-stone-500">
                      {contract.company?.companyDetails?.companyName || contract.company?.name} ·{" "}
                      {contract.location}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={application?.status === "approved" ? "green" : application?.status === "rejected" ? "red" : "amber"}>
                      {application?.status}
                    </Badge>
                    <Badge tone={STATUS_TONE[contract.status] || "neutral"}>{contract.status}</Badge>
                  </div>
                </div>

                {approved && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="rounded-lg bg-stone-50 px-3 py-2">
                        <p className="text-[0.68rem] uppercase tracking-wide text-stone-400">Contract value</p>
                        <p className="text-sm font-semibold text-stone-900">{formatMoney(total)}</p>
                      </div>
                      <div className="rounded-lg bg-emerald-50 px-3 py-2">
                        <p className="text-[0.68rem] uppercase tracking-wide text-emerald-600">Received</p>
                        <p className="text-sm font-semibold text-emerald-800">{formatMoney(funded)}</p>
                      </div>
                      <div className="rounded-lg bg-amber-50 px-3 py-2">
                        <p className="text-[0.68rem] uppercase tracking-wide text-amber-600">Remaining</p>
                        <p className="text-sm font-semibold text-amber-800">
                          {formatMoney(contract.payment?.remainingAmount)}
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs text-stone-500">
                        <span className="flex items-center gap-1.5">
                          <Lock className="h-3 w-3" />
                          Funded {pct}%
                        </span>
                        <span>{contract.paymentSchedule?.filter((s) => s.status === "paid").length || 0} of {contract.paymentSchedule?.length || 0} stages</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    {contract.paymentSchedule?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {contract.paymentSchedule.map((stage) => (
                          <span
                            key={stage.stage}
                            className={`rounded-md px-2 py-1 text-xs ring-1 ${
                              stage.status === "paid"
                                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                                : "bg-white text-stone-500 ring-stone-200"
                            }`}
                          >
                            {stage.status === "paid" && <CheckCircle2 className="mr-1 inline h-3 w-3" />}
                            {stage.stage}: {formatMoney(stage.amount)}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
                      {!contract.agreement?.farmerSigned ? (
                        <Button size="sm" onClick={() => handleSign(contract)} loading={busy === `sign-${contract._id}`}>
                          Sign agreement
                        </Button>
                      ) : (
                        <Badge tone="green">Signed by you</Badge>
                      )}

                      {contract.agreement?.farmerSigned && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleDownload(contract)}
                          loading={busy === `pdf-${contract._id}`}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download PDF
                        </Button>
                      )}

                      {contract.status === "active" && !contract.readyForSale && (
                        <Button
                          size="sm"
                          variant="accent"
                          onClick={() => handleReady(contract)}
                          loading={busy === `ready-${contract._id}`}
                        >
                          <Flag className="h-3.5 w-3.5" />
                          Mark harvest ready
                        </Button>
                      )}

                      {contract.readyForSale && (
                        <Badge tone="green">
                          Harvest ready {contract.readyForSaleAt ? `· ${formatDate(contract.readyForSaleAt)}` : ""}
                        </Badge>
                      )}
                    </div>
                  </>
                )}

                {!approved && (
                  <p className="rounded-lg bg-stone-50 px-3 py-2.5 text-xs text-stone-500">
                    {application?.status === "pending"
                      ? "Your application is with the company. You'll see the agreement here once you're selected."
                      : "This application was not selected."}
                  </p>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
