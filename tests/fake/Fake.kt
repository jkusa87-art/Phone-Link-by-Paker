import io.github.jkusa87art.phonelink.core.*
import java.io.File

/** Atrapa telefonu do testów na komputerze: prawdziwy rdzeń aplikacji, sztuczny aparat, mikrofon i głośnik. */
fun main(a: Array<String>) {
    val root = File(a[0]); val sd = File(a[1]); val jpg = File(a[2]).readBytes(); val port = a[3].toInt()
    val pcs = java.util.concurrent.ConcurrentHashMap<String, String>()
    val off = java.util.Collections.synchronizedSet(HashSet<String>()); var ro = false; var turn = 0; var played = 0L; var shut = false; var slow = 0L; var ask: ((Boolean) -> Unit)? = null
    val phone = object : Phone {
        override val id = "fake0001"
        override fun name() = "Telefon „testowy”"
        override fun version() = "0.0.0"
        override fun info() = mapOf("name" to name(), "version" to version(), "battery" to 80, "charging" to false, "free" to root.usableSpace, "total" to root.totalSpace, "drive" to on("drive"), "cam" to on("cam"), "mic" to on("mic"), "spk" to on("spk"), "clip" to on("clip"), "screen" to on("screen"), "note" to on("note"), "ctl" to true, "game" to true, "sw" to 1600, "sh" to 720, "readOnly" to ro)
        override fun on(what: String) = what !in off
        override fun dav() = Dav(root, mapOf("Karta SD" to sd), ro)
        override fun camera(q: Map<String, String>) = object : Frames { var n = 0; override fun next(): Pair<Int, ByteArray>? { Thread.sleep(33); return turn to jpg }; override fun close() {} }
        override fun cameraSet(q: Map<String, String>) { println("CAMSET $q") }
        override fun mic() = object : Mic { var t = 0; override fun read(b: ByteArray): Int { for (i in 0 until b.size / 2) { val v = (Math.sin(t++ * 2 * Math.PI * 440 / 48000) * 8000).toInt(); b[i * 2] = v.toByte(); b[i * 2 + 1] = (v shr 8).toByte() }; Thread.sleep(20); return b.size }; override fun close() {} }
        override fun speaker() = object : Speaker { override fun play(b: ByteArray, n: Int) { played += n }; override fun close() { println("PLAYED $played") } }
        override fun screen(pc: String, q: Map<String, String>): Screen { println("SCREEN ${q.toSortedMap()}"); return object : Screen { val f = java.io.File(root.parentFile, "ekran.bin").apply { delete() }.outputStream(); var n = 0; override fun frame(b: ByteArray, key: Boolean): Boolean { f.write(b); f.flush(); if (++n % 30 == 1 || key) println("FRAME $n $key ${b.size}"); Thread.sleep(slow); return !shut }; override fun close() { f.close(); shut = false; println("SCREENEND $n") } } }
        override fun askPair(pc: String, code: String, answer: (Boolean) -> Unit) { ask = answer; println("CODE $code $pc") }
        override fun endPair() { println("ENDPAIR") }
        override fun pcByKey(hash: String) = pcs[hash]
        override fun addPc(pc: String, hash: String) { pcs[hash] = pc }
        override fun removePc(hash: String) { pcs.remove(hash) }
        override fun clip(text: String) { println("CLIP $text") }
        override fun note(dismiss: String?, mute: String?) { println("NOTE $dismiss $mute") }
        override fun page(id: String) = if (id == "p1" || id == "p2") jpg else null
        override fun listening(pc: String?, opts: Map<String, String>) { println("LISTEN $pc ${opts.toSortedMap()}") }
        override fun using(what: String, pc: String, on: Boolean) { println("USING $what $on") }
    }
    val idf = File(root.parentFile, "identity.bin"); val id = if (idf.exists()) Identity.load(idf.readBytes()) else Identity.create().also { idf.writeBytes(it.save()) }
    val s = Server(phone, id, port, port + 1); s.start(); println("READY ${s.localPort}")
    while (true) { val l = readLine() ?: break; when { l == "yes" -> ask?.invoke(true); l == "no" -> ask?.invoke(false); l == "ro" -> ro = !ro; l.startsWith("turn ") -> turn = l.drop(5).toInt(); l.startsWith("off ") -> off.add(l.drop(4)); l.startsWith("on ") -> off.remove(l.drop(3)); l == "shut" -> shut = true; l.startsWith("slow ") -> slow = l.drop(5).toLong(); l.startsWith("secret ") -> println("SECRET ${Notes.secret(l.drop(9), l[7] == '1')}"); l.startsWith("bank ") -> println("BANK ${Notes.bank(l.drop(5), "")}"); l == "drop" -> pcs.keys.forEach { s.drop(it) }; l.startsWith("ev ") -> println("EMIT ${s.emit(l.drop(3))}"); l == "quit" -> break } }
    s.close(); Thread.sleep(500)
}
