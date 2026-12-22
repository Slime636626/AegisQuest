import { describe, expect, it } from 'vitest';
import { escapeXml, generateSupervisedMobileconfig } from '../src/index.js';

const UUID_REGEX = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;

describe('@aegisquest/apple-mdm mobileconfig generator', () => {
  it('generates valid Apple plist XML with all required supervised restrictions', () => {
    const result = generateSupervisedMobileconfig({
      deviceId: 'child-ipad-01',
      dnsOverHttpsServerUrl: 'https://dns.aegisquest.local/dns-query?device=child-ipad-01',
      dnsServerAddresses: ['10.0.0.53'],
    });

    const { xml } = result;
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain('<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"');
    expect(xml).toContain('<plist version="1.0">');
    expect(xml).toContain('</plist>');

    // Required supervised restriction keys & values
    expect(xml).toMatch(/<key>allowAppRemoval<\/key>\s*<false\/>/);
    expect(xml).toMatch(/<key>allowAppInstallation<\/key>\s*<false\/>/);
    expect(xml).toMatch(/<key>allowAccountModification<\/key>\s*<false\/>/);
    expect(xml).toMatch(/<key>forceAutomaticDateAndTime<\/key>\s*<true\/>/);
    expect(xml).toMatch(/<key>PayloadRemovalDisallowed<\/key>\s*<true\/>/);

    // Encrypted DNS & NetworkExtension payloads
    expect(xml).toContain('<string>com.apple.dnsSettings.managed</string>');
    expect(xml).toContain('<string>HTTPS</string>');
    expect(xml).toContain(
      '<string>https://dns.aegisquest.local/dns-query?device=child-ipad-01</string>',
    );
    expect(xml).toContain('<string>10.0.0.53</string>');
    expect(xml).toMatch(/<key>ProhibitDisablement<\/key>\s*<true\/>/);

    expect(xml).toContain('<string>com.apple.dnsProxy.managed</string>');
    expect(xml).toContain('<string>app.aegisquest.ios</string>');
    expect(xml).toContain('<string>app.aegisquest.ios.NetworkFilter</string>');

    // PayloadIdentifier namespace & valid distinct UUIDs
    expect(result.topLevelIdentifier).toBe('app.aegisquest.mdm.profile.child-ipad-01');
    expect(xml).toContain('<string>app.aegisquest.mdm.restrictions.child-ipad-01</string>');
    expect(xml).toContain('<string>app.aegisquest.mdm.dns-settings.child-ipad-01</string>');
    expect(xml).toContain('<string>app.aegisquest.mdm.dns-proxy.child-ipad-01</string>');

    const uuids = [
      result.topLevelUuid,
      result.restrictionsUuid,
      result.dnsSettingsUuid,
      result.dnsProxyUuid,
    ];
    for (const uuid of uuids) {
      expect(uuid).toMatch(UUID_REGEX);
    }
    expect(new Set(uuids).size).toBe(4);
  });

  it('properly escapes XML special characters in user-supplied fields', () => {
    expect(escapeXml(`a & b <c> "d" 'e'`)).toBe('a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos;');

    const result = generateSupervisedMobileconfig({
      displayName: 'Tom & Jerry <iPad> "Test"',
      organization: "AegisQuest's Lab & Co.",
      description: 'Rule <strict> & "locked"',
      dnsOverHttpsServerUrl: 'https://dns.example.com/dns-query?a=1&b=2',
      networkExtensionBundleId: 'app.aegisquest.ios',
      dnsProxyProviderBundleId: 'app.aegisquest.ios.NetworkFilter',
    });

    expect(result.xml).toContain('Tom &amp; Jerry &lt;iPad&gt; &quot;Test&quot;');
    expect(result.xml).toContain('AegisQuest&apos;s Lab &amp; Co.');
    expect(result.xml).toContain('Rule &lt;strict&gt; &amp; &quot;locked&quot;');
    expect(result.xml).toContain('https://dns.example.com/dns-query?a=1&amp;b=2');
  });

  it('supports custom deterministic UUIDs and respects payloadRemovalDisallowed = false', () => {
    let counter = 0;
    const result = generateSupervisedMobileconfig({
      dnsOverHttpsServerUrl: 'https://dns.aegisquest.local/query',
      payloadRemovalDisallowed: false,
      generateUuid: () => `00000000-0000-4000-8000-00000000000${++counter}`,
    });

    expect(result.topLevelUuid).toBe('00000000-0000-4000-8000-000000000001');
    expect(result.restrictionsUuid).toBe('00000000-0000-4000-8000-000000000002');
    expect(result.dnsSettingsUuid).toBe('00000000-0000-4000-8000-000000000003');
    expect(result.dnsProxyUuid).toBe('00000000-0000-4000-8000-000000000004');
    expect(result.xml).toMatch(/<key>PayloadRemovalDisallowed<\/key>\s*<false\/>/);
  });

  it('maintains balanced plist dict/array/key/string tags', () => {
    const { xml } = generateSupervisedMobileconfig({
      deviceId: 'Mac Mini (Shared)',
      dnsOverHttpsServerUrl: 'https://dns.aegisquest.local/dns-query',
      dnsServerAddresses: ['192.168.1.53', 'fd00::53'],
      dnsSupplementalMatchDomains: [''],
    });

    const openDict = (xml.match(/<dict>/g) ?? []).length;
    const closeDict = (xml.match(/<\/dict>/g) ?? []).length;
    expect(openDict).toBe(closeDict);

    const openKey = (xml.match(/<key>/g) ?? []).length;
    const closeKey = (xml.match(/<\/key>/g) ?? []).length;
    expect(openKey).toBe(closeKey);

    const openStr = (xml.match(/<string>/g) ?? []).length;
    const closeStr = (xml.match(/<\/string>/g) ?? []).length;
    expect(openStr).toBe(closeStr);

    const openArray = (xml.match(/<array>/g) ?? []).length;
    const closeArray = (xml.match(/<\/array>/g) ?? []).length;
    expect(openArray).toBe(closeArray);
  });
});
