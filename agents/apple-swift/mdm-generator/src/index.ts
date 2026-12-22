import crypto from 'node:crypto';

export interface MobileconfigOptions {
  /** Human-readable display name shown in iOS/macOS Settings > Profiles. */
  displayName?: string;
  /** Organization name shown on the configuration profile. */
  organization?: string;
  /** Description explaining the profile's purpose. */
  description?: string;
  /** Optional device or child identifier for scoping PayloadIdentifier. */
  deviceId?: string;
  /** DNS-over-HTTPS server URL for AegisQuest encrypted DNS proxy. */
  dnsOverHttpsServerUrl: string;
  /** Optional server IP addresses backing the encrypted DNS server. */
  dnsServerAddresses?: string[];
  /** Domains that should bypass or be matched by the DNS settings payload. */
  dnsSupplementalMatchDomains?: string[];
  /** Bundle identifier of the AegisQuest host app containing the NetworkExtension. */
  networkExtensionBundleId?: string;
  /** Bundle identifier of the DNS Proxy provider extension. */
  dnsProxyProviderBundleId?: string;
  /** Optional deterministic UUID generator override (useful in unit tests). */
  generateUuid?: () => string;
  /** If true, prevents removal of the profile on supervised devices without MDM/break-glass. */
  payloadRemovalDisallowed?: boolean;
}

export interface GeneratedMobileconfig {
  xml: string;
  topLevelIdentifier: string;
  topLevelUuid: string;
  restrictionsUuid: string;
  dnsSettingsUuid: string;
  dnsProxyUuid: string;
}

/**
 * Escapes XML 1.0 special characters to guarantee well-formed Apple plist XML output.
 */
export function escapeXml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function sanitizeIdentifierSegment(value: string): string {
  const cleaned = value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'default';
}

function defaultUuid(): string {
  return crypto.randomUUID().toUpperCase();
}

function plistStringArray(items: string[], indent: string): string {
  if (items.length === 0) {
    return `${indent}<array/>`;
  }
  const lines = items.map((item) => `${indent}  <string>${escapeXml(item)}</string>`);
  return `${indent}<array>\n${lines.join('\n')}\n${indent}</array>`;
}

/**
 * Generates a Supervised Apple `.mobileconfig` XML/plist profile enforcing:
 * - allowAppRemoval = false
 * - allowAppInstallation = false
 * - allowAccountModification = false
 * - forceAutomaticDateAndTime = true
 * - Encrypted DNS (DoH) payload (`com.apple.dnsSettings.managed`)
 * - NetworkExtension DNS Proxy payload (`com.apple.dnsProxy.managed`)
 */
export function generateSupervisedMobileconfig(options: MobileconfigOptions): GeneratedMobileconfig {
  const uuidFn = options.generateUuid ?? defaultUuid;
  const displayName = options.displayName ?? 'AegisQuest Supervised Protection';
  const organization = options.organization ?? 'AegisQuest';
  const description =
    options.description ??
    'Supervised restrictions and encrypted DNS filtering profile for AegisQuest.';
  const scopeSuffix = options.deviceId ? `.${sanitizeIdentifierSegment(options.deviceId)}` : '';
  const topLevelIdentifier = `app.aegisquest.mdm.profile${scopeSuffix}`;
  const restrictionsIdentifier = `app.aegisquest.mdm.restrictions${scopeSuffix}`;
  const dnsSettingsIdentifier = `app.aegisquest.mdm.dns-settings${scopeSuffix}`;
  const dnsProxyIdentifier = `app.aegisquest.mdm.dns-proxy${scopeSuffix}`;

  const networkExtensionBundleId = options.networkExtensionBundleId ?? 'app.aegisquest.ios';
  const dnsProxyProviderBundleId =
    options.dnsProxyProviderBundleId ?? 'app.aegisquest.ios.NetworkFilter';
  const dnsServerAddresses = options.dnsServerAddresses ?? [];
  const dnsSupplementalMatchDomains = options.dnsSupplementalMatchDomains ?? [''];
  const payloadRemovalDisallowed = options.payloadRemovalDisallowed ?? true;

  const topLevelUuid = uuidFn();
  const restrictionsUuid = uuidFn();
  const dnsSettingsUuid = uuidFn();
  const dnsProxyUuid = uuidFn();

  const serverAddressesBlock =
    dnsServerAddresses.length > 0
      ? `        <key>ServerAddresses</key>\n${plistStringArray(dnsServerAddresses, '        ')}\n`
      : '';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>PayloadContent</key>
  <array>
    <dict>
      <key>PayloadDescription</key>
      <string>${escapeXml('Baseline AegisQuest supervised device restrictions')}</string>
      <key>PayloadDisplayName</key>
      <string>${escapeXml('AegisQuest Restrictions')}</string>
      <key>PayloadIdentifier</key>
      <string>${escapeXml(restrictionsIdentifier)}</string>
      <key>PayloadOrganization</key>
      <string>${escapeXml(organization)}</string>
      <key>PayloadType</key>
      <string>com.apple.applicationaccess</string>
      <key>PayloadUUID</key>
      <string>${escapeXml(restrictionsUuid)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>allowAppRemoval</key>
      <false/>
      <key>allowAppInstallation</key>
      <false/>
      <key>allowAccountModification</key>
      <false/>
      <key>forceAutomaticDateAndTime</key>
      <true/>
    </dict>
    <dict>
      <key>DNSSettings</key>
      <dict>
        <key>DNSProtocol</key>
        <string>HTTPS</string>
        <key>ServerURL</key>
        <string>${escapeXml(options.dnsOverHttpsServerUrl)}</string>
${serverAddressesBlock}        <key>SupplementalMatchDomains</key>
${plistStringArray(dnsSupplementalMatchDomains, '        ')}
      </dict>
      <key>OnDemandRules</key>
      <array>
        <dict>
          <key>Action</key>
          <string>Connect</string>
        </dict>
      </array>
      <key>PayloadDescription</key>
      <string>${escapeXml('Encrypted DNS-over-HTTPS resolver routing through AegisQuest')}</string>
      <key>PayloadDisplayName</key>
      <string>${escapeXml('AegisQuest Encrypted DNS')}</string>
      <key>PayloadIdentifier</key>
      <string>${escapeXml(dnsSettingsIdentifier)}</string>
      <key>PayloadOrganization</key>
      <string>${escapeXml(organization)}</string>
      <key>PayloadType</key>
      <string>com.apple.dnsSettings.managed</string>
      <key>PayloadUUID</key>
      <string>${escapeXml(dnsSettingsUuid)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>ProhibitDisablement</key>
      <true/>
    </dict>
    <dict>
      <key>AppBundleIdentifier</key>
      <string>${escapeXml(networkExtensionBundleId)}</string>
      <key>PayloadDescription</key>
      <string>${escapeXml('Supervised NetworkExtension DNS Proxy pointing to AegisQuest filter')}</string>
      <key>PayloadDisplayName</key>
      <string>${escapeXml('AegisQuest DNS Proxy')}</string>
      <key>PayloadIdentifier</key>
      <string>${escapeXml(dnsProxyIdentifier)}</string>
      <key>PayloadOrganization</key>
      <string>${escapeXml(organization)}</string>
      <key>PayloadType</key>
      <string>com.apple.dnsProxy.managed</string>
      <key>PayloadUUID</key>
      <string>${escapeXml(dnsProxyUuid)}</string>
      <key>PayloadVersion</key>
      <integer>1</integer>
      <key>ProviderBundleIdentifier</key>
      <string>${escapeXml(dnsProxyProviderBundleId)}</string>
    </dict>
  </array>
  <key>PayloadDescription</key>
  <string>${escapeXml(description)}</string>
  <key>PayloadDisplayName</key>
  <string>${escapeXml(displayName)}</string>
  <key>PayloadIdentifier</key>
  <string>${escapeXml(topLevelIdentifier)}</string>
  <key>PayloadOrganization</key>
  <string>${escapeXml(organization)}</string>
  <key>PayloadRemovalDisallowed</key>
  <${payloadRemovalDisallowed ? 'true' : 'false'}/>
  <key>PayloadScope</key>
  <string>System</string>
  <key>PayloadType</key>
  <string>Configuration</string>
  <key>PayloadUUID</key>
  <string>${escapeXml(topLevelUuid)}</string>
  <key>PayloadVersion</key>
  <integer>1</integer>
</dict>
</plist>
`;

  return {
    xml,
    topLevelIdentifier,
    topLevelUuid,
    restrictionsUuid,
    dnsSettingsUuid,
    dnsProxyUuid,
  };
}
