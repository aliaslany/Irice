import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const submitMock = vi.hoisted(() => vi.fn());
vi.mock("../../../modules/wholesale/service", () => ({
  submitWholesaleInquiry: submitMock,
}));

import { POST } from "./route";

describe("POST /api/wholesale-inquiries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    submitMock.mockResolvedValue({
      inquiry: { id: "11111111-1111-4111-8111-111111111111" },
      telegram: { appUrl: "tg://resolve?domain=aliaslanik", webUrl: "https://t.me/aliaslanik" },
    });
  });

  it("rejects oversized streaming payloads before buffering or invoking service", async () => {
    const encoder = new TextEncoder();
    const oversizedStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"notes":"'));
        controller.enqueue(encoder.encode("a".repeat(20 * 1024)));
        controller.enqueue(encoder.encode('"}'));
        controller.close();
      },
    });

    const req = new NextRequest("https://azdast.ir/api/wholesale-inquiries", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.10" },
      body: oversizedStream,
      duplex: "half",
    } as unknown as ConstructorParameters<typeof NextRequest>[1]);

    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("rejects declared Content-Length above byte limit", async () => {
    const req = new NextRequest("https://azdast.ir/api/wholesale-inquiries", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(64 * 1024),
        "x-forwarded-for": "198.51.100.11",
      },
      body: JSON.stringify({ ok: true }),
    });

    const res = await POST(req);
    expect(res.status).toBe(413);
    expect(submitMock).not.toHaveBeenCalled();
  });
});
