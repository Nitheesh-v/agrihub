import { useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import { Search, ShoppingCart, MapPin, Package } from "lucide-react";
import { getCrops } from "@/services/cropService";
import { addToCart } from "@/redux/slices/cartSlice";
import { useAsyncData, useToast } from "@/hooks/useToast";
import { Alert, Badge, Button, Card, CardBody, EmptyState, Input, Select, Spinner } from "@/components/ui/primitives";
import { formatMoney } from "@/lib/format";

export default function Marketplace() {
  const dispatch = useDispatch();
  const toast = useToast();

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("newest");
  const [added, setAdded] = useState(null);

  const { data, loading, error } = useAsyncData(() => getCrops().then((r) => r.data.crops), []);

  const handleAdd = (crop) => {
    dispatch(
      addToCart({
        crop: {
          _id: crop._id,
          name: crop.name,
          price: Number(crop.price),
          unit: crop.unit,
          quantity: crop.quantity,
        },
        quantity: 1,
      })
    );
    setAdded(crop._id);
    toast.success(`${crop.name} added to cart`);
    setTimeout(() => setAdded(null), 1500);
  };

  if (loading) return <Spinner label="Loading the marketplace…" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  let crops = data || [];

  crops = crops.filter(
    (crop) =>
      !search ||
      crop.name?.toLowerCase().includes(search.toLowerCase()) ||
      crop.location?.toLowerCase().includes(search.toLowerCase())
  );

  const sorters = {
    newest: () => 0,
    priceAsc: (a, b) => a.price - b.price,
    priceDesc: (a, b) => b.price - a.price,
    nameAsc: (a, b) => a.name.localeCompare(b.name),
  };
  crops = [...crops].sort(sorters[sort]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-semibold text-stone-900">Fresh from the farm</h2>
          <p className="mt-0.5 text-sm text-stone-500">
            {crops.length} listing{crops.length === 1 ? "" : "s"} available
          </p>
        </div>

        <div className="flex gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              placeholder="Search produce or location"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={sort} onChange={(e) => setSort(e.target.value)} className="w-36">
            <option value="newest">Newest</option>
            <option value="priceAsc">Price: low to high</option>
            <option value="priceDesc">Price: high to low</option>
            <option value="nameAsc">Name A–Z</option>
          </Select>
        </div>
      </div>

      {crops.length === 0 ? (
        <EmptyState
          icon="🧺"
          title="Nothing available right now"
          description={
            search
              ? "No listings match your search. Try a different crop or location."
              : "Farmers haven't listed any produce yet. Check back soon."
          }
          action={
            search ? (
              <Button variant="secondary" size="sm" onClick={() => setSearch("")}>
                Clear search
              </Button>
            ) : (
              <Link to="/buyer/cart">
                <Button variant="secondary" size="sm">
                  View cart
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {crops.map((crop) => {
            const soldOut = Number(crop.quantity) <= 0;

            return (
              <Card key={crop._id} className="overflow-hidden">
                <div className="h-1 bg-gradient-to-r from-emerald-700 via-emerald-400 to-amber-400" />
                <CardBody className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-stone-900">{crop.name}</h3>
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-stone-500">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {crop.location || "Location not set"}
                      </p>
                    </div>
                    {soldOut ? (
                      <Badge tone="red">Sold out</Badge>
                    ) : (
                      <Badge tone="green">{crop.quantity} {crop.unit}</Badge>
                    )}
                  </div>

                  {crop.description && (
                    <p className="line-clamp-2 text-xs leading-relaxed text-stone-500">{crop.description}</p>
                  )}

                  <div className="flex items-end justify-between border-t border-stone-100 pt-3">
                    <div>
                      <p className="text-lg font-semibold text-stone-900">{formatMoney(crop.price)}</p>
                      <p className="text-xs text-stone-400">per {crop.unit}</p>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => handleAdd(crop)}
                      disabled={soldOut}
                      variant={added === crop._id ? "accent" : "primary"}
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      {added === crop._id ? "Added" : "Add"}
                    </Button>
                  </div>

                  {crop.farmer?.name && (
                    <p className="flex items-center gap-1 text-[0.68rem] text-stone-400">
                      <Package className="h-3 w-3" />
                      Sold by {crop.farmer.name}
                    </p>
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
