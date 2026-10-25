import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useToastStore } from '../../stores/useToastStore';
import './ToastNotification.css';

export default function ToastNotification() {
  const { toast, hideToast } = useToastStore();

  if (!toast) return null;

  const { type, message, isExiting } = toast;

  const renderIcon = () => {
    switch (type) {
      case 'success':
        return <CheckCircle2 size={20} className="toast-icon success" />;
      case 'error':
        return <AlertCircle size={20} className="toast-icon error" />;
      default:
        return <Info size={20} className="toast-icon info" />;
    }
  };

  return (
    <div className="toast-container" role="region" aria-live="polite">
      <div className={`toast-item toast-${type} ${isExiting ? 'toast-exiting' : ''}`}>
        <div className="toast-icon-wrapper">
          {renderIcon()}
        </div>
        <div className="toast-message">
          {message}
        </div>
        <button
          type="button"
          className="toast-close-btn"
          onClick={hideToast}
          aria-label="Đóng thông báo"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

