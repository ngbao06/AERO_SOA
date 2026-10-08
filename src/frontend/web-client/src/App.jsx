import React, { useState } from 'react';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AuthModal from './components/auth/AuthModal';
import HomePage from './pages/HomePage';

export default function App() {
  const [isPnrModalOpen, setIsPnrModalOpen] = useState(false);

  return (
    <div className="app-container">
      {/* 1. Header Navbar */}
      <Navbar onOpenPnrModal={() => setIsPnrModalOpen(true)} />

      {/* 2. Global Auth Modal (Login / Register / Google OAuth2) */}
      <AuthModal />

      {/* 3. Main Content: HomePage with all sections from a.txt */}
      <HomePage 
        isPnrModalOpen={isPnrModalOpen} 
        onClosePnrModal={() => setIsPnrModalOpen(false)} 
      />

      {/* 4. Footer */}
      <Footer />
    </div>
  );
}
