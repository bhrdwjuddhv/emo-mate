import Header from "../components/header";
import Footer from "../components/footer";
import { Outlet, useLocation } from "react-router-dom";

export default function AuthLayout() {
  const location = useLocation();

  if (
    location.pathname.startsWith("/chat") ||
    location.pathname.startsWith("/room/")
  ) {
    return <Outlet />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 pt-20">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
