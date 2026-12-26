package app.aegisquest.dpc.vpn

enum class BrowserFilterMode {
    ALLOW_ALL,
    BLOCKLIST_PLUS_SERVICES,
    ALLOWLIST_ONLY,
}

data class DomainFilterPolicy(
    val browserMode: BrowserFilterMode = BrowserFilterMode.BLOCKLIST_PLUS_SERVICES,
    val blockedServices: Set<String> = emptySet(),
    val blockedDomains: Set<String> = emptySet(),
    val allowlistDomains: Set<String> = emptySet(),
    val blockDoh: Boolean = true,
    val blockQuic: Boolean = true,
)

data class DomainInspectionResult(
    val blocked: Boolean,
    val matchedService: String? = null,
    val reason: String? = null,
)

/**
 * Pure Kotlin packet and domain inspector supporting:
 * - UDP DNS query domain parsing
 * - TLS ClientHello plaintext SNI extraction
 * - QUIC (UDP/443) blocking
 * - DoH/DoT blocking (port 853 + known DoH resolver domains)
 * - Service Signatures domain matching (e.g. youtube -> youtube.com, googlevideo.com, youtu.be)
 * - Allowlist-only browser mode
 */
object DnsSniPacketInspector {

    const val PROTOCOL_TCP = 6
    const val PROTOCOL_UDP = 17
    const val PORT_DNS = 53
    const val PORT_HTTPS_QUIC = 443
    const val PORT_DOT = 853

    val KNOWN_DOH_DOMAINS: Set<String> = setOf(
        "dns.google",
        "dns.google.com",
        "cloudflare-dns.com",
        "one.one.one.one",
        "dns.quad9.net",
        "dns.adguard.com",
        "doh.opendns.com",
        "mozilla.cloudflare-dns.com",
        "dns.nextdns.io",
    )

    val SERVICE_SIGNATURES: Map<String, Set<String>> = mapOf(
        "youtube" to setOf("youtube.com", "googlevideo.com", "ytimg.com", "youtu.be", "youtube-nocookie.com"),
        "tiktok" to setOf("tiktok.com", "tiktokcdn.com", "musical.ly", "byteoversea.com"),
        "instagram" to setOf("instagram.com", "cdninstagram.com"),
        "snapchat" to setOf("snapchat.com", "sc-cdn.net"),
        "discord" to setOf("discord.com", "discordapp.com", "discord.gg", "discordapp.net"),
        "twitch" to setOf("twitch.tv", "jtvnw.net", "ttvnw.net"),
        "roblox" to setOf("roblox.com", "rbxcdn.com"),
        "reddit" to setOf("reddit.com", "redd.it", "redditmedia.com"),
        "gaming_web" to setOf(
            "poki.com", "crazygames.com", "friv.com", "y8.com",
            "coolmathgames.com", "miniclip.com", "agar.io", "slither.io", "krunker.io",
        ),
        "adult_18" to setOf(
            "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com",
            "redtube.com", "onlyfans.com", "chaturbate.com", "youporn.com",
        ),
    )

    fun normalizeDomain(raw: String): String =
        raw.trim().trimEnd('.').lowercase()

    private fun domainMatches(host: String, pattern: String): Boolean {
        val h = normalizeDomain(host)
        val p = normalizeDomain(pattern)
        return h == p || h.endsWith(".$p")
    }

    /**
     * Evaluates a domain against the active DomainFilterPolicy.
     */
    fun evaluateDomain(rawDomain: String, policy: DomainFilterPolicy): DomainInspectionResult {
        val domain = normalizeDomain(rawDomain)
        if (domain.isEmpty()) return DomainInspectionResult(blocked = false)

        if (policy.blockDoh && KNOWN_DOH_DOMAINS.any { domainMatches(domain, it) }) {
            return DomainInspectionResult(
                blocked = true,
                matchedService = "doh",
                reason = "DOH_BLOCKED",
            )
        }

        if (policy.browserMode == BrowserFilterMode.ALLOWLIST_ONLY) {
            val allowed = policy.allowlistDomains.any { domainMatches(domain, it) }
            return if (allowed) {
                DomainInspectionResult(blocked = false)
            } else {
                DomainInspectionResult(blocked = true, reason = "NOT_IN_ALLOWLIST")
            }
        }

        // Check service signatures
        for (serviceId in policy.blockedServices) {
            val normalizedService = serviceId.lowercase()
            val signatures = SERVICE_SIGNATURES[normalizedService].orEmpty()
            if (signatures.any { domainMatches(domain, it) }) {
                return DomainInspectionResult(
                    blocked = true,
                    matchedService = normalizedService,
                    reason = "SERVICE_BLOCKED",
                )
            }
        }

        // Check explicit blocked domains
        if (policy.blockedDomains.any { domainMatches(domain, it) }) {
            return DomainInspectionResult(
                blocked = true,
                reason = "DOMAIN_BLOCKED",
            )
        }

        return DomainInspectionResult(blocked = false)
    }

    /**
     * Evaluates transport-level evasion attempts (QUIC UDP/443 and DoT TCP/UDP 853).
     */
    fun evaluateTransport(
        protocol: Int,
        dstPort: Int,
        policy: DomainFilterPolicy,
    ): DomainInspectionResult {
        if (policy.blockQuic && protocol == PROTOCOL_UDP && dstPort == PORT_HTTPS_QUIC) {
            return DomainInspectionResult(
                blocked = true,
                matchedService = "quic",
                reason = "QUIC_UDP_443_BLOCKED",
            )
        }
        if (policy.blockDoh && dstPort == PORT_DOT) {
            return DomainInspectionResult(
                blocked = true,
                matchedService = "dot",
                reason = "DOT_853_BLOCKED",
            )
        }
        return DomainInspectionResult(blocked = false)
    }

    /**
     * Parses the queried domain name from a raw DNS UDP payload (starting at the 12-byte DNS header).
     */
    fun parseDnsQueryDomain(dnsPayload: ByteArray, offset: Int = 0, length: Int = dnsPayload.size - offset): String? {
        if (length < 12) return null
        val qdCount = ((dnsPayload[offset + 4].toInt() and 0xFF) shl 8) or
            (dnsPayload[offset + 5].toInt() and 0xFF)
        if (qdCount < 1) return null

        val end = offset + length
        var pos = offset + 12
        val labels = mutableListOf<String>()

        while (pos < end) {
            val labelLen = dnsPayload[pos].toInt() and 0xFF
            if (labelLen == 0) break
            // Reject compression pointers in question section
            if ((labelLen and 0xC0) != 0) return null
            pos++
            if (pos + labelLen > end) return null
            labels.add(String(dnsPayload, pos, labelLen, Charsets.US_ASCII))
            pos += labelLen
        }

        return if (labels.isEmpty()) null else normalizeDomain(labels.joinToString("."))
    }

    /**
     * Extracts the plaintext Server Name Indication (SNI) hostname from a TLS ClientHello record.
     */
    fun extractTlsClientHelloSni(
        tlsPayload: ByteArray,
        offset: Int = 0,
        length: Int = tlsPayload.size - offset,
    ): String? {
        val end = offset + length
        // Minimum TLS record header (5) + handshake header (4) + version (2) + random (32) + sessionIdLen (1) = 44
        if (length < 44) return null

        val contentType = tlsPayload[offset].toInt() and 0xFF
        if (contentType != 0x16) return null // Handshake record

        val recordLength = readUint16(tlsPayload, offset + 3)
        val recordEnd = minOf(end, offset + 5 + recordLength)

        var pos = offset + 5
        if (pos + 4 > recordEnd) return null
        val handshakeType = tlsPayload[pos].toInt() and 0xFF
        if (handshakeType != 0x01) return null // ClientHello

        pos += 4 // handshake type (1) + length (3)
        pos += 2 // client_version
        pos += 32 // random
        if (pos + 1 > recordEnd) return null

        // Session ID
        val sessionIdLen = tlsPayload[pos].toInt() and 0xFF
        pos += 1 + sessionIdLen
        if (pos + 2 > recordEnd) return null

        // Cipher suites
        val cipherSuitesLen = readUint16(tlsPayload, pos)
        pos += 2 + cipherSuitesLen
        if (pos + 1 > recordEnd) return null

        // Compression methods
        val compressionLen = tlsPayload[pos].toInt() and 0xFF
        pos += 1 + compressionLen
        if (pos + 2 > recordEnd) return null

        // Extensions
        val extensionsLen = readUint16(tlsPayload, pos)
        pos += 2
        val extensionsEnd = minOf(recordEnd, pos + extensionsLen)

        while (pos + 4 <= extensionsEnd) {
            val extType = readUint16(tlsPayload, pos)
            val extLen = readUint16(tlsPayload, pos + 2)
            pos += 4
            if (pos + extLen > extensionsEnd) return null

            if (extType == 0x0000) { // server_name extension
                if (extLen < 5) return null
                val listLen = readUint16(tlsPayload, pos)
                var namePos = pos + 2
                val listEnd = minOf(pos + extLen, namePos + listLen)
                while (namePos + 3 <= listEnd) {
                    val nameType = tlsPayload[namePos].toInt() and 0xFF
                    val nameLen = readUint16(tlsPayload, namePos + 1)
                    namePos += 3
                    if (namePos + nameLen > listEnd) return null
                    if (nameType == 0x00) { // host_name
                        return normalizeDomain(String(tlsPayload, namePos, nameLen, Charsets.US_ASCII))
                    }
                    namePos += nameLen
                }
            }
            pos += extLen
        }
        return null
    }

    /**
     * Inspects a raw IPv4 packet (UDP DNS, QUIC UDP/443, DoT 853, TCP TLS ClientHello).
     */
    fun inspectIpv4Packet(packet: ByteArray, length: Int, policy: DomainFilterPolicy): DomainInspectionResult {
        if (length < 20) return DomainInspectionResult(blocked = false)
        val version = (packet[0].toInt() shr 4) and 0x0F
        if (version != 4) return DomainInspectionResult(blocked = false)
        val ihl = (packet[0].toInt() and 0x0F) * 4
        if (length < ihl + 8) return DomainInspectionResult(blocked = false)

        val protocol = packet[9].toInt() and 0xFF
        val dstPort = readUint16(packet, ihl + 2)

        val transportResult = evaluateTransport(protocol, dstPort, policy)
        if (transportResult.blocked) return transportResult

        return when (protocol) {
            PROTOCOL_UDP -> {
                val payloadOffset = ihl + 8
                val payloadLen = length - payloadOffset
                if (dstPort == PORT_DNS && payloadLen >= 12) {
                    val domain = parseDnsQueryDomain(packet, payloadOffset, payloadLen) ?: return DomainInspectionResult(blocked = false)
                    evaluateDomain(domain, policy)
                } else {
                    DomainInspectionResult(blocked = false)
                }
            }
            PROTOCOL_TCP -> {
                if (length < ihl + 20) return DomainInspectionResult(blocked = false)
                val dataOffset = ((packet[ihl + 12].toInt() shr 4) and 0x0F) * 4
                val payloadOffset = ihl + dataOffset
                val payloadLen = length - payloadOffset
                if (dstPort == PORT_HTTPS_QUIC && payloadLen > 44) {
                    val sni = extractTlsClientHelloSni(packet, payloadOffset, payloadLen) ?: return DomainInspectionResult(blocked = false)
                    evaluateDomain(sni, policy)
                } else {
                    DomainInspectionResult(blocked = false)
                }
            }
            else -> DomainInspectionResult(blocked = false)
        }
    }

    /**
     * Builds a valid IPv4 + UDP DNS NXDOMAIN (RCODE=3) response packet by swapping
     * source/destination IPs and ports from the original query packet.
     */
    fun buildDnsNxdomainResponse(queryPacket: ByteArray, length: Int): ByteArray? {
        if (length < 20) return null
        val version = (queryPacket[0].toInt() shr 4) and 0x0F
        if (version != 4) return null
        val ihl = (queryPacket[0].toInt() and 0x0F) * 4
        if (length < ihl + 8 + 12) return null

        val dnsOffset = ihl + 8
        val dnsLen = length - dnsOffset
        val txId0 = queryPacket[dnsOffset]
        val txId1 = queryPacket[dnsOffset + 1]

        // Locate end of the question section (QNAME + QTYPE(2) + QCLASS(2))
        var qEnd = dnsOffset + 12
        while (qEnd < length) {
            val labelLen = queryPacket[qEnd].toInt() and 0xFF
            if (labelLen == 0) {
                qEnd += 1 // null terminator
                break
            }
            if ((labelLen and 0xC0) != 0) {
                qEnd += 2
                break
            }
            qEnd += 1 + labelLen
        }
        val questionEnd = minOf(length, qEnd + 4)
        val questionLen = (questionEnd - (dnsOffset + 12)).coerceAtLeast(0)

        val responseDns = ByteArray(12 + questionLen)
        responseDns[0] = txId0
        responseDns[1] = txId1
        // Flags: QR=1 (response), RD=1, RA=1, RCODE=3 (NXDOMAIN) => 0x8183
        responseDns[2] = 0x81.toByte()
        responseDns[3] = 0x83.toByte()
        // QDCOUNT = 1, ANCOUNT = 0, NSCOUNT = 0, ARCOUNT = 0
        responseDns[4] = 0x00
        responseDns[5] = 0x01
        if (questionLen > 0) {
            System.arraycopy(queryPacket, dnsOffset + 12, responseDns, 12, questionLen)
        }
        return wrapUdpReplyIpv4(queryPacket, ihl, responseDns, responseDns.size)
    }

    /**
     * Wraps a raw DNS (or other UDP) reply payload into a valid IPv4 + UDP packet
     * addressed back to the original sender of [requestPacket].
     */
    fun wrapUdpReplyIpv4(
        requestPacket: ByteArray,
        requestIhl: Int,
        payload: ByteArray,
        payloadLength: Int = payload.size,
    ): ByteArray? {
        if (requestPacket.size < requestIhl + 8 || requestIhl < 20) return null
        val ipHeaderLen = 20
        val udpLen = 8 + payloadLength
        val totalLen = ipHeaderLen + udpLen
        val packet = ByteArray(totalLen)

        // IPv4 Header
        packet[0] = 0x45.toByte() // Version=4, IHL=5 (20 bytes)
        packet[1] = 0x00
        writeUint16(packet, 2, totalLen)
        packet[4] = 0x00; packet[5] = 0x00 // Identification
        packet[6] = 0x40; packet[7] = 0x00 // Flags: Don't Fragment
        packet[8] = 64.toByte() // TTL
        packet[9] = PROTOCOL_UDP.toByte()
        // Swap src and dst IP addresses
        System.arraycopy(requestPacket, 16, packet, 12, 4) // new src = old dst
        System.arraycopy(requestPacket, 12, packet, 16, 4) // new dst = old src
        val ipChecksum = computeChecksum(packet, 0, ipHeaderLen)
        writeUint16(packet, 10, ipChecksum)

        // UDP Header (swap src and dst ports)
        val reqSrcPort = readUint16(requestPacket, requestIhl)
        val reqDstPort = readUint16(requestPacket, requestIhl + 2)
        writeUint16(packet, ipHeaderLen, reqDstPort) // new src port = old dst port
        writeUint16(packet, ipHeaderLen + 2, reqSrcPort) // new dst port = old src port
        writeUint16(packet, ipHeaderLen + 4, udpLen)
        // Checksum = 0 (optional for UDP over IPv4)
        packet[ipHeaderLen + 6] = 0x00
        packet[ipHeaderLen + 7] = 0x00

        System.arraycopy(payload, 0, packet, ipHeaderLen + 8, payloadLength)
        return packet
    }

    internal fun computeChecksum(data: ByteArray, offset: Int, length: Int): Int {
        var sum = 0L
        var i = offset
        val end = offset + length
        while (i + 1 < end) {
            sum += readUint16(data, i)
            i += 2
        }
        if (i < end) {
            sum += (data[i].toInt() and 0xFF) shl 8
        }
        while ((sum shr 16) != 0L) {
            sum = (sum and 0xFFFF) + (sum shr 16)
        }
        return (sum.inv() and 0xFFFF).toInt()
    }

    private fun readUint16(data: ByteArray, offset: Int): Int =
        ((data[offset].toInt() and 0xFF) shl 8) or (data[offset + 1].toInt() and 0xFF)

    private fun writeUint16(data: ByteArray, offset: Int, value: Int) {
        data[offset] = ((value shr 8) and 0xFF).toByte()
        data[offset + 1] = (value and 0xFF).toByte()
    }
}
