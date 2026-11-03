import React from 'react';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import ToastNotification from '../common/ToastNotification';
import './AdminLayout.css';

export default function AdminLayout({ children }) {
  return (
    <div className="admin-layout-root">
      <Sidebar />
      <div className="admin-main-wrapper">
        <Topbar />
        <main className="admin-content-area">
          {children}
        </main>
      </div>
      <ToastNotification />
    </div>
  );
}

