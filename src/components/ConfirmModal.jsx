import React from 'react';
import './ConfirmModal.css';

function ConfirmModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title, 
  desc, 
  confirmText = '확인', 
  cancelText = '취소',
  isDanger = false
}) {
  if (!isOpen) return null;

  return (
    <div className="confirm-modal-overlay" onClick={onClose}>
      <div className="confirm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="confirm-modal-content">
          <h3 className="confirm-modal-title">{title}</h3>
          <p className="confirm-modal-desc">{desc}</p>
        </div>
        <div className="confirm-modal-actions">
          <button className="confirm-cancel-btn" onClick={onClose}>
            {cancelText}
          </button>
          <button 
            className={`confirm-action-btn ${isDanger ? 'danger' : ''}`} 
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
