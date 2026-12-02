import { useCallback, useEffect, useState } from 'react';
import { validateImageFile } from './imageFile';

export interface SelectedImage {
  file: File;
  /** blob: URL pointing at the file in memory, used for the <img> preview. */
  previewUrl: string;
}

/**
 * Holds the chosen photo and its preview URL.
 *
 * URL.createObjectURL(file) gives the browser a temporary blob: URL for a
 * file that only exists in memory, so we can preview it without uploading.
 * Each URL keeps the file alive until it is revoked, so every URL we create
 * must be released:
 *  - replacing the photo creates a new URL; the effect cleanup for the
 *    previous `previewUrl` revokes the old one
 *  - removing the photo sets it to null; the cleanup revokes the old one
 *  - leaving the page unmounts the component; the cleanup revokes the last one
 */
export function useImageSelection() {
  const [image, setImage] = useState<SelectedImage | null>(null);
  const previewUrl = image?.previewUrl;

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  /** Validate, then select. Returns an error message, or null on success. */
  const select = useCallback(async (file: File): Promise<string | null> => {
    const error = await validateImageFile(file);
    if (error) return error;
    setImage({ file, previewUrl: URL.createObjectURL(file) });
    return null;
  }, []);

  const clear = useCallback(() => setImage(null), []);

  return { image, select, clear };
}
