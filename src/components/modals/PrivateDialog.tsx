import React, { useId } from 'react';
import { X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useModalA11y } from '../../hooks/useModalA11y';

interface PrivateDialogProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function PrivateDialog({ title, onClose, children }: PrivateDialogProps) {
  const { formatMessage } = useIntl();
  const titleId = useId();
  const panel = useModalA11y(true, onClose);

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-[#1B1813]/65 backdrop-blur-sm p-4"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain bg-[#FAF9F6] text-[#1B1813] p-6 sm:p-9 shadow-xl text-sm">
        <button type="button" onClick={onClose} aria-label={formatMessage({ id: 'dialog.close' })}
          className="absolute right-2 top-2 size-11 grid place-items-center cursor-pointer hover:text-[#735935]">
          <X size={20} />
        </button>
        <p className="font-meta text-[10px] text-[#735935]">Residencias Caroní</p>
        <h2 id={titleId} className="font-serif text-3xl leading-tight mt-3 mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function PrivateField({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium mb-1">{label}</label>
      <input id={id} className="block w-full bg-white border border-[#968E7D] min-h-11 px-3 text-base focus:outline-[#735935]" {...props} />
    </div>
  );
}
