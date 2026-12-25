package io.github.jkusa87art.phonelink.core

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.Signature
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.spec.ECGenParameterSpec
import java.security.spec.PKCS8EncodedKeySpec
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext

/** Własny certyfikat telefonu (EC P-256). Komputer zapamiętuje jego odcisk przy parowaniu i łączy się tylko z nim. */
class Identity(val key: PrivateKey, val cert: X509Certificate) {
    val fingerprint: ByteArray = sha256(cert.encoded)

    fun context(): SSLContext {
        val ks = KeyStore.getInstance(KeyStore.getDefaultType()); ks.load(null, null)
        ks.setKeyEntry("phone", key, CharArray(0), arrayOf(cert))
        val km = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()); km.init(ks, CharArray(0))
        return SSLContext.getInstance("TLS").apply { init(km.keyManagers, null, SecureRandom()) }
    }

    /** Zapis: długość klucza (4 bajty), klucz PKCS#8, certyfikat. */
    fun save(): ByteArray { val k = key.encoded; return byteArrayOf((k.size shr 24).toByte(), (k.size shr 16).toByte(), (k.size shr 8).toByte(), k.size.toByte()) + k + cert.encoded }

    companion object {
        fun sha256(vararg parts: ByteArray): ByteArray = MessageDigest.getInstance("SHA-256").run { parts.forEach { update(it) }; digest() }

        private fun x509(der: ByteArray) = CertificateFactory.getInstance("X.509").generateCertificate(ByteArrayInputStream(der)) as X509Certificate

        fun load(b: ByteArray): Identity {
            val n = ((b[0].toInt() and 255) shl 24) or ((b[1].toInt() and 255) shl 16) or ((b[2].toInt() and 255) shl 8) or (b[3].toInt() and 255)
            require(n in 1..(b.size - 5))
            return Identity(KeyFactory.getInstance("EC").generatePrivate(PKCS8EncodedKeySpec(b.copyOfRange(4, 4 + n))), x509(b.copyOfRange(4 + n, b.size)))
        }

        fun create(): Identity {
            val kp = KeyPairGenerator.getInstance("EC").apply { initialize(ECGenParameterSpec("secp256r1")) }.generateKeyPair()
            val alg = tlv(0x30, oid(1, 2, 840, 10045, 4, 3, 2)) // ecdsa-with-SHA256
            val name = tlv(0x30, tlv(0x31, tlv(0x30, oid(2, 5, 4, 3) + tlv(0x0c, "Paker Phone".toByteArray()))))
            val serial = ByteArray(12).also { SecureRandom().nextBytes(it); it[0] = (it[0].toInt() and 0x3f or 0x40).toByte() }
            val valid = tlv(0x30, tlv(0x17, "200101000000Z".toByteArray()) + tlv(0x18, "20900101000000Z".toByteArray()))
            val tbs = tlv(0x30, tlv(0xa0, tlv(0x02, byteArrayOf(2))) + tlv(0x02, BigInteger(serial).toByteArray()) + alg + name + valid + name + kp.public.encoded)
            val sig = Signature.getInstance("SHA256withECDSA").run { initSign(kp.private); update(tbs); sign() }
            return Identity(kp.private, x509(tlv(0x30, tbs + alg + tlv(0x03, byteArrayOf(0) + sig))))
        }

        private fun tlv(tag: Int, v: ByteArray): ByteArray {
            val o = ByteArrayOutputStream(); o.write(tag)
            when { v.size < 128 -> o.write(v.size); v.size < 256 -> { o.write(0x81); o.write(v.size) }; else -> { o.write(0x82); o.write(v.size shr 8); o.write(v.size and 255) } }
            o.write(v); return o.toByteArray()
        }
        private fun oid(vararg p: Int): ByteArray {
            val o = ByteArrayOutputStream(); o.write(p[0] * 40 + p[1])
            for (n in p.drop(2)) { val s = ArrayList<Int>(); var x = n; do { s.add(0, x and 127 or if (s.isEmpty()) 0 else 128); x = x shr 7 } while (x > 0); s.forEach { o.write(it) } }
            return tlv(0x06, o.toByteArray())
        }
    }
}
