// Menu image: downloaded once from a URL, else a local file, else null (text menu).
import { readFile } from "node:fs/promises";

let cache = null;

export async function loadMenuImage({ url, localPath } = {}) {
  if (cache) return cache;
  if (url) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 0 && buf.length <= 8 * 1024 * 1024) return (cache = buf.toString("base64"));
      }
    } catch { /* fall through */ }
  }
  if (localPath) {
    try {
      return (cache = (await readFile(localPath)).toString("base64"));
    } catch { /* no local file */ }
  }
  return null;
}
