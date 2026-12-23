import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export default function PlatformDialog({
  title, onClose, children, wide = false,
}: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog?.showModal) dialog.showModal();
    else dialog?.setAttribute('open', '');
    return () => {
      if (dialog?.open && dialog.close) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`platform-dialog${wide ? ' platform-dialog-wide' : ''}`}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
    >
      <header className="platform-dialog-header">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close dialog">
          <X size={18} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
