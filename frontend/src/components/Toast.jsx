import React, { useEffect } from 'react';

const Toast = ({ message, type = 'error', onClose, duration = 3000 }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [onClose, duration]);

  return (
    <div className={`toast ${type}`}>
      <div className="toast-content">
        <span>{message}</span>
      </div>
      <div className="toast-progress"></div>
    </div>
  );
};

export default Toast;