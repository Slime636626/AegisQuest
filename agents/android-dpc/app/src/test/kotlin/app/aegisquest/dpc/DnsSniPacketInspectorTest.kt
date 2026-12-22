package app.aegisquest.dpc

import app.aegisquest.dpc.vpn.BrowserFilterMode
import app.aegisquest.dpc.vpn.DnsSniPacketInspector
import app.aegisquest.dpc.vpn.DomainFilterPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream

class DnsSniPacketInspectorTest {

    @Test
    fun `evaluateDomain matches golden domain-sni-vectors`() {
        val youtubePolicy = DomainFilterPolicy(
            browserMode = BrowserFilterMode.BLOCKLIST_PLUS_SERVICES,
            blockedServices = setOf("youtube"),
            allowlistDomains = setOf("khanacademy.org"),
            blockDoh = true,
            blockQuic = true,
        )
        val mYoutube = DnsSniPacketInspector.evaluateDomain("m.youtube.com", youtubePolicy)
        assertTrue(mYoutube.blocked)
        assertEquals("youtube", mYoutube.matchedService)

        val videoCdn = DnsSniPacketInspector.evaluateDomain("rr1---sn-abcd.googlevideo.com", youtubePolicy)
        assertTrue(videoCdn.blocked)
        assertEquals("youtube", videoCdn.matchedService)

        val dohPolicy = DomainFilterPolicy(
            browserMode = BrowserFilterMode.BLOCKLIST_PLUS_SERVICES,
            blockDoh = true,
            blockQuic = true,
        )
        assertTrue(DnsSniPacketInspector.evaluateDomain("dns.google", dohPolicy).blocked)

        val allowlistPolicy = DomainFilterPolicy(
            browserMode = BrowserFilterMode.ALLOWLIST_ONLY,
            allowlistDomains = setOf("khanacademy.org", "duolingo.com"),
            blockDoh = true,
            blockQuic = true,
        )
        assertFalse(DnsSniPacketInspector.evaluateDomain("khanacademy.org", allowlistPolicy).blocked)
        assertTrue(DnsSniPacketInspector.evaluateDomain("example.com", allowlistPolicy).blocked)
    }

    @Test
    fun `blocks QUIC UDP 443 and DoT port 853`() {
        val policy = DomainFilterPolicy(blockDoh = true, blockQuic = true)
        val quic = DnsSniPacketInspector.evaluateTransport(
            protocol = DnsSniPacketInspector.PROTOCOL_UDP,
            dstPort = DnsSniPacketInspector.PORT_HTTPS_QUIC,
            policy = policy,
        )
        assertTrue(quic.blocked)
        assertEquals("QUIC_UDP_443_BLOCKED", quic.reason)

        val dot = DnsSniPacketInspector.evaluateTransport(
            protocol = DnsSniPacketInspector.PROTOCOL_TCP,
            dstPort = DnsSniPacketInspector.PORT_DOT,
            policy = policy,
        )
        assertTrue(dot.blocked)
        assertEquals("DOT_853_BLOCKED", dot.reason)
    }

    @Test
    fun `parseDnsQueryDomain parses real UDP DNS wire format`() {
        val dns = buildDnsQuery("m.youtube.com")
        assertEquals("m.youtube.com", DnsSniPacketInspector.parseDnsQueryDomain(dns))
    }

    @Test
    fun `extractTlsClientHelloSni extracts plaintext hostname`() {
        val hello = buildTlsClientHello("rr1---sn-abcd.googlevideo.com")
        assertEquals("rr1---sn-abcd.googlevideo.com", DnsSniPacketInspector.extractTlsClientHelloSni(hello))
        assertNull(DnsSniPacketInspector.extractTlsClientHelloSni(ByteArray(10)))
    }

    @Test
    fun `buildDnsNxdomainResponse constructs valid IPv4 UDP NXDOMAIN reply`() {
        val dnsQuery = buildDnsQuery("m.youtube.com")
        val ipv4Packet = wrapIpv4Udp(
            srcIp = byteArrayOf(10, 88, 0, 2),
            dstIp = byteArrayOf(8, 8, 8, 8),
            srcPort = 54321,
            dstPort = 53,
            payload = dnsQuery,
        )
        val reply = DnsSniPacketInspector.buildDnsNxdomainResponse(ipv4Packet, ipv4Packet.size)
        assertTrue(reply != null)
        reply!!

        // Version 4, IHL 5
        assertEquals(0x45, reply[0].toInt() and 0xFF)
        // Protocol UDP (17)
        assertEquals(17, reply[9].toInt() and 0xFF)
        // IPv4 header checksum validates to 0
        assertEquals(0, DnsSniPacketInspector.computeChecksum(reply, 0, 20))
        // Swapped src IP (8.8.8.8) and dst IP (10.88.0.2)
        assertEquals(8, reply[12].toInt() and 0xFF)
        assertEquals(10, reply[16].toInt() and 0xFF)
        // Swapped ports: src=53, dst=54321
        assertEquals(53, ((reply[20].toInt() and 0xFF) shl 8) or (reply[21].toInt() and 0xFF))
        assertEquals(54321, ((reply[22].toInt() and 0xFF) shl 8) or (reply[23].toInt() and 0xFF))
        // Transaction ID preserved (0x1234)
        assertEquals(0x12, reply[28].toInt() and 0xFF)
        assertEquals(0x34, reply[29].toInt() and 0xFF)
        // Flags: QR=1, RD=1, RA=1, RCODE=3 (0x8183)
        assertEquals(0x81, reply[30].toInt() and 0xFF)
        assertEquals(0x83, reply[31].toInt() and 0xFF)
    }

    private fun wrapIpv4Udp(
        srcIp: ByteArray,
        dstIp: ByteArray,
        srcPort: Int,
        dstPort: Int,
        payload: ByteArray,
    ): ByteArray {
        val totalLen = 20 + 8 + payload.size
        val pkt = ByteArray(totalLen)
        pkt[0] = 0x45.toByte()
        pkt[2] = ((totalLen shr 8) and 0xFF).toByte()
        pkt[3] = (totalLen and 0xFF).toByte()
        pkt[8] = 64.toByte()
        pkt[9] = 17.toByte()
        System.arraycopy(srcIp, 0, pkt, 12, 4)
        System.arraycopy(dstIp, 0, pkt, 16, 4)
        val udpLen = 8 + payload.size
        pkt[20] = ((srcPort shr 8) and 0xFF).toByte()
        pkt[21] = (srcPort and 0xFF).toByte()
        pkt[22] = ((dstPort shr 8) and 0xFF).toByte()
        pkt[23] = (dstPort and 0xFF).toByte()
        pkt[24] = ((udpLen shr 8) and 0xFF).toByte()
        pkt[25] = (udpLen and 0xFF).toByte()
        System.arraycopy(payload, 0, pkt, 28, payload.size)
        return pkt
    }

    private fun buildDnsQuery(domain: String): ByteArray {
        val out = ByteArrayOutputStream()
        // 12-byte header: ID=0x1234, flags=0x0100, QDCOUNT=1
        out.write(byteArrayOf(0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00))
        for (label in domain.split(".")) {
            val bytes = label.toByteArray(Charsets.US_ASCII)
            out.write(bytes.size)
            out.write(bytes)
        }
        out.write(0x00) // root label
        out.write(byteArrayOf(0x00, 0x01, 0x00, 0x01)) // QTYPE=A, QCLASS=IN
        return out.toByteArray()
    }

    private fun buildTlsClientHello(hostname: String): ByteArray {
        val hostBytes = hostname.toByteArray(Charsets.US_ASCII)
        val serverNameListLen = 1 + 2 + hostBytes.size
        val sniExtData = ByteArrayOutputStream().apply {
            write((serverNameListLen shr 8) and 0xFF)
            write(serverNameListLen and 0xFF)
            write(0x00) // host_name
            write((hostBytes.size shr 8) and 0xFF)
            write(hostBytes.size and 0xFF)
            write(hostBytes)
        }.toByteArray()

        val extensions = ByteArrayOutputStream().apply {
            write(0x00); write(0x00) // server_name extension type
            write((sniExtData.size shr 8) and 0xFF)
            write(sniExtData.size and 0xFF)
            write(sniExtData)
        }.toByteArray()

        val body = ByteArrayOutputStream().apply {
            write(0x03); write(0x03) // TLS 1.2
            write(ByteArray(32) { 0x01 }) // random
            write(0x00) // session id length
            write(0x00); write(0x02); write(0x13); write(0x01) // cipher suite
            write(0x01); write(0x00) // compression
            write((extensions.size shr 8) and 0xFF)
            write(extensions.size and 0xFF)
            write(extensions)
        }.toByteArray()

        val handshake = ByteArrayOutputStream().apply {
            write(0x01) // ClientHello
            write((body.size shr 16) and 0xFF)
            write((body.size shr 8) and 0xFF)
            write(body.size and 0xFF)
            write(body)
        }.toByteArray()

        return ByteArrayOutputStream().apply {
            write(0x16) // Handshake record
            write(0x03); write(0x01)
            write((handshake.size shr 8) and 0xFF)
            write(handshake.size and 0xFF)
            write(handshake)
        }.toByteArray()
    }
}
