import { AlertCircle, ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/cn';
import { formatBytes } from '@/lib/format';
import { ACCEPT_ATTRIBUTE } from '../imageFile';
import type { SelectedImage } from '../useImageSelection';

interface ImagePickerProps {
  image: SelectedImage | null;
  onSelect: (file: File) => void;
  onRemove: () => void;
  error?: string;
  disabled?: boolean;
  /** 0..1 while uploading; undefined otherwise. */
  uploadProgress?: number;
}

/**
 * Optional photo field. A real (visually hidden) <input type="file"> does
 * the work, so it's keyboard- and screen-reader-accessible; the drop zone
 * is its <label>. Dragging a file onto the zone also works.
 */
export function ImagePicker({
  image,
  onSelect,
  onRemove,
  error,
  disabled,
  uploadProgress,
}: ImagePickerProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onSelect(file);
    // Reset so choosing the same file again still fires "change".
    if (inputRef.current) inputRef.current.value = '';
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) pick(event.dataTransfer.files);
  };

  const input = (
    <input
      ref={inputRef}
      id={inputId}
      name="image"
      type="file"
      accept={ACCEPT_ATTRIBUTE}
      className="sr-only"
      disabled={disabled}
      aria-describedby={[hintId, error ? errorId : null].filter(Boolean).join(' ')}
      aria-invalid={error ? true : undefined}
      onChange={(e) => pick(e.target.files)}
    />
  );

  return (
    <div>
      {image ? (
        <div className="bg-surface overflow-hidden rounded-xl ring-1 ring-slate-200 ring-inset">
          <div className="flex flex-col gap-4 p-3 sm:flex-row sm:items-center">
            <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:w-44">
              <img
                src={image.previewUrl}
                alt="Preview of the selected photo"
                className="size-full object-cover"
              />
              {uploadProgress !== undefined ? (
                <div className="absolute inset-0 grid place-items-center bg-slate-950/45 text-xs font-medium text-white backdrop-blur-[1px]">
                  {Math.round(uploadProgress * 100)}%
                </div>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-medium text-slate-900">{image.file.name}</p>
              <p id={hintId} className="mt-0.5 text-[12.5px] text-slate-500">
                {formatBytes(image.file.size)} ·{' '}
                {image.file.type.replace('image/', '').toUpperCase()}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {/* "Replace" is the label of the same file input. */}
                <label
                  htmlFor={inputId}
                  className={cn(
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium text-slate-700 ring-1 ring-slate-300 transition-colors ring-inset hover:bg-slate-50 has-[+input:focus-visible]:outline-2 has-[+input:focus-visible]:outline-indigo-500',
                    disabled && 'pointer-events-none opacity-50',
                  )}
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  Replace photo
                </label>
                {input}
                <button
                  type="button"
                  onClick={onRemove}
                  disabled={disabled}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12.5px] font-medium text-rose-700 ring-1 ring-rose-200 transition-colors ring-inset hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  Remove
                </button>
              </div>
            </div>
          </div>
          {uploadProgress !== undefined ? (
            <div
              role="progressbar"
              aria-label="Photo upload"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(uploadProgress * 100)}
              className="h-1 bg-slate-100"
            >
              <div
                className="h-full bg-linear-to-r from-teal-500 to-indigo-500 transition-[width] duration-200"
                style={{ width: `${uploadProgress * 100}%` }}
              />
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <label
            htmlFor={inputId}
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              'group flex cursor-pointer flex-col items-center rounded-xl border border-dashed px-6 py-8 text-center transition-[border-color,background-color] duration-200',
              'has-[+input:focus-visible]:outline-2 has-[+input:focus-visible]:outline-offset-2 has-[+input:focus-visible]:outline-indigo-500',
              dragging
                ? 'border-indigo-400 bg-indigo-50/60'
                : error
                  ? 'border-rose-300 bg-rose-50/40'
                  : 'border-slate-300 bg-slate-50/50 hover:border-indigo-300 hover:bg-indigo-50/30',
              disabled && 'pointer-events-none opacity-60',
            )}
          >
            <span className="bg-surface grid size-11 place-items-center rounded-full shadow-xs ring-1 ring-slate-200 transition-transform duration-300 group-hover:-translate-y-0.5">
              {dragging ? (
                <UploadCloud className="size-5 text-indigo-600" aria-hidden />
              ) : (
                <ImagePlus
                  className="size-5 text-slate-500 group-hover:text-indigo-600"
                  aria-hidden
                />
              )}
            </span>
            <span className="mt-3 text-[13.5px] font-medium text-slate-800">
              <span className="text-indigo-700">Choose a photo</span> or drag it here
            </span>
            <span id={hintId} className="mt-1 text-[12.5px] text-slate-500">
              JPEG, PNG or WebP, up to 5 MB. One photo.
            </span>
          </label>
          {input}
        </>
      )}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="mt-2 flex items-start gap-1.5 text-xs text-rose-600"
        >
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden />
          {error}
        </p>
      ) : null}
    </div>
  );
}
