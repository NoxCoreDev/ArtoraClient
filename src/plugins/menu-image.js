// Image du menu : URL distante (téléchargée une fois), sinon fichier local, sinon null.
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
    } catch { /* repli ci-dessous */ }
  }
  if (localPath) {
    try {
      return (cache = (await readFile(localPath)).toString("base64"));
    } catch { /* pas de fichier local */ }
  }
  return null;
}
