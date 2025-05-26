
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import Navigation from "./components/Navigation";
import ProtectedRoute from "./components/ProtectedRoute";
import Home from "./pages/Home";
import ProteinPreparation from "./pages/services/ProteinPreparation";
import LigandPreparation from "./pages/services/LigandPreparation";
import Docking from "./pages/services/Docking";
import Team from "./pages/about/Team";
import Vision from "./pages/about/Vision";
import Contact from "./pages/Contact";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import AdminDashboard from "./pages/admin/Dashboard";
import AdminUsers from "./pages/admin/Users";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Navigation />
          <Routes>
            <Route path="/" element={<Home />} />
            
            {/* Protected Services Routes */}
            <Route path="/services/protein-preparation" element={
              <ProtectedRoute>
                <ProteinPreparation />
              </ProtectedRoute>
            } />
            <Route path="/services/ligand-preparation" element={
              <ProtectedRoute>
                <LigandPreparation />
              </ProtectedRoute>
            } />
            <Route path="/services/docking" element={
              <ProtectedRoute>
                <Docking />
              </ProtectedRoute>
            } />
            
            {/* About Routes */}
            <Route path="/about/team" element={<Team />} />
            <Route path="/about/vision" element={<Vision />} />
            
            {/* General Routes */}
            <Route path="/contact" element={<Contact />} />
            
            {/* Auth Routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            
            {/* Protected Admin Routes */}
            <Route path="/admin/dashboard" element={
              <ProtectedRoute>
                <AdminDashboard />
              </ProtectedRoute>
            } />
            <Route path="/admin/users" element={
              <ProtectedRoute>
                <AdminUsers />
              </ProtectedRoute>
            } />
            
            {/* Catch-all route */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
