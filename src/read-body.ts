export async function readBody(
  req: Pick<Request, 'headers' | 'body'>,
  limit: number,
): Promise<Blob | 413 | 400> {
  const length = Number(req.headers.get('Content-Length'));
  if (length > limit) return 413;
  const stream = req.body?.getReader();
  if (!stream) return 400;
  const pieces: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        void stream.cancel().catch(() => {});
        return 413;
      }
      pieces.push(Uint8Array.from(value));
    }
    return new Blob(pieces);
  } catch {
    return 400;
  } finally {
    stream.releaseLock();
  }
}
