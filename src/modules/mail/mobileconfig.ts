import { randomUUID } from "node:crypto";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface MobileConfigInput {
  address: string;
  displayName: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  domain: string;
}

/**
 * Generates a standard Apple `.mobileconfig` XML profile for iOS, iPadOS, and macOS
 * Apple Mail so administrators can configure IMAP + SMTP in two taps.
 */
export function buildAppleMobileConfig(input: MobileConfigInput): string {
  const payloadUuid = randomUUID().toUpperCase();
  const rootUuid = randomUUID().toUpperCase();
  const safeAddr = escapeXml(input.address);
  const safeName = escapeXml(input.displayName || input.address);
  const safeDomain = escapeXml(input.domain);
  const safeImapHost = escapeXml(input.imapHost);
  const safeSmtpHost = escapeXml(input.smtpHost);

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>EmailAccountDescription</key>
      <string>${safeAddr} (${safeDomain})</string>
      <key>EmailAccountName</key>
      <string>${safeName}</string>
      <key>EmailAccountType</key>
      <string>EmailTypeIMAP</string>
      <key>EmailAddress</key>
      <string>${safeAddr}</string>
      <key>IncomingMailServerAuthentication</key>
      <string>EmailAuthPassword</string>
      <key>IncomingMailServerHostName</key>
      <string>${safeImapHost}</string>
      <key>IncomingMailServerPortNumber</key>
      <integer>${input.imapPort}</integer>
      <key>IncomingMailServerUseSSL</key>
      <${input.imapSecure ? "true" : "false"}/>
      <key>IncomingMailServerUsername</key>
      <string>${safeAddr}</string>
      <key>OutgoingMailServerAuthentication</key>
      <string>EmailAuthPassword</string>
      <key>OutgoingMailServerHostName</key>
      <string>${safeSmtpHost}</string>
      <key>OutgoingMailServerPortNumber</key>
      <integer>${input.smtpPort}</integer>
      <key>OutgoingMailServerUseSSL</key>
      <${input.smtpSecure ? "true" : "false"}/>
      <key>OutgoingMailServerUsername</key>
      <string>${safeAddr}</string>
      <key>OutgoingPasswordSameAsIncomingPassword</key>
      <true/>
      <key>PayloadDescription</key>
      <string>تنظیمات ایمیل سازمانی از دست (${safeAddr})</string>
      <key>PayloadDisplayName</key>
      <string>${safeAddr}</string>
      <key>PayloadIdentifier</key>
      <string>ir.${safeDomain}.mail.${payloadUuid}</string>
      <key>PayloadType</key>
      <string>com.apple.mail.managed</string>
      <key>PayloadUUID</key>
      <string>${payloadUuid}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>PreventMove</key>
      <false/>
      <key>PreventAppSheet</key>
      <false/>
      <key>SMIMEEnabled</key>
      <false/>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>پروفایل اتصال ایمیل سازمانی ${safeAddr}</string>
  <key>PayloadDisplayName</key>
  <string>Azdast Mail - ${safeAddr}</string>
  <key>PayloadIdentifier</key>
  <string>ir.${safeDomain}.mailprofile.${rootUuid}</string>
  <key>PayloadOrganization</key>
  <string>Azdast (${safeDomain})</string>
  <key>PayloadRemovalDisallowed</key>
  <false/>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${rootUuid}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;
}
