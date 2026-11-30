import { useState, type ImgHTMLAttributes, type ReactNode } from 'react';

/** Content requests authorize on the server; a URL-resolution request adds no access. */
export function StoredPhoto({
  objectPath,
  unavailable,
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { objectPath: string; unavailable: ReactNode }) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  if (failedPath === objectPath) return <>{unavailable}</>;
  const src = `${import.meta.env.BASE_URL}api/storage/objects/content?objectPath=${encodeURIComponent(objectPath)}`;
  return <img {...props} src={src} onError={() => setFailedPath(objectPath)} />;
}
