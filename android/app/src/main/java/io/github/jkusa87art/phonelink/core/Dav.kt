package io.github.jkusa87art.phonelink.core

import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.URI
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** Pamięć telefonu jako WebDAV: katalog główny to pamięć wewnętrzna, karty SD są w nim dodatkowymi folderami. */
class Dav(private val main: File, private val cards: Map<String, File>, private val readOnly: Boolean, private val changed: (File) -> Unit = {}) {

    private class Place(val file: File, val root: File, val fixed: Boolean)

    private fun segments(raw: String): List<String> {
        val p = raw.removePrefix(PREFIX)
        return p.split('/').filter { it.isNotEmpty() }.map {
            val s = try { java.net.URLDecoder.decode(it.replace("+", "%2B"), "UTF-8") } catch (_: IllegalArgumentException) { throw HttpError(400) }
            if (s == "." || s == ".." || s.any { c -> c == '/' || c == '\u0000' || c == '\\' }) throw HttpError(403)
            s
        }
    }

    private fun place(raw: String): Place {
        val s = segments(raw)
        val card = s.firstOrNull()?.let { cards[it] }
        val root = (card ?: main).canonicalFile
        val rest = if (card != null) s.drop(1) else s
        val f = rest.fold(root) { a, b -> File(a, b) }
        val c = f.canonicalFile // dowiązanie nie może wyprowadzić poza pamięć
        if (c != root && !c.path.startsWith(root.path.trimEnd(File.separatorChar) + File.separator)) throw HttpError(403)
        return Place(f, root, rest.isEmpty())
    }

    fun handle(q: Request, r: Response) {
        val write = q.method in setOf("PUT", "DELETE", "MKCOL", "MOVE", "COPY", "PROPPATCH")
        if (write && readOnly) throw HttpError(403)
        when (q.method) {
            "OPTIONS" -> { r.header("DAV", "1"); r.header("Allow", "OPTIONS, GET, HEAD, PUT, DELETE, MKCOL, MOVE, COPY, PROPFIND"); r.send(200) }
            "PROPFIND" -> list(q, r)
            "GET", "HEAD" -> get(q, r)
            "PUT" -> put(q, r)
            "MKCOL" -> {
                val p = place(q.rawPath)
                if (p.file.exists()) throw HttpError(405)
                if (p.file.parentFile?.isDirectory != true) throw HttpError(409)
                if (!p.file.mkdir()) throw HttpError(403)
                r.send(201)
            }
            "DELETE" -> {
                val p = place(q.rawPath); if (p.fixed) throw HttpError(403)
                if (!p.file.exists()) throw HttpError(404)
                if (!remove(p.file)) throw HttpError(403)
                changed(p.file); r.send(204)
            }
            "MOVE", "COPY" -> transfer(q, r)
            else -> throw HttpError(405)
        }
    }

    /** Usuwa bez wchodzenia w dowiązania. */
    private fun remove(f: File): Boolean {
        val link = f.canonicalFile != File(f.parentFile!!.canonicalFile, f.name)
        if (f.isDirectory && !link) f.listFiles()?.forEach { if (!remove(it)) return false }
        return f.delete()
    }

    private fun transfer(q: Request, r: Response) {
        val a = place(q.rawPath); if (a.fixed) throw HttpError(403)
        if (!a.file.exists()) throw HttpError(404)
        val dest = q.h("destination") ?: throw HttpError(400)
        val raw = try { URI(dest).rawPath } catch (_: Exception) { null } ?: throw HttpError(400)
        if (!raw.startsWith(PREFIX)) throw HttpError(400)
        val b = place(raw); if (b.fixed) throw HttpError(403)
        val ap = a.file.canonicalPath; val bp = b.file.canonicalPath
        if (bp.startsWith(ap + File.separator) || ap.startsWith(bp + File.separator)) throw HttpError(409)
        if (b.file.parentFile?.isDirectory != true) throw HttpError(409)
        val caseOnly = a.file.path != b.file.path && a.file.path.equals(b.file.path, true) // zmiana samej wielkości liter
        val had = b.file.exists() && !caseOnly
        if (a.file.path == b.file.path) throw HttpError(403)
        if (had && q.h("overwrite").equals("F", true)) throw HttpError(412)
        if (q.method == "MOVE") {
            if (had && b.file.isDirectory && !remove(b.file)) throw HttpError(403)
            if (!a.file.renameTo(b.file)) { // np. z pamięci na kartę SD
                if (had && b.file.exists() && !remove(b.file)) throw HttpError(403)
                copy(a.file, b.file); if (!remove(a.file)) throw HttpError(403)
            }
            changed(a.file)
        } else { if (had && !remove(b.file)) throw HttpError(403); copy(a.file, b.file) }
        changed(b.file); r.send(if (had) 204 else 201)
    }

    private fun copy(a: File, b: File) {
        try {
            if (a.isDirectory) { if (!b.isDirectory && !b.mkdir()) throw HttpError(403); (a.listFiles() ?: throw HttpError(403)).forEach { copy(it, File(b, it.name)) } }
            else FileInputStream(a).use { i -> FileOutputStream(b).use { o -> i.copyTo(o, BUF) } }
            b.setLastModified(a.lastModified())
        } catch (e: IOException) { if (e !is HttpError) { remove(b); if ((b.parentFile?.usableSpace ?: 0) < BUF) throw HttpError(507); throw HttpError(403) }; throw e }
    }

    private fun put(q: Request, r: Response) {
        val p = place(q.rawPath); val f = p.file; val dir = f.parentFile
        if (p.fixed || f.isDirectory) throw HttpError(405)
        if (dir?.isDirectory != true) throw HttpError(409)
        val size = q.h("content-length")?.toLongOrNull() ?: 0
        if (size > dir.usableSpace) throw HttpError(507)
        val had = f.exists()
        // najpierw plik tymczasowy: zerwane połączenie nie niszczy starego pliku
        val tmp = File(dir, ".paker-" + UUID.randomUUID().toString().take(8) + ".part")
        try {
            val o = try { FileOutputStream(tmp) } catch (_: IOException) { throw HttpError(403) }
            o.use { q.body.copyTo(it, BUF); it.fd.sync() }
            q.h("x-oc-mtime")?.toDoubleOrNull()?.let { tmp.setLastModified((it * 1000).toLong()); r.header("X-OC-Mtime", "accepted") }
            if (!tmp.renameTo(f)) throw HttpError(403)
        } catch (e: IOException) { tmp.delete(); if (e is HttpError) throw e; if (dir.usableSpace < BUF) throw HttpError(507); throw e }
        changed(f); r.header("ETag", tag(f)); r.send(if (had) 204 else 201)
    }

    private fun get(q: Request, r: Response) {
        val f = place(q.rawPath).file
        if (!f.exists()) throw HttpError(404)
        if (f.isDirectory) throw HttpError(405)
        val len = f.length(); var from = 0L; var to = len - 1; var part = false
        val m = q.h("range")?.let { Regex("bytes=(\\d*)-(\\d*)").matchEntire(it) }
        if (m != null && (m.groupValues[1].isNotEmpty() || m.groupValues[2].isNotEmpty())) {
            val a = m.groupValues[1].toLongOrNull(); val b = m.groupValues[2].toLongOrNull()
            if (a != null) { from = a; if (b != null) to = minOf(b, len - 1) } else from = maxOf(0, len - (b ?: 0))
            if (from > to || from >= len) { r.header("Content-Range", "bytes */$len"); r.send(416); return }
            part = true
        }
        val i = try { FileInputStream(f) } catch (_: IOException) { throw HttpError(403) }
        i.use {
            r.header("Accept-Ranges", "bytes"); r.header("ETag", tag(f)); r.header("Last-Modified", date(f.lastModified()))
            if (part) r.header("Content-Range", "bytes $from-$to/$len")
            r.start(if (part) 206 else 200, "application/octet-stream", to - from + 1)
            if (q.method == "HEAD") { r.stream().flush(); return }
            if (from > 0) it.channel.position(from)
            var left = to - from + 1; val b = ByteArray(BUF); val o = r.stream()
            while (left > 0) { val n = it.read(b, 0, minOf(left, BUF.toLong()).toInt()); if (n < 0) throw IOException("short"); o.write(b, 0, n); left -= n }
            o.flush()
        }
    }

    private fun list(q: Request, r: Response) {
        val p = place(q.rawPath); val f = p.file
        if (!f.exists()) throw HttpError(404)
        val deep = q.h("depth") != "0"
        val base = q.rawPath.trimEnd('/')
        val top = segments(q.rawPath).isEmpty()
        val s = StringBuilder("<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<D:multistatus xmlns:D=\"DAV:\">")
        entry(s, base + if (f.isDirectory) "/" else "", f, p.root)
        if (deep && f.isDirectory) {
            if (top) cards.forEach { (n, c) -> entry(s, "$base/" + enc(n) + "/", c, null) }
            f.listFiles()?.forEach { if (!(top && it.name in cards) && !it.name.startsWith(".paker-")) entry(s, "$base/" + enc(it.name) + if (it.isDirectory) "/" else "", it, null) }
        }
        s.append("</D:multistatus>")
        r.send(207, s.toString(), "application/xml; charset=utf-8")
    }

    private fun entry(s: StringBuilder, href: String, f: File, quota: File?) {
        val dir = f.isDirectory
        s.append("<D:response><D:href>").append(xml(href)).append("</D:href><D:propstat><D:prop>")
        s.append("<D:getlastmodified>").append(date(f.lastModified())).append("</D:getlastmodified>")
        if (dir) s.append("<D:resourcetype><D:collection/></D:resourcetype>")
        else s.append("<D:resourcetype/><D:getcontentlength>").append(f.length()).append("</D:getcontentlength><D:getetag>").append(xml(tag(f))).append("</D:getetag>")
        if (quota != null) s.append("<D:quota-available-bytes>").append(quota.usableSpace).append("</D:quota-available-bytes><D:quota-used-bytes>").append(quota.totalSpace - quota.usableSpace).append("</D:quota-used-bytes>")
        s.append("</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>")
    }

    companion object {
        const val PREFIX = "/dav"
        const val BUF = 128 * 1024
        private fun tag(f: File) = "\"${java.lang.Long.toHexString(f.length())}-${java.lang.Long.toHexString(f.lastModified())}\""
        private fun date(t: Long) = SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss 'GMT'", Locale.US).apply { timeZone = TimeZone.getTimeZone("GMT") }.format(Date(t))
        private fun xml(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        fun enc(s: String) = buildString { for (b in s.toByteArray()) { val c = b.toInt() and 255; if (c < 128 && (c.toChar().isLetterOrDigit() || c.toChar() in "-_.~")) append(c.toChar()) else append(String.format("%%%02X", c)) } }
    }
}
