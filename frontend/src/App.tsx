import { Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Recovery from "@/pages/Recovery";
import Landing from "@/pages/Landing";
import { LoginPage, RegisterPage } from "@/pages/Auth";
import Dashboard from "@/pages/Dashboard";
import Builder from "@/pages/Builder";
import Editor from "@/pages/Editor";
import PreviewPage from "@/pages/Preview";
import PublicStore from "@/pages/PublicStore";
import PublicProduct from "@/pages/PublicProduct";
import CheckoutPage from "@/pages/Checkout";
import OrdersPage from "@/pages/Orders";
import { NotFoundPage, ProfilePage } from "@/pages/Profile";
import CustomerAuth from "@/pages/CustomerAuth";
import { CustomerAccountPage, CustomerCartPage, CustomerOrdersPage } from "@/pages/CustomerAccount";
import StoreDirectory from "@/pages/StoreDirectory";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/stores" element={<StoreDirectory />} />
        <Route path="/forgot-password" element={<Recovery />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/s/:slug" element={<PublicStore />} />
        <Route path="/s/:slug/products" element={<PublicStore view="catalog" />} />
        <Route path="/s/:slug/products/:productId" element={<PublicProduct />} />
        <Route path="/s/:slug/checkout" element={<CheckoutPage />} />
        <Route path="/s/:slug/customer/login" element={<CustomerAuth mode="login" />} />
        <Route path="/s/:slug/customer/register" element={<CustomerAuth mode="register" />} />
        <Route path="/s/:slug/customer/forgot-password" element={<CustomerAuth mode="forgot" />} />
        <Route path="/s/:slug/customer/reset-password" element={<CustomerAuth mode="reset" />} />
        <Route path="/s/:slug/customer/account" element={<CustomerAccountPage />} />
        <Route path="/s/:slug/customer/cart" element={<CustomerCartPage />} />
        <Route path="/s/:slug/customer/orders" element={<CustomerOrdersPage />} />
        <Route path="/customer/login" element={<CustomerAuth mode="login" />} />
        <Route path="/customer/register" element={<CustomerAuth mode="register" />} />
        <Route path="/customer/forgot-password" element={<CustomerAuth mode="forgot" />} />
        <Route path="/customer/reset-password" element={<CustomerAuth mode="reset" />} />
        <Route path="/customer/account" element={<CustomerAccountPage />} />
        <Route path="/customer/cart" element={<CustomerCartPage />} />
        <Route path="/customer/orders" element={<CustomerOrdersPage />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/orders" element={<ProtectedRoute><OrdersPage /></ProtectedRoute>} />
        <Route path="/builder" element={<ProtectedRoute><Builder /></ProtectedRoute>} />
        <Route path="/editor/:id" element={<ProtectedRoute><Editor /></ProtectedRoute>} />
        <Route path="/preview/:id" element={<ProtectedRoute><PreviewPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <Toaster richColors />
    </>
  );
}
