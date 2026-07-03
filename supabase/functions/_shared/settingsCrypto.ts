export async function decryptSetting(payload: string, secret: string): Promise<string> {
  const [ivB64, tagB64, dataB64] = payload.split(':');
  const key = await crypto.subtle.importKey(
    'raw',
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret.trim())),
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const tag = Uint8Array.from(atob(tagB64), (c) => c.charCodeAt(0));
  const data = Uint8Array.from(atob(dataB64), (c) => c.charCodeAt(0));
  const cipher = new Uint8Array(data.length + tag.length);
  cipher.set(data);
  cipher.set(tag, data.length);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  return new TextDecoder().decode(decrypted);
}
