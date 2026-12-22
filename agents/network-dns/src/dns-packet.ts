export interface ParsedDnsQuery {
  id: number;
  flags: number;
  qname: string;
  qtype: number;
  qclass: number;
  questionEndOffset: number;
  questionBytes: Buffer;
}

const DNS_HEADER_SIZE = 12;
const MAX_POINTER_JUMPS = 16;

function decodeQname(packet: Buffer, startOffset: number): { name: string; endOffset: number } | null {
  const labels: string[] = [];
  let offset = startOffset;
  let endOffset = -1;
  let jumps = 0;

  while (offset < packet.length) {
    const len = packet[offset];
    if (len === undefined) return null;

    // Compression pointer (top 2 bits = 11)
    if ((len & 0xc0) === 0xc0) {
      if (offset + 1 >= packet.length) return null;
      const pointer = ((len & 0x3f) << 8) | packet[offset + 1]!;
      if (endOffset === -1) {
        endOffset = offset + 2;
      }
      if (pointer >= packet.length || ++jumps > MAX_POINTER_JUMPS) {
        return null;
      }
      offset = pointer;
      continue;
    }

    if (len === 0) {
      if (endOffset === -1) {
        endOffset = offset + 1;
      }
      return { name: labels.join('.').toLowerCase(), endOffset };
    }

    if ((len & 0xc0) !== 0 || offset + 1 + len > packet.length) {
      return null;
    }

    labels.push(packet.subarray(offset + 1, offset + 1 + len).toString('ascii'));
    offset += 1 + len;
  }

  return null;
}

export function parseDnsQuery(packet: Buffer): ParsedDnsQuery | null {
  if (packet.length < DNS_HEADER_SIZE + 5) {
    return null;
  }

  const id = packet.readUInt16BE(0);
  const flags = packet.readUInt16BE(2);
  const qdcount = packet.readUInt16BE(4);
  if (qdcount < 1) {
    return null;
  }

  const decoded = decodeQname(packet, DNS_HEADER_SIZE);
  if (!decoded) {
    return null;
  }

  const questionEndOffset = decoded.endOffset + 4;
  if (questionEndOffset > packet.length) {
    return null;
  }

  const qtype = packet.readUInt16BE(decoded.endOffset);
  const qclass = packet.readUInt16BE(decoded.endOffset + 2);
  const questionBytes = packet.subarray(DNS_HEADER_SIZE, questionEndOffset);

  return {
    id,
    flags,
    qname: decoded.name,
    qtype,
    qclass,
    questionEndOffset,
    questionBytes,
  };
}

function buildResponseFlags(queryFlags: number, rcode: number): number {
  const rd = queryFlags & 0x0100;
  // QR=1 (0x8000), RD copied, RA=1 (0x0080), RCODE in low 4 bits
  return 0x8000 | rd | 0x0080 | (rcode & 0x000f);
}

export function buildNxdomainResponse(query: ParsedDnsQuery): Buffer {
  const header = Buffer.alloc(DNS_HEADER_SIZE);
  header.writeUInt16BE(query.id, 0);
  header.writeUInt16BE(buildResponseFlags(query.flags, 3), 2); // RCODE=3 (NXDOMAIN)
  header.writeUInt16BE(1, 4); // QDCOUNT=1
  header.writeUInt16BE(0, 6); // ANCOUNT=0
  return Buffer.concat([header, query.questionBytes]);
}

export function buildServfailResponse(query: ParsedDnsQuery): Buffer {
  const header = Buffer.alloc(DNS_HEADER_SIZE);
  header.writeUInt16BE(query.id, 0);
  header.writeUInt16BE(buildResponseFlags(query.flags, 2), 2); // RCODE=2 (SERVFAIL)
  header.writeUInt16BE(1, 4); // QDCOUNT=1
  header.writeUInt16BE(0, 6); // ANCOUNT=0
  return Buffer.concat([header, query.questionBytes]);
}

export function ipv4ToBytes(ip: string): Buffer | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  const bytes = Buffer.alloc(4);
  for (let i = 0; i < 4; i++) {
    const num = Number(parts[i]);
    if (!Number.isInteger(num) || num < 0 || num > 255) return null;
    bytes[i] = num;
  }
  return bytes;
}

export function buildARecordResponse(query: ParsedDnsQuery, ipv4: string, ttlSeconds = 60): Buffer {
  const ipBytes = ipv4ToBytes(ipv4);
  if (!ipBytes) {
    return buildServfailResponse(query);
  }

  const header = Buffer.alloc(DNS_HEADER_SIZE);
  header.writeUInt16BE(query.id, 0);
  header.writeUInt16BE(buildResponseFlags(query.flags, 0), 2); // RCODE=0 (NOERROR)
  header.writeUInt16BE(1, 4); // QDCOUNT=1
  header.writeUInt16BE(1, 6); // ANCOUNT=1

  const answer = Buffer.alloc(16);
  answer.writeUInt16BE(0xc00c, 0); // Name pointer to offset 12 (QNAME)
  answer.writeUInt16BE(1, 2); // TYPE=A
  answer.writeUInt16BE(1, 4); // CLASS=IN
  answer.writeUInt32BE(Math.max(0, Math.floor(ttlSeconds)), 6); // TTL
  answer.writeUInt16BE(4, 10); // RDLENGTH=4
  ipBytes.copy(answer, 12);

  return Buffer.concat([header, query.questionBytes, answer]);
}
