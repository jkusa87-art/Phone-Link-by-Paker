package io.github.jkusa87art.phonelink

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.content.res.Configuration
import android.media.MediaScannerConnection
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import io.github.jkusa87art.phonelink.core.Dav
import io.github.jkusa87art.phonelink.core.Identity
import io.github.jkusa87art.phonelink.core.Phone
import io.github.jkusa87art.phonelink.core.Server
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.Inet4Address
import java.net.NetworkInterface
import java.util.Locale
import java.util.UUID

/** Ustawienia, zgody i stan wspólne dla okna i usługi. */
object Hub {
    val FEATURES = listOf("drive", "cam", "mic", "spk", "clip", "note", "screen")
    @Volatile var service: LinkService? = null
    @Volatile var listener: (() -> Unit)? = null
    @Volatile var pairing: Pair<String, String>? = null // komputer, kod
    @Volatile var answer: ((Boolean) -> Unit)? = null
    private val main = Handler(Looper.getMainLooper())
    fun changed() { main.post { listener?.invoke() } }
    fun prefs(c: Context) = c.applicationContext.getSharedPreferences("phone-link", Context.MODE_PRIVATE)!!
    private fun has(c: Context, p: String) = c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    fun perm(c: Context, f: String) = when (f) {
        "drive" -> if (Build.VERSION.SDK_INT >= 30) Environment.isExternalStorageManager() else has(c, Manifest.permission.WRITE_EXTERNAL_STORAGE)
        "cam", "scan" -> has(c, Manifest.permission.CAMERA); "mic" -> has(c, Manifest.permission.RECORD_AUDIO); "note" -> NoteService.allowed(c); else -> true
    }
    fun on(c: Context, f: String) = prefs(c).getBoolean("on-$f", f == "spk" || f == "screen") && perm(c, f)
    fun setOn(c: Context, f: String, v: Boolean) { prefs(c).edit().putBoolean("on-$f", v).apply(); service?.refresh(); changed() }
    fun readOnly(c: Context) = prefs(c).getBoolean("readOnly", false)
    @Synchronized fun pcs(c: Context): JSONObject = try { JSONObject(prefs(c).getString("pcs", "{}")!!) } catch (_: Exception) { JSONObject() }
    @Synchronized fun editPcs(c: Context, f: (JSONObject) -> Unit) { val o = pcs(c); f(o); prefs(c).edit().putString("pcs", o.toString()).commit(); changed() }
    fun name(c: Context): String = (try { Settings.Global.getString(c.contentResolver, "device_name") } catch (_: Exception) { null })?.takeIf { it.isNotBlank() } ?: Build.MODEL
    /** Adres w sieci Wi-Fi, hotspocie albo tetheringu; bez sieci komórkowej. */
    fun address(): String = try {
        NetworkInterface.getNetworkInterfaces().asSequence().filter { it.isUp && !it.isLoopback && !Regex("^(rmnet|ccmni|pdp|tun|ppp|dummy|v4-|clat).*").matches(it.name) }
            .sortedBy { if (it.name.startsWith("wlan")) 0 else 1 }.flatMap { it.inetAddresses.asSequence() }.filterIsInstance<Inet4Address>().firstOrNull { it.isSiteLocalAddress }?.hostAddress ?: ""
    } catch (_: Exception) { "" }
    fun state(c: Context): JSONObject {
        val s = service; val o = JSONObject().put("running", s != null).put("address", if (s != null) address() else "").put("readOnly", readOnly(c))
        val on = JSONObject(); val pm = JSONObject(); val us = JSONObject()
        for (f in FEATURES) { on.put(f, on(c, f)); pm.put(f, perm(c, f)); us.put(f, s?.user(f) ?: "") }
        val l = JSONArray(); val p = pcs(c); p.keys().forEach { l.put(JSONObject().put("id", it).put("name", p.optString(it))) }
        pm.put("scan", perm(c, "scan"))
        s?.link?.let { (pc, opts) -> o.put("link", JSONObject().put("pc", pc).put("ctl", opts["ctl"] == "1").put("clip", opts["clip"] == "1").put("game", opts["game"] == "1").put("note", opts["note"] == "1")) }
        return o.put("on", on).put("perm", pm).put("using", us).put("pcs", l).put("notes", NoteService.state(c))
    }
    /** Teksty w języku wybranym w programie. */
    fun texts(c: Context): Context { val l = prefs(c).getString("lang", null) ?: return c; val f = Configuration(c.resources.configuration); f.setLocale(Locale.forLanguageTag(l)); return c.createConfigurationContext(f) }
}

class LinkService : Service(), Phone {
    private var server: Server? = null
    private var multi: WifiManager.MulticastLock? = null
    private var wifi: WifiManager.WifiLock? = null
    private var wake: PowerManager.WakeLock? = null
    private var cam: CamSource? = null
    private val users = HashMap<String, MutableList<String>>()

    override fun onBind(i: Intent?): IBinder? = null
    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java); val t = Hub.texts(this)
        nm.createNotificationChannel(NotificationChannel("run", t.getString(R.string.ch_run), NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel("pair", t.getString(R.string.ch_pair), NotificationManager.IMPORTANCE_HIGH))
    }
    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        if (i?.action == STOP) { stopSelf(); return START_NOT_STICKY }
        if (!foreground()) { stopSelf(); return START_NOT_STICKY }
        if (server == null) {
            val w = applicationContext.getSystemService(WifiManager::class.java)
            multi = w?.createMulticastLock("phone-link")?.apply { setReferenceCounted(false); acquire() }
            @Suppress("DEPRECATION")
            wifi = w?.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "phone-link")?.apply { setReferenceCounted(false); acquire() }
            wake = getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "phone-link:on").apply { setReferenceCounted(false) }
            Hub.service = this; NoteService.wake(this)
            val s = Server(this, identity()); server = s
            Thread { try { s.start() } catch (e: Exception) { Log.e("PhoneLink", "start", e); stopSelf() } }.start()
        }
        Hub.changed(); return START_NOT_STICKY
    }
    override fun onDestroy() {
        if (Hub.service === this) Hub.service = null
        server?.let { s -> Thread { s.close() }.start() }; server = null; cam?.close()
        try { multi?.release(); wifi?.release(); wake?.release() } catch (_: RuntimeException) {}
        endPair(); Hub.changed(); super.onDestroy()
    }

    private fun identity(): Identity {
        val f = File(filesDir, "identity.bin")
        try { if (f.exists()) return Identity.load(f.readBytes()) } catch (e: Exception) { Log.w("PhoneLink", "identity", e) }
        return Identity.create().also { f.writeBytes(it.save()) }
    }

    private fun note(): Notification {
        val t = Hub.texts(this); val who = synchronized(users) { users.values.flatten().distinct().joinToString() }
        val open = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getService(this, 2, Intent(this, LinkService::class.java).setAction(STOP), PendingIntent.FLAG_IMMUTABLE)
        return Notification.Builder(this, "run").setSmallIcon(R.drawable.ic_note).setContentTitle(t.getString(R.string.app_name)).setContentText(if (who.isEmpty()) t.getString(R.string.n_on) else t.getString(R.string.n_use, who))
            .setContentIntent(open).setOngoing(true).addAction(Notification.Action.Builder(null, t.getString(R.string.n_stop), stop).build()).build()
    }
    /** Aparat i mikrofon w tle wymagają zgłoszenia ich w usłudze, gdy program jest na ekranie. */
    private fun foreground(): Boolean {
        var type = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
        if (Build.VERSION.SDK_INT >= 30) { if (Hub.on(this, "cam")) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA; if (Hub.on(this, "mic")) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE }
        return try { if (Build.VERSION.SDK_INT >= 29) startForeground(1, note(), type) else startForeground(1, note()); true }
        catch (e: Exception) { Log.w("PhoneLink", "fgs", e); try { if (Build.VERSION.SDK_INT >= 29) startForeground(1, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE) else startForeground(1, note()); true } catch (e: Exception) { Log.e("PhoneLink", "fgs", e); false } }
    }
    fun refresh() { foreground() }
    fun user(f: String) = synchronized(users) { users[f]?.lastOrNull() }
    @Volatile var link: Pair<String, Map<String, String>>? = null
    fun emit(line: String) = server?.emit(line) ?: false

    /* ---- wspólny schowek: Android pozwala go czytać tylko, gdy program jest na ekranie ---- */
    private var lastClip: String? = null; private var clipTime = 0L
    fun sendClip() {
        if (!Hub.on(this, "clip") || link?.second?.get("clip") != "1") return
        val cm = getSystemService(android.content.ClipboardManager::class.java); val d = cm.primaryClipDescription ?: return
        if (d.timestamp == clipTime) return; clipTime = d.timestamp
        if (d.extras?.getBoolean("android.content.extra.IS_SENSITIVE") == true || !(d.hasMimeType("text/*"))) return // haseł nie wysyłamy
        val t = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString() ?: return
        if (t.isEmpty() || t == lastClip || t.length > Server.CLIP / 4) return
        lastClip = t; emit(JSONObject().put("t", "clip").put("s", t).toString())
    }
    override fun clip(text: String) {
        if (text == lastClip) return; lastClip = text
        Handler(Looper.getMainLooper()).post { val cm = getSystemService(android.content.ClipboardManager::class.java); try { cm.setPrimaryClip(android.content.ClipData.newPlainText("Paker", text)); clipTime = cm.primaryClipDescription?.timestamp ?: 0 } catch (e: RuntimeException) { Log.w("PhoneLink", "clip", e) } }
    }
    override fun note(dismiss: String?, mute: String?) { dismiss?.let { NoteService.dismiss(it) }; mute?.let { NoteService.mute(this, it, true) } }
    override fun listening(pc: String?, opts: Map<String, String>) { link = pc?.let { it to opts }; Hub.changed() }

    /* ---- zeskanowane strony czekają na komputer w pamięci podręcznej ---- */
    private val outDir by lazy { File(cacheDir, "strony").apply { deleteRecursively(); mkdirs() } }
    fun addPage(b: ByteArray): String { val id = UUID.randomUUID().toString().replace("-", ""); File(outDir, id).writeBytes(b); return id }
    override fun page(id: String): ByteArray? { if (!Regex("[0-9a-f]{32}").matches(id)) return null; val f = File(outDir, id); return if (f.exists()) f.readBytes().also { f.delete() } else null }

    fun remove(hash: String) { removePc(hash); server?.drop(hash) }

    /* ---- Phone ---- */
    override val id: String by lazy { val p = Hub.prefs(this); p.getString("id", null) ?: UUID.randomUUID().toString().replace("-", "").take(16).also { p.edit().putString("id", it).apply() } }
    override fun name() = Hub.name(this)
    override fun version(): String = packageManager.getPackageInfo(packageName, 0).versionName ?: ""
    override fun info(): Map<String, Any?> {
        wake?.acquire(20_000) // komputer pyta co kilka sekund; gdy przestaje, telefon może znowu spać
        val b = getSystemService(BatteryManager::class.java); val d = Environment.getExternalStorageDirectory()
        return mapOf("name" to name(), "version" to version(), "battery" to b.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY), "charging" to b.isCharging, "free" to d.usableSpace, "total" to d.totalSpace, "readOnly" to Hub.readOnly(this)) + Hub.FEATURES.associateWith { Hub.on(this, it) } + ("ctl" to true) + ("game" to true) + screenSize()
    }
    override fun on(what: String) = Hub.on(this, what)
    override fun dav(): Dav {
        val sd = Hub.texts(this).getString(R.string.sd); val cards = LinkedHashMap<String, File>()
        getExternalFilesDirs(null).drop(1).filterNotNull().forEach { f -> val r = File(f.path.substringBefore("/Android/")); if (r.isDirectory && Environment.getExternalStorageState(f) == Environment.MEDIA_MOUNTED) cards[if (cards.isEmpty()) sd else "$sd ${cards.size + 1}"] = r }
        return Dav(Environment.getExternalStorageDirectory(), cards, Hub.readOnly(this)) { MediaScannerConnection.scanFile(this, arrayOf(it.path), null, null) }
    }
    override fun camera(q: Map<String, String>) = CamSource(this, q["facing"] == "front", q["w"]?.toIntOrNull()?.coerceIn(320, 1920) ?: 1280, q["h"]?.toIntOrNull()?.coerceIn(240, 1080) ?: 720).also { synchronized(users) { cam?.close(); cam = it } }
    override fun cameraSet(q: Map<String, String>) { q["torch"]?.let { t -> synchronized(users) { cam }?.torch(t == "1") } }
    override fun mic() = MicSource()
    override fun speaker() = SpeakerSink()
    /** Rozmiar ekranu telefonu trzymanego poziomo. */
    private fun screenSize(): Map<String, Any?> {
        val p = android.graphics.Point(); @Suppress("DEPRECATION") (getSystemService(WINDOW_SERVICE) as android.view.WindowManager).defaultDisplay.getRealSize(p)
        return mapOf("sw" to maxOf(p.x, p.y), "sh" to minOf(p.x, p.y))
    }
    override fun screen(pc: String, q: Map<String, String>): ScreenSink {
        val w = q["w"]?.toIntOrNull()?.takeIf { it in 160..4096 } ?: throw io.github.jkusa87art.phonelink.core.HttpError(400); val h = q["h"]?.toIntOrNull()?.takeIf { it in 120..4096 } ?: throw io.github.jkusa87art.phonelink.core.HttpError(400)
        val s = ScreenSink(w, h, if (q["c"] == "vp8") "video/x-vnd.on2.vp8" else "video/avc", q["touch"] == "1", ::emit) { s -> ScreenSink.now.compareAndSet(s, null); getSystemService(NotificationManager::class.java).cancel(3); ScreenActivity.changed(); Hub.changed() }
        ScreenSink.now.getAndSet(s)?.close(); ScreenActivity.changed(); Hub.changed() // okno otworzy MainActivity, jeśli jest na wierzchu
        if (!MainActivity.visible && !ScreenActivity.alive) getSystemService(NotificationManager::class.java).notify(3, Notification.Builder(this, "pair").setSmallIcon(R.drawable.ic_note).setContentTitle(Hub.texts(this).getString(R.string.n_screen, pc)).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(this, 4, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)).build())
        return s
    }
    override fun askPair(pc: String, code: String, answer: (Boolean) -> Unit) {
        Hub.pairing = pc to code; Hub.answer = answer; Hub.changed()
        if (!MainActivity.visible) {
            val t = Hub.texts(this).getString(R.string.n_pair, pc)
            getSystemService(NotificationManager::class.java).notify(2, Notification.Builder(this, "pair").setSmallIcon(R.drawable.ic_note).setContentTitle(t).setAutoCancel(true).setCategory(Notification.CATEGORY_CALL)
                .setContentIntent(PendingIntent.getActivity(this, 3, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)).build())
        }
    }
    override fun endPair() { Hub.pairing = null; Hub.answer = null; getSystemService(NotificationManager::class.java).cancel(2); Hub.changed() }
    override fun pcByKey(hash: String): String? = Hub.pcs(this).optString(hash).takeIf { it.isNotEmpty() }
    override fun addPc(pc: String, hash: String) = Hub.editPcs(this) { it.put(hash, pc) }
    override fun removePc(hash: String) = Hub.editPcs(this) { it.remove(hash) }
    override fun using(what: String, pc: String, on: Boolean) {
        synchronized(users) { val l = users.getOrPut(what) { ArrayList() }; if (on) l.add(pc) else l.remove(pc); if (l.isEmpty()) users.remove(what) }
        if (Hub.service === this) getSystemService(NotificationManager::class.java).notify(1, note()); Hub.changed()
    }
    companion object { const val STOP = "io.github.jkusa87art.phonelink.STOP" }
}
