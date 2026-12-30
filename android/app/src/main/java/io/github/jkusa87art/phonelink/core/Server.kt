package io.github.jkusa87art.phonelink.core

import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.Closeable
import java.io.IOException
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetSocketAddress
import java.net.Socket
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.SynchronousQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLServerSocket
import javax.net.ssl.SSLSocket

/** Obraz z aparatu: next() czeka na najnowszą klatkę (null = koniec). Klatka: ćwierćobroty w prawo i JPEG. */
interface Frames : Closeable { fun next(): Pair<Int, ByteArray>? }
/** Dźwięk z mikrofonu: PCM 16 bit, mono, 48 kHz. */
interface Mic : Closeable { fun read(b: ByteArray): Int }
/** Dźwięk komputera: PCM 16 bit, stereo, 48 kHz. */
interface Speaker : Closeable { fun play(b: ByteArray, n: Int) }

/** Obraz z ekranu komputera: kolejne klatki H.264 (Annex B) albo VP8. false = użytkownik zamknął obraz na telefonie. */
interface Screen : Closeable { fun frame(b: ByteArray, key: Boolean): Boolean }

/** To, co rdzeń dostaje od telefonu (w testach: od atrapy). */
interface Phone {
    val id: String
    fun name(): String
    fun version(): String
    fun info(): Map<String, Any?>
    /** Czy użytkownik włączył daną funkcję: drive, cam, mic, spk. */
    fun on(what: String): Boolean
    fun dav(): Dav
    fun camera(q: Map<String, String>): Frames
    fun cameraSet(q: Map<String, String>)
    fun mic(): Mic
    fun speaker(): Speaker
    /** q: w, h – rozmiar obrazu, c – kodek (avc albo vp8), touch – czy dotyk ma sterować myszą. */
    fun screen(pc: String, q: Map<String, String>): Screen
    /** Pokazuje kod na ekranie telefonu; answer(true) po „Zgadzam się”. */
    fun askPair(pc: String, code: String, answer: (Boolean) -> Unit)
    fun endPair()
    /** Nazwa komputera o danym skrócie klucza albo null. */
    fun pcByKey(hash: String): String?
    fun addPc(pc: String, hash: String)
    fun removePc(hash: String)
    fun using(what: String, pc: String, on: Boolean)
    /** Komputer przysłał tekst do wspólnego schowka. */
    fun clip(text: String)
    /** Komputer usuwa powiadomienie o danym identyfikatorze albo nie chce więcej powiadomień z danej aplikacji. */
    fun note(dismiss: String?, mute: String?)
    /** Zeskanowana strona czekająca na odebranie; po odebraniu znika. */
    fun page(id: String): ByteArray?
    /** Komputer nasłuchuje zdarzeń (gładzik, klawiatura, skaner); opts: co ma włączone u siebie. pc = null: przestał. */
    fun listening(pc: String?, opts: Map<String, String>)
}

class Server(private val phone: Phone, private val identity: Identity, private val port: Int = PORT, private val udp: Int = UDP) : Closeable {
    private var ss: SSLServerSocket? = null
    private var ds: DatagramSocket? = null
    private val socks: MutableMap<Socket, String> = Collections.synchronizedMap(HashMap())
    private val pool = ThreadPoolExecutor(2, 64, 30, TimeUnit.SECONDS, SynchronousQueue()) { r -> Thread(r, "phone-link").apply { isDaemon = true } }
    val localPort get() = ss?.localPort ?: 0

    fun start() {
        val s = identity.context().serverSocketFactory.createServerSocket() as SSLServerSocket
        s.reuseAddress = true; s.bind(InetSocketAddress(port), 32)
        s.enabledProtocols = s.supportedProtocols.filter { it == "TLSv1.3" || it == "TLSv1.2" }.toTypedArray()
        ss = s
        Thread({ while (!s.isClosed) try { val c = s.accept() as SSLSocket; try { pool.execute { serve(c) } } catch (_: Exception) { c.close() } } catch (_: IOException) { if (!s.isClosed) Thread.sleep(200) } }, "phone-link-tcp").apply { isDaemon = true }.start()
        // odpowiedź na pytanie „kto tu jest?” z tej samej sieci
        try {
            val d = DatagramSocket(null); d.reuseAddress = true; d.bind(InetSocketAddress(udp)); ds = d
            Thread({
                val b = ByteArray(256)
                while (!d.isClosed) try {
                    val p = DatagramPacket(b, b.size); d.receive(p)
                    if (String(p.data, 0, p.length) == HELLO) { val a = json(hello()).toByteArray(); d.send(DatagramPacket(a, a.size, p.socketAddress)) }
                } catch (_: IOException) { if (!d.isClosed) Thread.sleep(200) }
            }, "phone-link-udp").apply { isDaemon = true }.start()
        } catch (_: IOException) { /* port zajęty: zostaje wpisanie adresu albo kabel */ }
    }

    override fun close() {
        try { ss?.close() } catch (_: IOException) {}
        ds?.close(); dropAll(); cancelPair(); pool.shutdownNow()
    }
    private fun kill(s: Socket) { try { s.close() } catch (_: IOException) {} }
    fun dropAll() { synchronized(socks) { socks.keys.toList() }.forEach { Thread { kill(it) }.start() } }
    fun drop(hash: String) { synchronized(socks) { socks.filterValues { it == hash }.keys.toList() }.forEach { Thread { kill(it) }.start() } }

    private fun hello() = mapOf("paker" to "phone-link", "v" to 1, "id" to phone.id, "name" to phone.name(), "port" to localPort)

    private fun serve(c: SSLSocket) {
        socks[c] = ""
        try {
            c.soTimeout = 15000; c.tcpNoDelay = true; c.startHandshake()
            val i = BufferedInputStream(c.inputStream, 65536); val o = BufferedOutputStream(c.outputStream, 65536)
            while (true) {
                val q = try { Request.read(i) } catch (e: HttpError) { Response(o, false).apply { close = true }.send(e.code); return }
                val r = Response(o, q.method == "HEAD")
                try { route(c, q, r) }
                catch (e: HttpError) { if (r.sent) return; if (!q.body.finished) r.close = q.rawPath == "/screen" || q.rawPath == "/spk" || !q.body.drain(); r.send(e.code) } // strumień bez końca: nie czekamy na resztę
                catch (_: RuntimeException) { if (!r.sent) { r.close = true; r.send(500) }; return } // np. aparat zajęty przez inną aplikację
                if (!r.sent || r.close || q.h("connection").equals("close", true) || !q.body.drain()) return
            }
        } catch (_: IOException) { } catch (_: RuntimeException) { } catch (_: InterruptedException) { /* wyłączono udostępnianie */ } finally { socks.remove(c); kill(c) }
    }

    private fun route(c: SSLSocket, q: Request, r: Response) {
        when (q.rawPath) {
            "/hello" -> { r.send(200, json(hello())); return }
            "/pair/start" -> { r.send(200, json(pairStart(q))); return }
            "/pair/show" -> { pairShow(q); r.send(200, "{}"); return }
            "/pair/wait" -> { c.soTimeout = 0; pairWait(q, r); c.soTimeout = 15000; return }
        }
        val token = q.h("authorization")?.removePrefix("Bearer ") ?: throw HttpError(401)
        val hash = hash(token); val pc = phone.pcByKey(hash) ?: throw HttpError(401)
        socks[c] = hash; c.soTimeout = 60000
        fun need(w: String) { if (!phone.on(w)) throw HttpError(423) }
        when {
            q.rawPath == "/info" -> r.send(200, json(phone.info()))
            q.rawPath == "/unpair" && q.method == "POST" -> { phone.removePc(hash); r.close = true; r.send(200, "{}") }
            q.rawPath == Dav.PREFIX || q.rawPath.startsWith(Dav.PREFIX + "/") -> { need("drive"); phone.dav().handle(q, r) }
            q.rawPath == "/cam/set" && q.method == "POST" -> { need("cam"); phone.cameraSet(q.query); r.send(200, "{}") }
            q.rawPath == "/cam" -> { need("cam"); use("cam", pc) {
                phone.camera(q.query).use { f ->
                    var begun = false; val o = r.stream()
                    while (phone.on("cam")) { // wyłączenie funkcji na telefonie kończy strumień
                        val (turn, jpg) = f.next() ?: break
                        if (!begun) { begun = true; r.start(200, "application/x-paker-frames", null) }
                        val n = jpg.size + 1
                        o.write(byteArrayOf((n ushr 24).toByte(), (n ushr 16).toByte(), (n ushr 8).toByte(), n.toByte(), (turn and 3).toByte())); o.write(jpg); o.flush()
                    }
                    if (!begun) throw HttpError(500)
                }
            } }
            q.rawPath == "/mic" -> { need("mic"); use("mic", pc) {
                phone.mic().use { m ->
                    r.start(200, "application/x-paker-pcm", null); val b = ByteArray(1920); val o = r.stream() // po 20 ms
                    while (phone.on("mic")) { val n = m.read(b); if (n <= 0) break; o.write(b, 0, n); o.flush() }
                }
            } }
            q.rawPath == "/spk" && q.method == "POST" -> { need("spk"); use("spk", pc) {
                phone.speaker().use { s -> val b = ByteArray(7680); while (true) { val n = q.body.read(b); if (n < 0) break; if (!phone.on("spk")) throw IOException("off"); s.play(b, n) } }
                r.send(200, "{}")
            } }
            q.rawPath == "/screen" && q.method == "POST" -> { need("screen"); use("screen", pc) { screen(pc, q, r) } }
            q.rawPath == "/events" -> events(pc, q, r)
            q.rawPath == "/clip" && q.method == "POST" -> {
                need("clip"); val o = java.io.ByteArrayOutputStream(); val b = ByteArray(8192)
                while (true) { val n = q.body.read(b); if (n < 0) break; o.write(b, 0, n); if (o.size() > CLIP) throw HttpError(413) }
                phone.clip(o.toString("UTF-8")); r.send(200, "{}")
            }
            q.rawPath == "/note" && q.method == "POST" -> { need("note"); phone.note(q.query["dismiss"], q.query["mute"]); r.send(200, "{}") }
            q.rawPath.startsWith("/page/") -> { val b = phone.page(q.rawPath.substring(6)) ?: throw HttpError(404); r.start(200, "image/jpeg", b.size.toLong()); r.stream().write(b); r.stream().flush() }
            else -> throw HttpError(404)
        }
    }

    /** Klatka: 4 bajty długości (reszta klatki), 1 bajt znaczników (bit 0: klatka kluczowa), dane. Każdą odebraną potwierdzamy, żeby komputer nie wysyłał na zapas. */
    private fun screen(pc: String, q: Request, r: Response) {
        phone.screen(pc, q.query).use { s ->
            val h = ByteArray(5); var n = 0
            fun full(b: ByteArray, len: Int): Boolean { var o = 0; while (o < len) { val k = q.body.read(b, o, len - o); if (k < 0) { if (o == 0) return false; throw IOException("cut") }; o += k }; return true }
            while (full(h, 5)) {
                val len = ((h[0].toInt() and 255) shl 24 or ((h[1].toInt() and 255) shl 16) or ((h[2].toInt() and 255) shl 8) or (h[3].toInt() and 255)) - 1
                if (len < 1 || len > SCREEN) throw HttpError(400)
                val b = ByteArray(len); if (!full(b, len)) throw IOException("cut")
                if (!phone.on("screen")) { r.close = true; r.send(423); return }
                if (!s.frame(b, h[4].toInt() and 1 == 1)) { r.close = true; r.send(410); return }
                emit("{\"t\":\"ack\",\"n\":${++n}}")
            }
        }
        r.send(200, "{}")
    }

    /* ---- zdarzenia z telefonu do komputera: jedna linia JSON na zdarzenie. Dostaje je tylko komputer, który połączył się ostatni. ---- */
    private class Listener { val q = java.util.concurrent.LinkedBlockingQueue<String>(2000); @Volatile var end = false }
    private val evLock = Any()
    @Volatile private var ears: Listener? = null
    /** false: żaden komputer nie słucha. */
    fun emit(line: String): Boolean { val l = ears ?: return false; return l.q.offer(line) }
    private fun events(pc: String, q: Request, r: Response) {
        val me = Listener()
        synchronized(evLock) { ears?.let { it.end = true; it.q.offer("") }; ears = me; phone.listening(pc, q.query) }
        try {
            r.start(200, "application/x-ndjson", null); val o = r.stream()
            while (!me.end) {
                var l = me.q.poll(5, TimeUnit.SECONDS) ?: "" // pusta linia co 5 s: wykrywa zerwane połączenie
                while (true) { o.write(l.toByteArray()); o.write(10); l = me.q.poll() ?: break }
                o.flush()
            }
        } finally { synchronized(evLock) { if (ears === me) { ears = null; phone.listening(null, emptyMap()) } } }
    }
    private inline fun use(what: String, pc: String, f: () -> Unit) { phone.using(what, pc, true); try { f() } finally { phone.using(what, pc, false) } }

    /* ---- parowanie: porównanie 6 cyfr na obu ekranach ----
       Komputer najpierw przysyła skrót swojej liczby losowej, dopiero potem poznaje liczbę telefonu i ujawnia swoją.
       Kod zależy od certyfikatu, który komputer naprawdę zobaczył, więc podsłuchujący pośrednik daje inne cyfry. */
    private class Pairing(val sid: String, val pc: String, val commit: ByteArray, val mine: ByteArray) { val done = CountDownLatch(1); @Volatile var ok = false; @Volatile var shown = false; val until = System.nanoTime() + 90_000_000_000L }
    private var pairing: Pairing? = null
    private var decided: Pairing? = null // odpowiedź mogła paść, zanim komputer o nią zapytał
    private var pauseUntil = System.nanoTime()

    @Synchronized private fun pairStart(q: Request): Map<String, String> {
        val pc = q.query["name"].orEmpty().filter { !it.isISOControl() }.trim().take(40).ifEmpty { "PC" }
        val commit = unhex(q.query["commit"].orEmpty())?.takeIf { it.size == 32 } ?: throw HttpError(400)
        val now = System.nanoTime(); val old = pairing
        if ((old != null && old.until - now > 0) || pauseUntil - now > 0) throw HttpError(429)
        if (old != null) { old.done.countDown(); if (old.shown) phone.endPair() }
        val p = Pairing(hex(rnd(16)), pc, commit, rnd(32)); pairing = p
        return mapOf("sid" to p.sid, "nonce" to hex(p.mine), "name" to phone.name(), "id" to phone.id)
    }
    @Synchronized private fun current(q: Request) = pairing?.takeIf { it.sid == q.query["sid"] && it.until - System.nanoTime() > 0 } ?: throw HttpError(404)
    @Synchronized private fun finish(p: Pairing, ok: Boolean) {
        if (pairing !== p) return
        p.ok = ok; pairing = null; decided = p; if (!ok) pauseUntil = System.nanoTime() + 5_000_000_000L; p.done.countDown()
    }
    @Synchronized fun cancelPair() { pairing?.let { finish(it, false) }; phone.endPair() }

    private fun pairShow(q: Request) {
        val p = current(q)
        val theirs = unhex(q.query["nonce"].orEmpty())?.takeIf { it.size == 32 } ?: throw HttpError(400)
        if (!MessageDigest.isEqual(Identity.sha256(theirs), p.commit)) { finish(p, false); throw HttpError(403) }
        synchronized(this) { if (p.shown) throw HttpError(409); p.shown = true }
        phone.askPair(p.pc, code(identity.fingerprint, theirs, p.mine, p.pc)) { finish(p, it) }
    }
    private fun pairWait(q: Request, r: Response) {
        val p = synchronized(this) { decided?.takeIf { it.sid == q.query["sid"] } } ?: current(q)
        if (!p.shown) throw HttpError(409)
        if (!p.done.await(p.until - System.nanoTime(), TimeUnit.NANOSECONDS)) { finish(p, false); phone.endPair() }
        synchronized(this) { val ok = p.ok; p.ok = false; if (!ok) throw HttpError(403) }
        val token = Base64.getUrlEncoder().withoutPadding().encodeToString(rnd(32))
        phone.addPc(p.pc, hash(token))
        try { r.send(200, json(mapOf("token" to token))) } catch (e: IOException) { phone.removePc(hash(token)); throw e } // komputer już się rozłączył
    }

    companion object {
        const val PORT = 47800
        const val UDP = 47801
        const val CLIP = 512 * 1024
        const val SCREEN = 16 shl 20
        const val HELLO = "PAKER-PHONE-LINK?1"
        private fun rnd(n: Int) = ByteArray(n).also { SecureRandom().nextBytes(it) }
        fun hash(token: String) = hex(Identity.sha256(token.toByteArray()))
        fun code(fp: ByteArray, pc: ByteArray, ph: ByteArray, name: String): String {
            val h = Identity.sha256("paker-phone-link-1".toByteArray(), fp, pc, ph, name.toByteArray())
            val n = ((h[0].toLong() and 255) shl 24) or ((h[1].toLong() and 255) shl 16) or ((h[2].toLong() and 255) shl 8) or (h[3].toLong() and 255)
            return String.format("%06d", n % 1000000)
        }
    }
}
