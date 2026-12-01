import { useState } from "react";
import { useSelector } from "react-redux";
import { Search, MapPin, Calendar, IndianRupee } from "lucide-react";
import { getOpenContracts, applyContract } from "@/services/contractService";
import { useAsyncData, useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, EmptyState, Input, Spinner } from "@/components/ui/primitives";
import { formatMoney, formatDate } from "@/lib/format";

export default function FarmerContracts() {
  const { user } = useSelector((state) => state.auth);
  const toast = useToast();

  const [search, setSearch] = useState("");
  const [applying, setApplying] = useState(null);

  const { data, loading, error, reload } = useAsyncData(
    () => getOpenContracts().then((r) => r.data.contracts),
    []
  );

  const handleApply = async (contract) => {
    setApplying(contract._id);
    try {
      await applyContract(contract._id);
      toast.success("Application submitted — the company will review it");
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not apply to this contract");
    } finally {
      setApplying(null);
    }
  };

  if (loading) return <Spinner label="Loading open contracts…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const contracts = (data || []).filter(
    (c) =>
      !search ||
      c.cropName?.toLowerCase().includes(search.toLowerCase()) ||
      c.location?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold text-stone-900">Open contracts</h2>
          <p className="mt-0.5 text-sm text-stone-500">
            {contracts.length} contract{contracts.length === 1 ? "" : "s"} accepting applications
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <Input
            placeholder="Search by crop or location"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {contracts.length === 0 ? (
        <EmptyState
          icon="🌾"
          title="No open contracts right now"
          description="Companies post new contracts regularly. Check back soon, or list your produce on the marketplace in the meantime."
        />
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {contracts.map((contract) => {
            const myApplication = contract.applicants?.find(
              (a) => String(a.farmer?._id || a.farmer) === String(user?._id)
            );
            const total = contract.payment?.totalAmount || 0;

            return (
              <Card key={contract._id}>
                <CardBody className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-stone-900">
                        {contract.cropName}
                      </h3>
                      <p className="mt-0.5 text-sm text-stone-500">
                        {contract.company?.companyDetails?.companyName || contract.company?.name}
                      </p>
                    </div>
                    <Badge tone="blue">{contract.applicants?.length || 0} applied</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="flex items-center gap-2 text-stone-600">
                      <IndianRupee className="h-3.5 w-3.5 text-stone-400" />
                      <span>
                        {formatMoney(contract.price)} / {contract.unit}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-stone-600">
                      <MapPin className="h-3.5 w-3.5 text-stone-400" />
                      <span className="truncate">{contract.location}</span>
                    </div>
                    <div className="flex items-center gap-2 text-stone-600">
                      <Calendar className="h-3.5 w-3.5 text-stone-400" />
                      <span>
                        {contract.quantity} {contract.unit} needed
                      </span>
                    </div>
                    <div className="text-stone-600">
                      <span className="text-xs text-stone-400">Contract value </span>
                      <span className="font-medium">{formatMoney(total)}</span>
                    </div>
                  </div>

                  {contract.paymentSchedule?.length > 0 && (
                    <div className="rounded-lg bg-stone-50 px-3 py-2.5">
                      <p className="mb-1.5 text-xs font-medium text-stone-600">Payment schedule</p>
                      <div className="flex flex-wrap gap-2">
                        {contract.paymentSchedule.map((stage) => (
                          <span
                            key={stage.stage}
                            className="rounded-md bg-white px-2 py-1 text-xs text-stone-600 ring-1 ring-stone-200"
                          >
                            {stage.stage}: {formatMoney(stage.amount)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {contract.expectedHarvestDate && (
                    <p className="text-xs text-stone-400">
                      Harvest expected {formatDate(contract.expectedHarvestDate)}
                    </p>
                  )}

                  {myApplication ? (
                    <Badge tone={myApplication.status === "approved" ? "green" : "amber"}>
                      {myApplication.status === "approved"
                        ? "You were selected"
                        : myApplication.status === "rejected"
                          ? "Not selected"
                          : "Application pending"}
                    </Badge>
                  ) : (
                    <Button
                      className="w-full"
                      onClick={() => handleApply(contract)}
                      loading={applying === contract._id}
                      disabled={!user?.isVerified}
                    >
                      {user?.isVerified ? "Apply for this contract" : "Verify your account to apply"}
                    </Button>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
