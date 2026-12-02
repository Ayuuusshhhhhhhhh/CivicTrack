import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '@/context/toast-context';
import { cn } from '@/lib/cn';

/**
 * Copies `value` with the Clipboard API. The API can be missing (non-secure
 * origins, old browsers) or refused (permissions), so failures show a toast
 * telling the user to copy manually instead of silently doing nothing.
 */
export function CopyButton({
  value,
  label = 'Copy',
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.show({
        tone: 'error',
        title: "Couldn't copy automatically",
        description: `Select and copy ${value} manually.`,
      });
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? `Copied ${value}` : `${label} ${value}`}
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800',
        className,
      )}
    >
      {copied ? (
        <Check className="size-3.5 text-emerald-600" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  );
}
