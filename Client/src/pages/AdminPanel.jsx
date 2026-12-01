import { useState } from "react";
import { Search, Check, X, ShieldCheck } from "lucide-react";
import { getUsers, verifyUser } from "@/services/adminService";
import { useAsyncData, useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Input, Select, Spinner, Stat } from "@/components/ui/primitives";
import { formatDate } from "@/lib/format";

const STATUS_TONE = { pending: "amber", verified: "green", rejected: "red" };

export default function AdminPanel() {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("pending");
  const [busy, setBusy] = useState(null);

  const { data, loading, error, reload } = useAsyncData(
    () => getUsers().then((r) => r.data.users),
    []
  );

  const users = data || [];

  const handleVerify = async (userId, status) => {
    setBusy(userId);
    try {
      await verifyUser({ userId, status });
      toast.success(`User ${status === "verified" ? "approved" : "rejected"}`);
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Action failed");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Spinner label="Loading users…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const counts = {
    pending: users.filter((u) => (u.verification?.status || "pending") === "pending").length,
    verified: users.filter((u) => u.verification?.status === "verified").length,
    rejected: users.filter((u) => u.verification?.status === "rejected").length,
  };

  const filtered = users
    .filter((user) => (filter === "all" ? true : (user.verification?.status || "pending") === filter))
    .filter(
      (user) =>
        !search ||
        user.name?.toLowerCase().includes(search.toLowerCase()) ||
        user.email?.toLowerCase().includes(search.toLowerCase())
    );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">User verification</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          Review submitted documents and grant trading access.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Awaiting review" value={counts.pending} icon="⏳" tone="amber" />
        <Stat label="Verified" value={counts.verified} icon="✅" tone="green" />
        <Stat label="Rejected" value={counts.rejected} icon="⛔" tone="red" />
      </div>

      <Card>
        <CardHeader
          title={`${filtered.length} user${filtered.length === 1 ? "" : "s"}`}
          action={
            <div className="flex gap-2">
              <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="w-32">
                <option value="pending">Pending</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
                <option value="all">All</option>
              </Select>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <Input
                  placeholder="Search name or email"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-56 pl-8"
                />
              </div>
            </div>
          }
        />

        <CardBody className="p-0">
          {filtered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon="✅"
                title="Nothing to review"
                description={
                  filter === "pending"
                    ? "All caught up — there are no pending verification requests."
                    : "No users match this filter."
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-stone-100 text-left text-xs uppercase tracking-wide text-stone-400">
                  <tr>
                    <th className="px-5 py-3 font-medium">User</th>
                    <th className="px-5 py-3 font-medium">Role</th>
                    <th className="px-5 py-3 font-medium">Document</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filtered.map((user) => {
                    const status = user.verification?.status || "pending";

                    return (
                      <tr key={user._id} className="hover:bg-stone-50/60">
                        <td className="px-5 py-3">
                          <p className="font-medium text-stone-900">{user.name}</p>
                          <p className="text-xs text-stone-500">{user.email}</p>
                          <p className="text-[0.68rem] text-stone-400">
                            Joined {formatDate(user.createdAt)}
                          </p>
                        </td>
                        <td className="px-5 py-3 capitalize text-stone-600">{user.role}</td>
                        <td className="px-5 py-3">
                          {user.verification?.documentUrl ? (
                            <a
                              href={user.verification.documentUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="text-xs font-medium text-emerald-700 hover:underline"
                            >
                              Open document ↗
                            </a>
                          ) : (
                            <span className="text-xs text-stone-400">Not submitted</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          <Badge tone={STATUS_TONE[status]}>{status}</Badge>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-2">
                            {status !== "verified" && (
                              <Button
                                size="sm"
                                onClick={() => handleVerify(user._id, "verified")}
                                loading={busy === user._id}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                            )}
                            {status !== "rejected" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleVerify(user._id, "rejected")}
                                loading={busy === user._id}
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <p className="flex items-center gap-1.5 text-xs text-stone-400">
        <ShieldCheck className="h-3.5 w-3.5" />
        Only admins can see submitted documents. Handle them in line with your data-retention policy.
      </p>
    </div>
  );
}
