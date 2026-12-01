import { useState } from "react";
import { Link } from "react-router-dom";
import { Sprout, IndianRupee, Package, MapPin } from "lucide-react";
import { createCrop } from "@/services/cropService";
import { useToast } from "@/hooks/useToast";
import { Button, Card, CardBody, CardHeader, Input, Select, Alert } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/format";

const UNITS = ["kg", "quintal", "tonne", "piece", "dozen"];

const EMPTY = { name: "", price: "", quantity: "", unit: "kg", location: "", description: "" };

export default function AddCrop() {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const update = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  const preview = Number(form.price) * Number(form.quantity);

  const validate = () => {
    const next = {};
    if (!form.name.trim()) next.name = "Give your produce a name";
    if (!form.price || Number(form.price) <= 0) next.price = "Enter a price above zero";
    if (!form.quantity || Number(form.quantity) <= 0) next.quantity = "Enter the available quantity";
    if (!form.location.trim()) next.location = "Where can buyers collect this?";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      await createCrop({
        name: form.name.trim(),
        price: Number(form.price),
        quantity: Number(form.quantity),
        unit: form.unit,
        location: form.location.trim(),
        description: form.description.trim() || undefined,
      });

      toast.success(`${form.name} is now live on the marketplace`);
      setForm(EMPTY);
      setErrors({});
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not publish this listing");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-stone-900">List produce for sale</h2>
        <p className="mt-0.5 text-sm text-stone-500">
          Buyers see this immediately in the marketplace. You can edit or withdraw it any time.
        </p>
      </div>

      <Card>
        <CardHeader title="Produce details" subtitle="All fields marked required must be filled" />
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="What are you selling?"
              placeholder="e.g. Tomatoes, Basmati Rice"
              value={form.name}
              onChange={update("name")}
              error={errors.name}
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  label="Price per unit (₹)"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="32"
                  value={form.price}
                  onChange={update("price")}
                  error={errors.price}
                />
              </div>
              <Select label="Unit" value={form.unit} onChange={update("unit")}>
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </Select>
            </div>

            <Input
              label="Quantity available"
              type="number"
              min="0"
              step="0.01"
              placeholder="500"
              value={form.quantity}
              onChange={update("quantity")}
              error={errors.quantity}
            />

            <Input
              label="Location"
              placeholder="e.g. Coimbatore, Tamil Nadu"
              value={form.location}
              onChange={update("location")}
              error={errors.location}
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium uppercase tracking-wide text-stone-500">
                Description (optional)
              </label>
              <textarea
                rows={3}
                placeholder="Grade, variety, harvest date, packaging…"
                value={form.description}
                onChange={update("description")}
                className="w-full rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
              />
            </div>

            {preview > 0 && (
              <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <span className="text-xs uppercase tracking-wide text-emerald-600">Total listing value</span>
                <p className="text-lg font-semibold">{formatMoney(preview)}</p>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" loading={saving}>
                <Sprout className="h-4 w-4" />
                Publish listing
              </Button>
              <Link to="/farmer/products">
                <Button type="button" variant="ghost">
                  Manage listings
                </Button>
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: IndianRupee, text: "Set your own price — no commission" },
          { icon: Package, text: "Buyers see live stock levels" },
          { icon: MapPin, text: "Local buyers find you by location" },
        ].map(({ icon: Icon, text }) => (
          <div key={text} className="flex items-start gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2.5">
            <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <p className="text-xs text-stone-600">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
