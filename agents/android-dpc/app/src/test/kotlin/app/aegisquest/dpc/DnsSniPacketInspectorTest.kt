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
