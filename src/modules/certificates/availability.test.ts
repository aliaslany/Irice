import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { isCertificateFileAvailable } from "./availability";
import { SITE_URL } from "../../globals/site";

const created: string[] = [];
afterEach(async () => { await Promise.all(created.splice(0).map((file) => rm(file, { force: true }))); });

describe("public certificate links", () => {
  it("suppresses missing legacy seeded PDFs without changing their metadata", async () => {
    expect(await isCertificateFileAvailable("/certificates/THM-1405-03-lab.pdf")).toBe(false);
    expect(await isCertificateFileAvailable("/certificates/THM-1405-03-origin.pdf")).toBe(false);
  });
  it("allows real uploaded files and the same-origin absolute URL", async () => {
    const filename = `${randomUUID()}.pdf`;
    const diskPath = path.join(process.cwd(), "var/certificates", filename);
    await mkdir(path.dirname(diskPath), { recursive: true });
    await writeFile(diskPath, "%PDF-1.4 local test");
    created.push(diskPath);
    const url = `/certificates/file/${filename}`;
    expect(await isCertificateFileAvailable(url)).toBe(true);
    expect(await isCertificateFileAvailable(new URL(url, SITE_URL).href)).toBe(true);
  });
  it("allows existing public files but rejects empty files, invalid URLs and unsafe protocols", async () => {
    const filename = `certificate-test-${randomUUID()}.pdf`;
    const diskPath = path.join(process.cwd(), "public", filename);
    await writeFile(diskPath, "%PDF-1.4 public test");
    created.push(diskPath);
    expect(await isCertificateFileAvailable(`/${filename}`)).toBe(true);
    await writeFile(diskPath, "");
    expect(await isCertificateFileAvailable(`/${filename}`)).toBe(false);
    expect(await isCertificateFileAvailable("javascript:alert(1)")).toBe(false);
    expect(await isCertificateFileAvailable("file:///etc/passwd")).toBe(false);
    expect(await isCertificateFileAvailable("/%zz.pdf")).toBe(false);
    expect(await isCertificateFileAvailable("/../package.json")).toBe(false);
  });
  it("does not fetch remote publishers during a catalog request", async () => {
    expect(await isCertificateFileAvailable("https://example.com/public/report.pdf")).toBe(true);
  });
});
