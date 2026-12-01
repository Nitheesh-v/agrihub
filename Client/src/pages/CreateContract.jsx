import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sprout, CalendarClock, ShieldCheck, Percent } from "lucide-react";
import { createContract } from "@/services/contractService";
import { useToast } from "@/hooks/useToast";
import { Alert, Button, Card, CardBody, CardHeader, Input, Select } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/format";

const UNITS = ["kg", "quintal", "tonne", "piece", "dozen"];

const STAGES = [
  { key: "sowing", label: "Sowing", description: "Released at planting" },
  { key: "growth", label: "Growth", description: "Mid-season support" },
  { key: "harvest", label: "Harvest", description: "Final tranche" },
];

const EMPTY = {
  cropName: "",
  quantity: "",
  unit: "kg",
  price: "",
  location: "",
  description: "",
  expectedHarvestDate: "",
  sowing: "",
  growth: "",
  harvest: "",
};

export default function CreateContract() {
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState(EMPTY);
  const [risk, setRisk] = useState({ enabled: false, farmerPercentage: 30 });
  const [insurance, setInsurance] = useState({ provider: "", coverageAmount: "" });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const contractValue = Number(form.price) * Number(form.quantity);
  const scheduled =
    (Number(form.sowing) || 0) + (Number(form.growth) || 0) + (Number(form.harvest) || 0);
  const remainder = contractValue - scheduled;
  const overScheduled = scheduled > contractValue && contractValue > 0;

  const validate = () => {
    const next = {};
    if (!form.cropName.trim()) next.cropName = "Enter the crop name";
    if (!form.quantity || Number(form.quantity) <= 0) next.quantity = "Quantity must be above zero";
    if (!form.price || Number(form.price) <= 0) next.price = "Price must be above zero";
    if (!form.location.trim()) next.location = "Where will the crop be grown?";
    if (scheduled <= 0) next.stages = "Allocate at least one payment stage";
    if (overScheduled) next.stages = "Stages cannot exceed the contract value";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      await createContract({
        cropName: form.cropName.trim(),
        quantity: Number(form.quantity),
        unit: form.unit,
        price: Number(form.price),
        location: form.location.trim(),
        description: form.description.trim() || undefined,
        expectedHarvestDate: form.expectedHarvestDate || undefined,
        paymentSchedule: STAGES.filter((stage) => Number(form[stage.key]) > 0).map((stage) => ({
          stage: stage.key,
          amount: Number(form[stage.key]),
        })),
        riskSharing: {
          enabled: risk.enabled,
          farmerPercentage: risk.enabled ? Number(risk.farmerPercentage) : 0,
          companyPercentage: risk.enabled ? 100 - Number(risk.farmerPercentage) : 0,
        },
        insurance: insurance.provider.trim()
          ? {
              provider: insurance.provider.trim(),
              coverageAmount: Number(insurance.coverageAmount) || undefined,
            }
          : undefined,
      });

      toast.success("Contract published — farmers can now apply");
      navigate("/company/contracts");
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not create the contract");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">Create a contract</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          Describe the crop, split the investment across growth stages, and add optional cover.
        </p>
      </div>

      <Card>
        <CardHeader title="Crop details" subtitle="What you're contracting to buy" />
        <CardBody className="space-y-4">
          <Input
            label="Crop name"
            placeholder="e.g. Paddy, Tomatoes, Cotton"
            value={form.cropName}
            onChange={update("cropName")}
            error={errors.cropName}
          />

          <div className="grid gap-4 sm:grid-cols-3">
            <Input
              label="Quantity"
              type="number"
              min="0"
              step="0.01"
              placeholder="1000"
              value={form.quantity}
              onChange={update("quantity")}
              error={errors.quantity}
            />
            <Select label="Unit" value={form.unit} onChange={update("unit")}>
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </Select>
            <Input
              label="Price per unit (₹)"
              type="number"
              min="0"
              step="0.01"
              placeholder="45"
              value={form.price}
              onChange={update("price")}
              error={errors.price}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Location"
              placeholder="e.g. Thanjavur, Tamil Nadu"
              value={form.location}
              onChange={update("location")}
              error={errors.location}
            />
            <Input
              label="Expected harvest (optional)"
              type="date"
              value={form.expectedHarvestDate}
              onChange={update("expectedHarvestDate")}
            />
          </div>

          {contractValue > 0 && (
            <div className="rounded-lg bg-emerald-50 px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-emerald-600">Contract value</p>
              <p className="text-xl font-semibold text-emerald-900">{formatMoney(contractValue)}</p>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Stage funding"
          subtitle="Money released to the farmer as each stage is reached"
        />
        <CardBody className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {STAGES.map((stage) => (
              <div key={stage.key}>
                <Input
                  label={`${stage.label} (₹)`}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={form[stage.key]}
                  onChange={update(stage.key)}
                />
                <p className="mt-1 text-xs text-stone-400">{stage.description}</p>
              </div>
            ))}
          </div>

          {errors.stages && <Alert tone="error">{errors.stages}</Alert>}

          {contractValue > 0 && !overScheduled && (
            <div className="flex items-center justify-between rounded-lg bg-stone-50 px-4 py-2.5 text-sm">
              <span className="text-stone-600">Settled at harvest</span>
              <span className="font-semibold text-stone-900">{formatMoney(Math.max(remainder, 0))}</span>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Risk sharing & insurance" subtitle="Optional protections for both sides" />
        <CardBody className="space-y-5">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={risk.enabled}
              onChange={(e) => setRisk({ ...risk, enabled: e.target.checked })}
              className="mt-1 h-4 w-4 rounded border-stone-300 text-emerald-700 focus:ring-emerald-500"
            />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-medium text-stone-900">
                <Percent className="h-3.5 w-3.5" />
                Enable risk sharing
              </span>
              <span className="mt-0.5 block text-xs text-stone-500">
                If the harvest underperforms, the loss is split between you and the farmer.
              </span>
            </span>
          </label>

          {risk.enabled && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-stone-500">
                  Farmer bears {risk.farmerPercentage}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={risk.farmerPercentage}
                  onChange={(e) => setRisk({ ...risk, farmerPercentage: e.target.value })}
                  className="w-full accent-emerald-600"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-stone-500">
                  Company bears {100 - Number(risk.farmerPercentage)}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={100 - risk.farmerPercentage}
                  onChange={(e) => setRisk({ ...risk, farmerPercentage: 100 - Number(e.target.value) })}
                  className="w-full accent-emerald-600"
                />
              </div>
            </div>
          )}

          <div className="grid gap-4 border-t border-stone-100 pt-4 sm:grid-cols-2">
            <Input
              label="Insurance provider (optional)"
              placeholder="e.g. IFFCO-Tokio"
              value={insurance.provider}
              onChange={(e) => setInsurance({ ...insurance, provider: e.target.value })}
              hint="Leave blank if not insuring this crop"
            />
            <Input
              label="Coverage amount (₹)"
              type="number"
              min="0"
              placeholder="50000"
              value={insurance.coverageAmount}
              onChange={(e) => setInsurance({ ...insurance, coverageAmount: e.target.value })}
              disabled={!insurance.provider}
            />
          </div>

          {insurance.provider && (
            <Alert tone="success">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4" />
                {insurance.provider} cover{" "}
                {insurance.coverageAmount ? `of ${formatMoney(insurance.coverageAmount)}` : ""} will be
                included in the agreement.
              </span>
            </Alert>
          )}
        </CardBody>
      </Card>

      <div className="flex items-center gap-3">
        <Button type="submit" loading={saving}>
          <Sprout className="h-4 w-4" />
          Publish contract
        </Button>
        <Button type="button" variant="ghost" onClick={() => setForm(EMPTY)}>
          Reset
        </Button>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-stone-400">
          <CalendarClock className="h-3.5 w-3.5" />
          Farmers can apply as soon as it is published
        </span>
      </div>
    </form>
  );
}
