package io.github.jkusa87art.phonelink.core

import java.io.EOFException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.URLDecoder

/** Tekst JSON bez bibliotek (rdzeń działa też poza Androidem, w testach). */
fun json(v: Any?): String = when (v) {
    null -> "null"
    is Number, is Boolean -> v.toString()
    is Map<*, *> -> v.entries.joinToString(",", "{", "}") { json(it.key.toString()) + ":" + json(it.value) }
    is Iterable<*> -> v.joinToString(",", "[", "]") { json(it) }
    else -> buildString {
        append('"')
        for (c in v.toString()) when { c == '"' || c == '\\' -> { append('\\'); append(c) }; c < ' ' || c == '\u2028' || c == '\u2029' -> append(String.format("\\u%04x", c.code)); else -> append(c) }
        append('"')
    }
}
fun hex(b: ByteArray): String = b.joinToString("") { String.format("%02x", it) }
fun unhex(s: String): ByteArray? = if (s.length % 2 == 0 && s.all { it in "0123456789abcdef" }) ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() } else null

class HttpError(val code: Int, msg: String = "") : IOException(msg)

/** Treść żądania: Content-Length albo chunked. Czyta dokładnie tyle, ile ma, i zgłasza ucięte przesyłanie. */
class Body(private val raw: InputStream, length: Long, private val chunked: Boolean) : InputStream() {
    private var left = if (chunked) 0L else length
    private var end = !chunked && length == 0L
    private var first = true
    val finished get() = end
    override fun read(): Int { val b = ByteArray(1); return if (read(b, 0, 1) < 0) -1 else b[0].toInt() and 255 }
    override fun read(b: ByteArray, off: Int, len: Int): Int {
        if (end || len == 0) return if (end) -1 else 0
        if (left == 0L) { // tylko chunked
            if (!first) line(raw)
            first = false
            left = line(raw).substringBefore(';').trim().toLongOrNull(16)?.takeIf { it >= 0 } ?: throw IOException("chunk")
            if (left == 0L) { while (line(raw).isNotEmpty()) { /* stopka */ }; end = true; return -1 }
        }
        val n = raw.read(b, off, minOf(len.toLong(), left).toInt())
        if (n < 0) throw EOFException("cut")
        left -= n
        if (left == 0L && !chunked) end = true
        return n
    }
    /** Resztę treści pomija, żeby to samo połączenie obsłużyło następne żądanie. */
    fun drain(limit: Long = 1 shl 20): Boolean { val b = ByteArray(8192); var n = 0L; while (!end) { val r = read(b); if (r < 0) break; n += r; if (n > limit) return false }; return true }

    companion object {
        fun line(i: InputStream, max: Int = 8192): String {
            val o = java.io.ByteArrayOutputStream()
            while (true) {
                val c = i.read()
                if (c < 0) { if (o.size() == 0) throw EOFException(); throw IOException("line") }
                if (c == 10) break
                if (o.size() >= max) throw HttpError(431)
                o.write(c)
            }
            return o.toString("UTF-8").trimEnd('\r')
        }
    }
}

class Request(val method: String, val target: String, val headers: Map<String, String>, val body: Body) {
    val rawPath = target.substringBefore('?')
    val query: Map<String, String> = target.substringAfter('?', "").split('&').filter { it.isNotEmpty() }
        .associate { dec(it.substringBefore('=')) to dec(it.substringAfter('=', "")) }
    fun h(n: String) = headers[n]

    companion object {
        private fun dec(s: String) = try { URLDecoder.decode(s, "UTF-8") } catch (_: IllegalArgumentException) { throw HttpError(400) }
        fun read(i: InputStream): Request {
            val p = Body.line(i).split(' ')
            if (p.size != 3 || !p[2].startsWith("HTTP/1.")) throw HttpError(400)
            val h = HashMap<String, String>()
            while (true) {
                val l = Body.line(i); if (l.isEmpty()) break
                if (h.size > 60) throw HttpError(431)
                val c = l.indexOf(':'); if (c < 1) throw HttpError(400)
                h[l.substring(0, c).trim().lowercase()] = l.substring(c + 1).trim()
            }
            val te = h["transfer-encoding"]
            if (te != null && !te.equals("chunked", true)) throw HttpError(501)
            val len = h["content-length"]?.let { it.toLongOrNull()?.takeIf { n -> n >= 0 } ?: throw HttpError(400) } ?: 0L
            if (te != null && "content-length" in h) throw HttpError(400)
            return Request(p[0], p[1], h, Body(i, len, te != null))
        }
    }
}

class Response(private val out: OutputStream, private val head: Boolean) {
    var sent = false; private set
    var close = false
    private val extra = ArrayList<String>()
    fun header(k: String, v: String) { extra.add("$k: $v") }
    fun start(code: Int, type: String?, length: Long?) {
        sent = true
        if (length == null) close = true
        val s = StringBuilder("HTTP/1.1 $code ${REASON[code] ?: "Status"}\r\n")
        if (type != null) s.append("Content-Type: $type\r\n")
        if (length != null && code != 204) s.append("Content-Length: $length\r\n")
        s.append("Cache-Control: no-store\r\n"); extra.forEach { s.append(it).append("\r\n") }
        s.append(if (close) "Connection: close\r\n\r\n" else "Connection: keep-alive\r\n\r\n")
        out.write(s.toString().toByteArray()); if (length == null) out.flush()
    }
    fun send(code: Int, text: String = "", type: String = "application/json; charset=utf-8") {
        val b = text.toByteArray(); start(code, if (b.isEmpty()) null else type, b.size.toLong()); if (!head) out.write(b); out.flush()
    }
    fun stream(): OutputStream = out

    private companion object {
        val REASON = mapOf(200 to "OK", 201 to "Created", 204 to "No Content", 206 to "Partial Content", 207 to "Multi-Status", 400 to "Bad Request", 401 to "Unauthorized", 403 to "Forbidden", 404 to "Not Found", 405 to "Method Not Allowed", 409 to "Conflict", 412 to "Precondition Failed", 413 to "Content Too Large", 416 to "Range Not Satisfiable", 423 to "Locked", 429 to "Too Many Requests", 500 to "Internal Server Error", 507 to "Insufficient Storage")
    }
}
