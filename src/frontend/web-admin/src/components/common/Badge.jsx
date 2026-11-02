import React from 'react';
import './Badge.css';

export default function Badge({ children, variant = 'neutral', withDot = false, className = '' }) {
  return (
    <span className={`badge badge-${variant} ${className}`}>
      {withDot && <span className="badge-dot" />}
      {children}
    </span>
  );
}

