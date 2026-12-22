import dgram from 'node:dgram';
import {
  matchDomainOrSni,
  type NetworkFilterPolicy,
  type DomainMatchResult,
} from '@aegisquest/shared-core';
import {
  buildARecordResponse,
  buildNxdomainResponse,
  buildServfailResponse,
  parseDnsQuery,
} from './dns-packet.js';

export type DnsBlockMode = 'nxdomain' | 'sinkhole';

export interface DnsQueryLogEvent {
  domain: string;
  clientIp: string;
  result: DomainMatchResult;
  responseType: 'NXDOMAIN' | 'SINKHOLE' | 'ALLOW' | 'SERVFAIL';
}

export interface DnsFilterServerOptions {
  host: string;
  port: number;
  policyProvider: (clientIp?: string) => NetworkFilterPolicy | Promise<NetworkFilterPolicy>;
  upstreamResolver: (domain: string) => Promise<string | null>;
  blockMode?: DnsBlockMode;
  ttlSeconds?: number;
  onQuery?: (event: DnsQueryLogEvent) => void;
}

export interface DnsFilterServer {
  port: number;
  close(): Promise<void>;
}

export async function createDnsFilterServer(
  options: DnsFilterServerOptions,
): Promise<DnsFilterServer> {
  const {
    host,
    port,
    policyProvider,
    upstreamResolver,
    blockMode = 'nxdomain',
    ttlSeconds = 60,
    onQuery,
  } = options;

  const socket = dgram.createSocket('udp4');

  socket.on('message', (msg, rinfo) => {
    void (async () => {
      const query = parseDnsQuery(msg);
      if (!query) {
        return;
      }

      try {
        const policy = await policyProvider(rinfo.address);
        const match = matchDomainOrSni(query.qname, policy);

        let response: Buffer;
        let responseType: DnsQueryLogEvent['responseType'];

        if (match.blocked) {
          if (blockMode === 'sinkhole') {
            response = buildARecordResponse(query, '0.0.0.0', ttlSeconds);
            responseType = 'SINKHOLE';
          } else {
            response = buildNxdomainResponse(query);
            responseType = 'NXDOMAIN';
          }
        } else {
          const resolvedIp = await upstreamResolver(query.qname);
          if (resolvedIp) {
            response = buildARecordResponse(query, resolvedIp, ttlSeconds);
            responseType = 'ALLOW';
          } else {
            response = buildNxdomainResponse(query);
            responseType = 'NXDOMAIN';
          }
        }

        onQuery?.({
          domain: query.qname,
          clientIp: rinfo.address,
          result: match,
          responseType,
        });

        socket.send(response, rinfo.port, rinfo.address);
      } catch {
        const fail = buildServfailResponse(query);
        onQuery?.({
          domain: query.qname,
          clientIp: rinfo.address,
          result: { blocked: false },
          responseType: 'SERVFAIL',
        });
        socket.send(fail, rinfo.port, rinfo.address);
      }
    })();
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      socket.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      socket.off('error', onError);
      resolve();
    };
    socket.once('error', onError);
    socket.once('listening', onListening);
    socket.bind(port, host);
  });

  const address = socket.address();

  return {
    port: address.port,
    close(): Promise<void> {
      return new Promise((resolve) => {
        socket.close(() => resolve());
      });
    },
  };
}
