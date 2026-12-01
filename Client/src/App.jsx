import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  LayoutDashboard,
  FileText,
  Sprout,
  PlusCircle,
  ShoppingBasket,
  ShoppingCart,
  Package,
  ShieldCheck,
  ClipboardList,
} from "lucide-react";

import { ToastProvider } from "@/components/Toast";
import ProtectedRoute, { ROLE_HOME } from "@/routes/ProtectedRoute";
import { refreshUser } from "@/redux/slices/authSlice";

import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import VerifyUser from "@/pages/VerifyUser";
import NotFound from "@/pages/NotFound";

import DashboardLayout from "@/pages/layouts/DashboardLayout";

import FarmerDashboard from "@/pages/FarmerDashboard";
import FarmerContracts from "@/pages/FarmerContracts";
import FarmerMyContracts from "@/pages/FarmerMyContracts";
import AddCrop from "@/pages/AddCrop";
import MyProducts from "@/pages/MyProducts";

import CompanyDashboard from "@/pages/CompanyDashboard";
import CreateContract from "@/pages/CreateContract";
import CompanyContracts from "@/pages/CompanyContracts";

import Marketplace from "@/pages/Marketplace";
import Cart from "@/pages/Cart";
import MyOrders from "@/pages/MyOrders";

import AdminPanel from "@/pages/AdminPanel";

const FARMER_NAV = [
  { to: "/farmer", label: "Dashboard", icon: LayoutDashboard },
  { to: "/farmer/contracts", label: "Find Contracts", icon: ClipboardList },
  { to: "/farmer/my-contracts", label: "My Contracts", icon: FileText },
  { to: "/farmer/add-crop", label: "Add Produce", icon: PlusCircle },
  { to: "/farmer/products", label: "My Listings", icon: Sprout },
];

const COMPANY_NAV = [
  { to: "/company", label: "Dashboard", icon: LayoutDashboard },
  { to: "/company/create-contract", label: "New Contract", icon: PlusCircle },
  { to: "/company/contracts", label: "My Contracts", icon: FileText },
];

const BUYER_NAV = [
  { to: "/buyer", label: "Marketplace", icon: ShoppingBasket },
  { to: "/buyer/cart", label: "Cart", icon: ShoppingCart },
  { to: "/buyer/orders", label: "My Orders", icon: Package },
];

const ADMIN_NAV = [{ to: "/admin", label: "Verifications", icon: ShieldCheck }];

/** Send an already-authenticated user straight to their dashboard. */
const GuestOnly = ({ children }) => {
  const { token, user } = useSelector((state) => state.auth);
  if (token && user) return <Navigate to={ROLE_HOME[user.role] || "/"} replace />;
  return children;
};

export default function App() {
  const dispatch = useDispatch();
  const { token } = useSelector((state) => state.auth);

  // Re-hydrate the user on load so a verification approved while the tab was
  // closed is reflected without requiring a sign-out.
  useEffect(() => {
    if (token) dispatch(refreshUser());
  }, [dispatch, token]);

  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* 🌍 Public */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />

          {/* Verification — needs a token, not verification */}
          <Route element={<ProtectedRoute allowUnverified />}>
            <Route path="/verify" element={<VerifyUser />} />
          </Route>

          {/* 👨‍🌾 Farmer */}
          <Route element={<ProtectedRoute role="farmer" />}>
            <Route path="/farmer" element={<DashboardLayout role="farmer" navItems={FARMER_NAV} title="Farmer Dashboard" />}>
              <Route index element={<FarmerDashboard />} />
              <Route path="contracts" element={<FarmerContracts />} />
              <Route path="my-contracts" element={<FarmerMyContracts />} />
              <Route path="add-crop" element={<AddCrop />} />
              <Route path="products" element={<MyProducts />} />
            </Route>
          </Route>

          {/* 🏢 Company */}
          <Route element={<ProtectedRoute role="company" />}>
            <Route path="/company" element={<DashboardLayout role="company" navItems={COMPANY_NAV} title="Company Dashboard" />}>
              <Route index element={<CompanyDashboard />} />
              <Route path="create-contract" element={<CreateContract />} />
              <Route path="contracts" element={<CompanyContracts />} />
            </Route>
          </Route>

          {/* 🛒 Buyer */}
          <Route element={<ProtectedRoute role="buyer" />}>
            <Route path="/buyer" element={<DashboardLayout role="buyer" navItems={BUYER_NAV} title="Marketplace" />}>
              <Route index element={<Marketplace />} />
              <Route path="cart" element={<Cart />} />
              <Route path="orders" element={<MyOrders />} />
            </Route>
          </Route>

          {/* 👨‍💼 Admin */}
          <Route element={<ProtectedRoute role="admin" />}>
            <Route path="/admin" element={<DashboardLayout role="admin" navItems={ADMIN_NAV} title="Admin Console" />}>
              <Route index element={<AdminPanel />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}
