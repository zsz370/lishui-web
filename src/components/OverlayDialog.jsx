import { useId, useLayoutEffect, useRef } from 'react';
import { X } from '@phosphor-icons/react';
import './OverlayDialog.css';

export default function OverlayDialog({ title, onClose, className = '', children }) {
  const dialog = useRef(null), titleId = useId();
  useLayoutEffect(() => {
    const element = dialog.current, previous = document.activeElement;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll:true });
    };
  }, []);
  return <dialog ref={dialog} className={`visitor-dialog${className ? ` ${className}` : ''}`} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target !== dialog.current) return; const rect = dialog.current.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose(); }}>
    <header><h2 id={titleId}>{title}</h2><button type="button" aria-label="关闭窗口" onClick={onClose} autoFocus><X size={20} aria-hidden="true" /></button></header>
    <div className="visitor-dialog-content">{children}</div>
  </dialog>;
}
