// Downloads an image URL and returns base64 (null on any failure).
export async function loadImageBase64(url) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length && buf.length <= 8 * 1024 * 1024 ? buf.toString("base64") : null;
  } catch {
    return null;
  }
}
