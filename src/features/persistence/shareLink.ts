import { toast } from '../../ui/toast';
import { currentDocument } from './document';
import { validateDesign } from './designs';
import { loadDocument } from './fileActions';

const HASH_KEY = 'design';
/** Links longer than this (typically ones carrying embedded images) may be truncated by chat apps and mail clients. */
const LONG_LINK = 32_000;

const toBase64Url = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(bytes as BufferSource);
  void writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

/** Design → compressed, URL-safe text. The design lives entirely in the link's fragment; nothing is uploaded. */
export const encodeDesign = async (json: string) => toBase64Url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
export const decodeDesign = async (text: string) => new TextDecoder().decode(await pipe(fromBase64Url(text), new DecompressionStream('deflate-raw')));

export async function shareLink(): Promise<string> {
  const url = new URL(window.location.href);
  url.hash = `${HASH_KEY}=${await encodeDesign(JSON.stringify(currentDocument()))}`;
  return url.toString();
}

export async function copyShareLink() {
  try {
    const link = await shareLink();
    await navigator.clipboard.writeText(link);
    toast(link.length > LONG_LINK ? 'Link copied. It embeds images, so it is very long.' : 'Share link copied');
  } catch { toast('Could not create a share link.'); }
}

/** Opens the design carried by the page's #design=… fragment, if any. Returns whether one was loaded. */
export async function openSharedDesign(): Promise<boolean> {
  const match = new RegExp(`^#${HASH_KEY}=(.+)$`).exec(window.location.hash);
  if (!match) return false;
  try {
    const result = validateDesign(JSON.parse(await decodeDesign(match[1])));
    if (!result.ok) { toast(result.errors[0] ?? 'This shared design is invalid.'); return false; }
    loadDocument(result.document);
    toast('Shared design opened');
    return true;
  } catch { toast('This share link is damaged.'); return false; }
  finally { history.replaceState(null, '', window.location.pathname + window.location.search); }
}
