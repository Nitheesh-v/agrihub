import { useState } from "react";
import { Link } from "react-router-dom";
import { PlusCircle, Pencil, Trash2, MapPin } from "lucide-react";
import { getMyCrops, updateCrop, deleteCrop } from "@/services/cropService";
import { useAsyncData, useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, EmptyState, Input, Spinner } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/format";

export default function MyProducts() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsyncData(
    () => getMyCrops().then((r) => r.data.crops),
    []
  );

  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(null);

  const startEdit = (crop) => {
    setEditing(crop._id);
    setDraft({ price: crop.price, quantity: crop.quantity });
  };

  const saveEdit = async (id) => {
    setBusy(id);
    try {
      await updateCrop(id, {
        price: Number(draft.price),
        quantity: Number(draft.quantity),
      });
      toast.success("Listing updated");
      setEditing(null);
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not update");
    } finally {
      setBusy(null);
    }
  };

  const withdraw = async (crop) => {
    if (!window.confirm(`Remove "${crop.name}" from the marketplace?`)) return;

    setBusy(crop._id);
    try {
      await deleteCrop(crop._id);
      toast.success("Listing removed");
      reload();
    } catch (err) {
      toast.error(err.friendlyMessage || "Could not remove the listing");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <Spinner label="Loading your listings…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const crops = data || [];

  if (crops.length === 0) {
    return (
      <EmptyState
        icon="🌱"
        title="You haven't listed any produce"
        description="Add your first listing and it will appear in the buyer marketplace straight away."
        action={
          <Link to="/farmer/add-crop">
            <Button>
              <PlusCircle className="h-4 w-4" />
              Add produce
            </Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-stone-900">My listings</h2>
          <p className="mt-0.5 text-sm text-stone-500">
            {crops.filter((c) => c.isActive).length} live of {crops.length} total
          </p>
        </div>
        <Link to="/farmer/add-crop">
          <Button size="sm">
            <PlusCircle className="h-3.5 w-3.5" />
            Add produce
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {crops.map((crop) => (
          <Card key={crop._id} className={!crop.isActive ? "opacity-60" : undefined}>
            <CardBody className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-stone-900">{crop.name}</h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500">
                    <MapPin className="h-3 w-3" />
                    {crop.location || "No location set"}
                  </p>
                </div>
                <Badge tone={crop.isActive ? "green" : "neutral"}>
                  {crop.isActive ? "live" : "removed"}
                </Badge>
              </div>

              {editing === crop._id ? (
                <div className="space-y-2">
                  <Input
                    label="Price (₹)"
                    type="number"
                    min="0"
                    value={draft.price}
                    onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                  />
                  <Input
                    label={`Quantity (${crop.unit})`}
                    type="number"
                    min="0"
                    value={draft.quantity}
                    onChange={(e) => setDraft({ ...draft, quantity: e.target.value })}
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => saveEdit(crop._id)} loading={busy === crop._id}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-baseline justify-between">
                    <span className="text-lg font-semibold text-stone-900">
                      {formatMoney(crop.price)}
                      <span className="text-xs font-normal text-stone-400"> / {crop.unit}</span>
                    </span>
                    <span className="text-xs text-stone-500">
                      {crop.quantity} {crop.unit} left
                    </span>
                  </div>

                  {crop.isActive && (
                    <div className="flex gap-2 border-t border-stone-100 pt-3">
                      <Button size="sm" variant="secondary" onClick={() => startEdit(crop)}>
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => withdraw(crop)}
                        loading={busy === crop._id}
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </Button>
                    </div>
                  )}
                </>
              )}
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
