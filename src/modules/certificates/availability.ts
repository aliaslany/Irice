import { lstat } from "node:fs/promises";
import path from "node:path";
import { SITE_URL } from "../../globals/site";

/** Check local files without fetching arbitrary URLs or deleting metadata. */
export async function isCertificateFileAvailable(fileUrl: string): Promise<boolean> {
  let url: URL;
  try { url = new URL(fileUrl, SITE_URL); } catch { return false; }
  if (!["http:", "https:"].includes(url.protocol)) return false;
  // Remote document availability is managed by its publisher. Never issue
  // server-side requests to administrator-provided URLs during page rendering.
  if (url.origin !== new URL(SITE_URL).origin) return true;
  let pathname: string;
  try { pathname = decodeURIComponent(url.pathname); } catch { return false; }
  const uploaded = /^\/certificates\/file\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:pdf|jpe?g|png))$/i.exec(pathname);
  const root = path.resolve(process.cwd(), uploaded ? "var/certificates" : "public");
  const filename = uploaded ? path.resolve(root, uploaded[1]!) : path.resolve(root, `.${pathname}`);
  if (filename === root || !filename.startsWith(`${root}${path.sep}`)) return false;
  try {
    const file = await lstat(filename);
    return file.isFile() && !file.isSymbolicLink() && file.size > 0;
  } catch { return false; }
}
