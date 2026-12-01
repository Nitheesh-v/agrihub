import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import { ShieldCheck, Upload, CheckCircle2, Clock, LogOut } from "lucide-react";
import { submitVerification } from "@/services/authService";
import { setUser, logout, refreshUser } from "@/redux/slices/authSlice";
import { useToast } from "@/hooks/useToast";
import { Button, Input, Select, Card, CardHeader, CardBody, Alert, Badge } from "@/components/ui/primitives";
import { ROLE_HOME } from "@/routes/ProtectedRoute";

const DOC_TYPES = [
  "Aadhaar Card",
  "PAN Card",
  "Driving License",
  "GST Certificate",
  "Company Registration",
  "Farmer ID",
];

export default function VerifyUser() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useSelector((state) => state.auth);

  const [form, setForm] = useState({ documentUrl: "", documentType: "Aadhaar Card" });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const status = user?.verification?.status || "pending";
  const isVerified = user?.isVerified;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!/^https?:\/\/.+/i.test(form.documentUrl.trim())) {
      setError("Paste a direct link that starts with http:// or https://");
      return;
    }

    setSubmitting(true);
    try {
      await submitVerification({
        documentUrl: form.documentUrl.trim(),
        documentType: form.documentType,
      });

      const refreshed = await refreshUser();
      if (refreshed.payload) dispatch(setUser(refreshed.payload));

      setSubmitted(true);
      toast.success("Documents submitted — an admin will review them shortly");
    } catch (err) {
      setError(err.friendlyMessage || "Could not submit your documents");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700">
              <ShieldCheck className="h-4.5 w-4.5 text-white" />
            </span>
            <div>
              <p className="text-sm font-semibold text-stone-900">Account verification</p>
              <p className="text-xs text-stone-500">Step 1 of 1 — takes under a minute</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={() => dispatch(logout())}>
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>

        {isVerified && (
          <Alert tone="success" className="mb-6">
            <div className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                Your account is verified.
              </span>
              <Button size="sm" onClick={() => navigate(ROLE_HOME[user.role] || "/")}>
                Go to dashboard
              </Button>
            </div>
          </Alert>
        )}

        {!isVerified && status === "pending" && (
          <Alert tone="warning" className="mb-6">
            <span className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              {submitted || user?.verification?.documentUrl
                ? "Your documents are under review. You'll get access as soon as an admin approves them."
                : "Submit an ID document to unlock the full platform."}
            </span>
          </Alert>
        )}

        {status === "rejected" && (
          <Alert tone="error" className="mb-6">
            Your last submission was rejected
            {user?.verification?.rejectionReason ? `: ${user.verification.rejectionReason}` : "."} Please
            submit a clearer document.
          </Alert>
        )}

        <Card>
          <CardHeader
            title="Document submission"
            subtitle="Paste a shareable link to your document (Drive, Dropbox, etc.)"
            action={<Badge tone={isVerified ? "green" : status === "rejected" ? "red" : "amber"}>{status}</Badge>}
          />

          <CardBody className="space-y-5">
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-relaxed text-blue-900">
              <strong className="font-semibold">Why we ask:</strong> trading on AgriHub involves real
              money and legal contracts, so both parties need to be identifiable. Your document is
              only visible to platform admins and is never shared with other users.
            </div>

            {error && <Alert tone="error">{error}</Alert>}

            <form onSubmit={handleSubmit} className="space-y-4">
              <Select
                label="Document type"
                name="documentType"
                value={form.documentType}
                onChange={(e) => setForm({ ...form, documentType: e.target.value })}
              >
                {DOC_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>

              <Input
                label="Document link"
                name="documentUrl"
                type="url"
                placeholder="https://drive.google.com/file/d/..."
                value={form.documentUrl}
                onChange={(e) => setForm({ ...form, documentUrl: e.target.value })}
                hint="Set the file to 'anyone with the link can view' so reviewers can open it"
                disabled={isVerified}
              />

              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={submitting} disabled={isVerified || !form.documentUrl.trim()}>
                  <Upload className="h-4 w-4" />
                  Submit for verification
                </Button>
                {form.documentUrl && !isVerified && (
                  <Button type="button" variant="ghost" onClick={() => setForm({ ...form, documentUrl: "" })}>
                    Clear
                  </Button>
                )}
              </div>
            </form>
          </CardBody>
        </Card>

        <p className="mt-6 text-center text-xs text-stone-400">
          Having trouble? Email support@agrihub.example and we'll verify you manually.
        </p>
      </div>
    </div>
  );
}
