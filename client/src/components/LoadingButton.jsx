import React from 'react';
import { Loader2 } from 'lucide-react';

export default function LoadingButton({
  loading = false,
  loadingText,
  icon: Icon,
  children,
  disabled,
  type = 'button',
  className = 'btn btn-primary',
  ...rest
}) {
  return (
    <button
      type={type}
      className={className}
      disabled={loading || disabled}
      aria-busy={loading}
      {...rest}
    >
      {loading ? <Loader2 size={16} className="spin" /> : Icon ? <Icon size={16} /> : null}
      <span>{loading && loadingText ? loadingText : children}</span>
    </button>
  );
}
