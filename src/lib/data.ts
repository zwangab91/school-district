// Some servers decompress a .gz asset automatically. Use the gzip header
// instead of the file extension to decide what the browser still has to do.
export async function fetchData<T>(file: string): Promise<T> {
  const result = await fetch(
    (import.meta.env?.BASE_URL ?? "/") + "records/" + file,
  );
  if (!result.ok) throw new Error("Could not load public records");
  return unpackData<T>(await result.arrayBuffer());
}

export async function unpackData<T>(buffer: ArrayBuffer): Promise<T> {
  const head = new Uint8Array(buffer, 0, Math.min(2, buffer.byteLength));
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = new Blob([buffer])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).json();
  }
  return JSON.parse(new TextDecoder().decode(buffer));
}
