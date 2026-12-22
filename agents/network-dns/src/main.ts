import { Resolver } from 'node:dns/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { NetworkFilterPolicy } from '@aegisquest/shared-core';
import { createDnsFilterServer, createTcpDnsFilterServer } from './dns-filter-server.js';
import { HttpPolicySyncClient, SsePolicySyncClient } from './policy-sync-client.js';

const DEFAULT_POLICY: NetworkFilterPolicy = {
  browserMode: 'BLOCKLIST_PLUS_SERVICES',
  blockedServices: [],
  blockedDomains: [],
  allowlistDomains: [],
  blockDoh: true,
  blockQuic: true,
};

async function runCli(): Promise<void> {
  const host = process.env['DNS_HOST'] ?? '0.0.0.0';
  const port = Number(process.env['DNS_PORT'] ?? '53');
  const upstream = process.env['DNS_UPSTREAM'] ?? '8.8.8.8';
  const blockMode = process.env['DNS_BLOCK_MODE'] === 'sinkhole' ? 'sinkhole' : 'nxdomain';

  const resolver = new Resolver();
  resolver.setServers([upstream]);

  let currentPolicy: NetworkFilterPolicy = DEFAULT_POLICY;

  const commonOptions = {
    host,
    port,
    blockMode: blockMode as 'nxdomain' | 'sinkhole',
    policyProvider: () => currentPolicy,
    upstreamResolver: async (domain: string): Promise<string | null> => {
      try {
        const ips = await resolver.resolve4(domain);
        return ips[0] ?? null;
      } catch {
        return null;
      }
    },
  };

  const udp = await createDnsFilterServer(commonOptions);
  const tcp = await createTcpDnsFilterServer({ ...commonOptions, port: udp.port });

  let httpSync: HttpPolicySyncClient | null = null;
  if (process.env['POLICY_HTTP_URL']) {
    httpSync = new HttpPolicySyncClient({
      url: process.env['POLICY_HTTP_URL'],
      token: process.env['POLICY_TOKEN'],
      pollIntervalMs: Number(process.env['POLICY_POLL_MS'] ?? '15000'),
      onPolicy: (policy, version) => {
        currentPolicy = policy;
        console.log(`[aegisquest-network-dns] Updated policy via HTTP (v${version})`);
      },
      onError: (err) => {
        console.error('[aegisquest-network-dns] HTTP policy sync error:', err);
      },
    });
    httpSync.start();
  }

  let sseSync: SsePolicySyncClient | null = null;
  if (process.env['POLICY_SSE_URL']) {
    sseSync = new SsePolicySyncClient({
      url: process.env['POLICY_SSE_URL'],
      token: process.env['POLICY_TOKEN'],
      onPolicy: (policy, version) => {
        currentPolicy = policy;
        console.log(`[aegisquest-network-dns] Updated policy via SSE (v${version})`);
      },
      onError: (err) => {
        console.error('[aegisquest-network-dns] SSE policy sync error:', err);
      },
    });
    sseSync.connect();
  }

  console.log(`[aegisquest-network-dns] Listening on ${host}:${udp.port} (UDP+TCP, mode=${blockMode}, upstream=${upstream})`);

  const shutdown = (signal: string) => {
    console.log(`[aegisquest-network-dns] Received ${signal}, shutting down...`);
    httpSync?.close();
    sseSync?.close();
    void Promise.all([udp.close(), tcp.close()]).finally(() => process.exit(0));
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  void runCli();
}
