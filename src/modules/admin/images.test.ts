import { describe, expect, it } from "vitest";
import { imageType, publicAdminImage, readImageUpload } from "./images";

describe('admin image boundary', () => {
  const png = Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  it('recognizes allowed signatures and rejects script, SVG and HTML', () => {
    expect(imageType(png)?.mime).toBe('image/png');
    for (const text of ['<svg onload="alert(1)"></svg>', '<html><script>alert(1)</script></html>', 'not an image']) {
      expect(imageType(new TextEncoder().encode(text))).toBeNull();
    }
  });
  it('rejects MIME spoofing and oversize declared bodies', async () => {
    await expect(readImageUpload(new Request('https://azdast.ir/api/admin/images', {
      method: 'POST', body: '<svg>123456789</svg>', headers: { 'Content-Type': 'image/png' },
    }))).rejects.toThrow();
    await expect(readImageUpload(new Request('https://azdast.ir/api/admin/images', {
      method: 'POST', body: png, headers: { 'Content-Type': 'image/jpeg' },
    }))).rejects.toThrow();
    await expect(readImageUpload(new Request('https://azdast.ir/api/admin/images', {
      method: 'POST', body: png, headers: { 'Content-Type': 'image/png', 'Content-Length': '99999999' },
    }))).rejects.toThrow();
  });
  it('refuses filenames that could expose other server files', async () => {
    for (const name of ['../../etc/irice/irice.env', 'password.txt', 'a.svg', '%2e%2e%2f.env']) {
      await expect(publicAdminImage(name)).resolves.toBeNull();
    }
  });
});
