import { describe, expect, it } from "vitest";
import { buildAppleMobileConfig } from "./mobileconfig";

describe("Apple .mobileconfig profile builder", () => {
  it("builds valid XML IMAP + SMTP profile with XML escaping", () => {
    const xml = buildAppleMobileConfig({
      address: "ali@azdast.ir",
      displayName: "Ali & Partners <Azdast>",
      imapHost: "mail.azdast.ir",
      imapPort: 993,
      imapSecure: true,
      smtpHost: "mail.azdast.ir",
      smtpPort: 465,
      smtpSecure: true,
      domain: "azdast.ir",
    });

    expect(xml).toContain("<string>EmailTypeIMAP</string>");
    expect(xml).toContain("<string>ali@azdast.ir</string>");
    expect(xml).toContain("<string>Ali &amp; Partners &lt;Azdast&gt;</string>");
    expect(xml).toContain("<string>mail.azdast.ir</string>");
    expect(xml).toContain("<integer>993</integer>");
    expect(xml).toContain("<integer>465</integer>");
  });
});
