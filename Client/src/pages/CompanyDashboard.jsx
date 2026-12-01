import { Link } from "react-router-dom";
import { PlusCircle, Users, FileText, ArrowRight } from "lucide-react";
import { getCompanyContracts } from "@/services/contractService";
import { useAsyncData } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Spinner, Stat } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/format";

const STATUS_TONE = {
  open: "blue",
  approved: "amber",
  active: "green",
  completed: "neutral",
  cancelled: "red",
};

export default function CompanyDashboard() {
  const { data, loading, error } = useAsyncData(
    () => getCompanyContracts().then((r) => r.data.contracts),
    []
  );

  if (loading) return <Spinner label="Loading your contracts…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const contracts = data || [];
  const pendingApplicants = contracts.reduce(
    (sum, c) => sum + (c.applicants?.filter((a) => a.status === "pending").length || 0),
    0
  );
  const committed = contracts.reduce((sum, c) => sum + (c.payment?.fundedAmount || 0), 0);
  const contracted = contracts.reduce((sum, c) => sum + (c.payment?.totalAmount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-stone-900">Company overview</h2>
          <p className="mt-0.5 text-sm text-stone-500">Your contracts, applications, and commitments.</p>
        </div>
        <Link to="/company/create-contract">
          <Button size="sm">
            <PlusCircle className="h-3.5 w-3.5" />
            New contract
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Contracts" value={contracts.length} icon="📋" />
        <Stat label="Pending applications" value={pendingApplicants} icon="🙋" tone="amber" />
        <Stat label="Contracted value" value={formatMoney(contracted)} icon="📄" tone="blue" />
        <Stat label="Funded to date" value={formatMoney(committed)} icon="💰" tone="green" />
      </div>

      <Card>
        <CardHeader
          title="Your contracts"
          subtitle="Open a contract to review applicants and release payments"
          action={
            <Link to="/company/contracts">
              <Button variant="ghost" size="sm">
                Manage <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          }
        />
        <CardBody className="p-0">
          {contracts.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon="🏢"
                title="No contracts yet"
                description="Publish your first contract to start receiving applications from farmers."
                action={
                  <Link to="/company/create-contract">
                    <Button size="sm">
                      <PlusCircle className="h-3.5 w-3.5" />
                      Create contract
                    </Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {contracts.slice(0, 6).map((contract) => {
                const pending = contract.applicants?.filter((a) => a.status === "pending").length || 0;
                const funded = contract.payment?.fundedAmount || 0;
                const total = contract.payment?.totalAmount || 0;
                const pct = total > 0 ? Math.round((funded / total) * 100) : 0;

                return (
                  <li key={contract._id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-stone-900">
                        {contract.cropName} · {contract.quantity} {contract.unit}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-stone-500">
                        {contract.location} · {formatMoney(total)}
                      </p>
                    </div>

                    {pending > 0 && (
                      <Badge tone="amber">
                        {pending} pending
                      </Badge>
                    )}

                    <div className="w-24">
                      <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1 text-right text-[0.62rem] text-stone-400">{pct}% funded</p>
                    </div>

                    <Badge tone={STATUS_TONE[contract.status] || "neutral"}>{contract.status}</Badge>

                    <Link to="/company/contracts">
                      <Button variant="ghost" size="sm">
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: FileText, label: "Publish a contract", detail: "Set crop, price, and payment stages", to: "/company/create-contract" },
          { icon: Users, label: "Review applications", detail: "Approve the farmer you want to work with", to: "/company/contracts" },
          { icon: PlusCircle, label: "Fund a stage", detail: "Release money as milestones are hit", to: "/company/contracts" },
        ].map(({ icon: Icon, label, detail, to }) => (
          <Link key={label} to={to}>
            <Card className="h-full transition-shadow hover:shadow-md">
              <CardBody>
                <Icon className="h-4 w-4 text-emerald-700" />
                <p className="mt-2 text-sm font-medium text-stone-900">{label}</p>
                <p className="mt-0.5 text-xs text-stone-500">{detail}</p>
              </CardBody>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
