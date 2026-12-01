import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { FileText, Wallet, Clock, TrendingUp, ArrowRight, ClipboardList } from "lucide-react";
import { getFarmerContracts } from "@/services/contractService";
import { getMyCrops } from "@/services/cropService";
import { useAsyncData } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Spinner, Stat } from "@/components/ui/primitives";
import { formatMoney, formatDate } from "@/lib/format";

const STATUS_TONE = {
  open: "blue",
  approved: "amber",
  active: "green",
  completed: "neutral",
  cancelled: "red",
  failed: "red",
};

export default function FarmerDashboard() {
  const { user } = useSelector((state) => state.auth);

  const contracts = useAsyncData(() => getFarmerContracts().then((r) => r.data.contracts), []);
  const listings = useAsyncData(() => getMyCrops().then((r) => r.data.crops), []);

  if (contracts.loading || listings.loading) return <Spinner label="Loading your dashboard…" />;

  if (contracts.error) return <Alert tone="error">{contracts.error}</Alert>;

  const all = contracts.data || [];

  // Only contracts this farmer was actually awarded count towards earnings.
  const awarded = all.filter((c) =>
    c.applicants?.some(
      (a) => String(a.farmer?._id || a.farmer) === String(user?._id) && a.status === "approved"
    )
  );

  const earned = awarded.reduce(
    (sum, c) => sum + (c.paymentHistory || []).reduce((s, p) => s + (p.amount || 0), 0),
    0
  );
  const outstanding = awarded.reduce((sum, c) => sum + (c.payment?.remainingAmount || 0), 0);
  const pendingApplications = all.filter((c) =>
    c.applicants?.some(
      (a) => String(a.farmer?._id || a.farmer) === String(user?._id) && a.status === "pending"
    )
  ).length;

  const activeListings = (listings.data || []).filter((c) => c.isActive);

  return (
    <div className="space-y-6">
      {!user?.isVerified && (
        <Alert tone="warning">
          Your account is awaiting verification. You can browse contracts, but applying requires
          approval.{" "}
          <Link to="/verify" className="font-medium underline">
            Submit documents
          </Link>
        </Alert>
      )}

      <div>
        <h2 className="text-xl font-semibold text-stone-900">Welcome back, {user?.name?.split(" ")[0]}</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          Here's where your contracts and listings stand today.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Awarded contracts" value={awarded.length} icon="📋" tone="green" />
        <Stat label="Received so far" value={formatMoney(earned)} icon="💸" tone="green" />
        <Stat label="Outstanding" value={formatMoney(outstanding)} icon="⏳" tone="amber" />
        <Stat
          label="Applications pending"
          value={pendingApplications}
          icon="📨"
          hint={pendingApplications ? "Awaiting company review" : "Nothing pending"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="My awarded contracts"
            subtitle="Contracts where you are the approved farmer"
            action={
              <Link to="/farmer/my-contracts">
                <Button variant="ghost" size="sm">
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            }
          />
          <CardBody className="p-0">
            {awarded.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon="🤝"
                  title="No contracts awarded yet"
                  description="Browse open contracts from companies and apply to start farming on contract."
                  action={
                    <Link to="/farmer/contracts">
                      <Button size="sm">
                        <ClipboardList className="h-3.5 w-3.5" />
                        Find contracts
                      </Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-stone-100">
                {awarded.slice(0, 5).map((contract) => {
                  const funded = contract.payment?.fundedAmount || 0;
                  const total = contract.payment?.totalAmount || 0;
                  const pct = total > 0 ? Math.round((funded / total) * 100) : 0;

                  return (
                    <li key={contract._id} className="px-5 py-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-stone-900">
                            {contract.cropName} · {contract.quantity} {contract.unit}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-stone-500">
                            {contract.company?.companyDetails?.companyName || contract.company?.name} ·{" "}
                            {contract.location}
                          </p>
                        </div>
                        <Badge tone={STATUS_TONE[contract.status] || "neutral"}>{contract.status}</Badge>
                      </div>

                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs text-stone-500">
                          <span>Funded {formatMoney(funded)} of {formatMoney(total)}</span>
                          <span className="font-medium text-stone-700">{pct}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                          <div
                            className="h-full rounded-full bg-emerald-600 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Quick actions" />
            <CardBody className="space-y-2">
              <Link to="/farmer/contracts" className="block">
                <Button variant="secondary" className="w-full justify-start">
                  <ClipboardList className="h-4 w-4" />
                  Browse open contracts
                </Button>
              </Link>
              <Link to="/farmer/add-crop" className="block">
                <Button variant="secondary" className="w-full justify-start">
                  <FileText className="h-4 w-4" />
                  List produce for sale
                </Button>
              </Link>
              <Link to="/farmer/products" className="block">
                <Button variant="secondary" className="w-full justify-start">
                  <Wallet className="h-4 w-4" />
                  Manage my listings ({activeListings.length})
                </Button>
              </Link>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Recent activity" />
            <CardBody className="space-y-3">
              {awarded.length === 0 ? (
                <p className="text-xs text-stone-400">No activity yet.</p>
              ) : (
                awarded
                  .flatMap((c) =>
                    (c.paymentHistory || []).map((p) => ({ ...p, crop: c.cropName }))
                  )
                  .sort((a, b) => new Date(b.date) - new Date(a.date))
                  .slice(0, 5)
                  .map((entry, index) => (
                    <div key={`${entry.crop}-${index}`} className="flex items-start gap-2.5">
                      <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-stone-800">
                          {formatMoney(entry.amount)} · {entry.type}
                        </p>
                        <p className="text-[0.68rem] text-stone-400">
                          {entry.crop} · {formatDate(entry.date)}
                        </p>
                      </div>
                    </div>
                  ))
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
