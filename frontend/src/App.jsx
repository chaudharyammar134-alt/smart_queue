import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseClient';

// --- PAGE IMPORTS ---
import Home from './pages/Home';
import QueueStatus from './pages/QueueStatus';
import AdminLogin from './pages/AdminLogin'; 
import AdminDashboard from './pages/AdminDashboard';
import CreateSalon from './pages/CreateSalon'; 
import ForgotPassword from './pages/ForgotPassword';
import {
  ContactUsPage,
  PricingPage,
  PrivacyPolicyPage,
  RefundPolicyPage,
  ShippingPolicyPage,
  TermsPage,
} from './pages/PolicyPages';

// --- PROTECTED ROUTE COMPONENT ---
// This ensures only logged-in staff can see the dashboard
const ProtectedRoute = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) return null; // Or a loading spinner
  return user ? children : <Navigate to="/admin-login" />;
};

function App() {
  return (
    <Router>
      <div className="app-main-container">
        <Routes>
          {/* 1. CUSTOMER FACING ROUTES */}
          {/* Landing page for joining or looking up tickets */}
          <Route path="/" element={<Home />} />
          
          {/* Dynamic route for live ticket tracking */}
          <Route path="/status/:salonId/:ticketId" element={<QueueStatus />} />

          {/* 2. STAFF / ADMIN ROUTES */}
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/create-salon" element={<CreateSalon />} />
          <Route path="/contact-us" element={<ContactUsPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
          <Route path="/terms-and-conditions" element={<TermsPage />} />
          <Route path="/shipping-policy" element={<ShippingPolicyPage />} />
          <Route path="/cancellation-and-refunds" element={<RefundPolicyPage />} />
          
          {/* Protected Dashboard */}
          <Route 
            path="/admin-dashboard" 
            element={
              <ProtectedRoute>
                <AdminDashboard />
              </ProtectedRoute>
            } 
          />

          {/* 3. SAFETY REDIRECT */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>

      {/* Global Style Reset: Luxury Dark Theme */}
      <style>{`
        * {
          box-sizing: border-box;
          font-family: 'Inter', -apple-system, sans-serif;
        }

        body, html {
          margin: 0;
          padding: 0;
          background-color: #0B0C10; /* Deep Obsidian */
          color: #fff;
          overflow-x: hidden;
        }

        .app-main-container {
          min-height: 100vh;
          width: 100%;
          display: flex;
          flex-direction: column;
        }

        /* Premium Scrollbars */
        ::-webkit-scrollbar {
          width: 6px;
        }
        ::-webkit-scrollbar-track {
          background: #0B0C10;
        }
        ::-webkit-scrollbar-thumb {
          background: #1f2833;
          border-radius: 10px;
        }
        ::-webkit-scrollbar-thumb:hover {
          background: #66FCF1; /* Teal glow */
        }
      `}</style>
    </Router>
  );
}

export default App;
