import dgram from 'node:dgram';
import net from 'node:net';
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

async function handleDnsQuery(
  msg: Buffer,
  clientIp: string,
  options: Pick<DnsFilterServerOptions, 'policyProvider' | 'upstreamResolver' | 'blockMode' | 'ttlSeconds' | 'onQuery'>,
): Promise<Buffer | null> {
  const {
    policyProvider,
    upstreamResolver,
    blockMode = 'nxdomain',
    ttlSeconds = 60,
    onQuery,
  } = options;

  const query = parseDnsQuery(msg);
  if (!query) {
    return null;
  }

  try {
    const policy = await policyProvider(clientIp);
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
      clientIp,
      result: match,
      responseType,
    });

    return response;
  } catch {
    const fail = buildServfailResponse(query);
    onQuery?.({
      domain: query.qname,
      clientIp,
      result: { blocked: false },
      responseType: 'SERVFAIL',
    });
    return fail;
  }
}

export async function createDnsFilterServer(
  options: DnsFilterServerOptions,
): Promise<DnsFilterServer> {
  const { host, port } = options;
  const socket = dgram.createSocket('udp4');

  socket.on('message', (msg, rinfo) => {
    void (async () => {
      const response = await handleDnsQuery(msg, rinfo.address, options);
      if (response) {
        socket.send(response, rinfo.port, rinfo.address);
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

/**
 * TCP DNS filter server using RFC 1035 2-byte big-endian length-prefixed framing,
 * sharing the exact same policy matcher and response builder as UDP.
 */
export async function createTcpDnsFilterServer(
  options: DnsFilterServerOptions,
): Promise<DnsFilterServer> {
  const { host, port } = options;
  const server = net.createServer((socket) => {
    let buffer = Buffer.alloc(0);
    const clientIp = socket.remoteAddress ?? '';

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);

      while (buffer.length >= 2) {
        const msgLen = buffer.readUInt16BE(0);
        if (msgLen === 0) {
          buffer = buffer.subarray(2);
          continue;
        }
        if (buffer.length < 2 + msgLen) {
          break;
        }

        const msg = buffer.subarray(2, 2 + msgLen);
        buffer = buffer.subarray(2 + msgLen);

        void (async () => {
          const response = await handleDnsQuery(msg, clientIp, options);
          if (response && !socket.destroyed) {
            const framed = Buffer.alloc(2 + response.length);
            framed.writeUInt16BE(response.length, 0);
            response.copy(framed, 2);
            socket.write(framed);
          }
        })();
      }
    });

    socket.on('error', () => {
      // Ignore transient client disconnects
    });
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => {
      server.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });

  const addr = server.address();
  const boundPort = typeof addr === 'object' && addr ? addr.port : port;

  return {
    port: boundPort,
    close(): Promise<void> {
      return new Promise((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
