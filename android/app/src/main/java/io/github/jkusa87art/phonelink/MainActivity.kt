package io.github.jkusa87art.phonelink

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/** Okno programu. Interfejs to wspólny kod z folderu shared/ (WebView). */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private var ready = false
    private var waiting: String? = null // funkcja, która czeka na zgodę
    private var startAfter = false
    private var shownCode: String? = null
    private var net: ConnectivityManager.NetworkCallback? = null

    companion object {
        @Volatile var visible = false
        private var goneAt = -60_000L
        private const val HOST = "appassets.androidplatform.net"
        private const val PERM = 1
        private const val NOTIF = 2
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        window.statusBarColor = Color.parseColor("#0B101B"); window.navigationBarColor = Color.parseColor("#0B101B")
        if (applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true) // tylko wersja testowa
        web = WebView(this); web.setBackgroundColor(Color.parseColor("#0B101B"))
        web.settings.javaScriptEnabled = true; web.settings.domStorageEnabled = true; web.settings.allowFileAccess = false; web.settings.allowContentAccess = false
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.webViewClient = object : WebViewClient() {
            /* Gdy systemowi zabraknie pamięci, zamyka proces strony. Bez tej obsługi Android zamykał wtedy cały program, razem z połączeniem z komputerem. */
            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                android.util.Log.w("PhoneLink", "WebView renderer gone, crash=" + detail.didCrash())
                (view.parent as? android.view.ViewGroup)?.removeView(view)
                ready = false; gone = true; if (visible) window.decorView.post { revive() }
                return true
            }
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? = loader.shouldInterceptRequest(r.url)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { if (r.url.host == HOST) return false; open(r.url.toString()); return true }
            override fun onPageFinished(v: WebView, url: String) { ready = true; push() }
        }
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.webChromeClient = object : android.webkit.WebChromeClient() { // podgląd skanera
            override fun onPermissionRequest(r: android.webkit.PermissionRequest) {
                val v = android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE
                if (r.origin.host == HOST && r.resources.contentEquals(arrayOf(v)) && Hub.perm(this@MainActivity, "scan")) r.grant(arrayOf(v)) else r.deny()
            }
        }
        web.addJavascriptInterface(Bridge(), "PakerAndroid")
        val root = FrameLayout(this); root.addView(web, FrameLayout.LayoutParams(-1, -1)); setContentView(PakerEdge.wrap(this, root))
        web.loadUrl("https://$HOST/assets/index.html")
        net = object : ConnectivityManager.NetworkCallback() { override fun onLinkPropertiesChanged(n: Network, l: LinkProperties) = Hub.changed(); override fun onLost(n: Network) = Hub.changed() }
        try { getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(net!!) } catch (_: Exception) { net = null }
    }
    private var gone = false
    /** Okno od nowa: od razu, gdy je widać, a w tle dopiero po powrocie. Usługa działa przez cały czas. */
    private fun revive() {
        if (!gone || isFinishing || isDestroyed) return
        gone = false; val now = android.os.SystemClock.elapsedRealtime(); val again = now - goneAt < 10_000; goneAt = now
        if (again) finish() else recreate() // pada raz za razem: nie kręcimy się w kółko
    }
    override fun onStart() { super.onStart(); visible = true; if (gone) window.decorView.post { revive() }; Hub.listener = { push() }; getSystemService(android.content.ClipboardManager::class.java).addPrimaryClipChangedListener(clipChanged) }
    override fun onResume() {
        super.onResume()
        waiting?.let { if ((it == "drive" || it == "note") && Hub.perm(this, it)) { waiting = null; Hub.setOn(this, it, true) } }
        Hub.service?.refresh(); push()
    }
    override fun onWindowFocusChanged(f: Boolean) { super.onWindowFocusChanged(f); if (f) web.postDelayed({ if (hasWindowFocus()) Hub.service?.sendClip() }, 300) }
    private val clipChanged = android.content.ClipboardManager.OnPrimaryClipChangedListener { if (hasWindowFocus()) Hub.service?.sendClip() }
    private var slides = false
    /** W pilocie do prezentacji przyciski głośności zmieniają slajdy. */
    override fun dispatchKeyEvent(e: android.view.KeyEvent): Boolean {
        val k = when (e.keyCode) { android.view.KeyEvent.KEYCODE_VOLUME_DOWN -> "PageDown"; android.view.KeyEvent.KEYCODE_VOLUME_UP -> "PageUp"; else -> null }
        if (!slides || k == null || Hub.service?.link == null) return super.dispatchKeyEvent(e)
        if (e.action == android.view.KeyEvent.ACTION_DOWN && e.repeatCount == 0) Hub.service?.emit("{\"t\":\"k\",\"k\":\"$k\"}")
        return true
    }
    override fun onStop() { visible = false; Hub.listener = null; getSystemService(android.content.ClipboardManager::class.java).removePrimaryClipChangedListener(clipChanged); super.onStop() }
    override fun onDestroy() { net?.let { try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) } catch (_: Exception) {} }; web.destroy(); super.onDestroy() }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { web.evaluateJavascript("window.PakerPhone&&PakerPhone.back()") { if (it != "true" && !isFinishing) finish() } }

    private fun push() {
        if (visible && !isDestroyed && ScreenSink.now.get() != null && !ScreenActivity.alive) startActivity(Intent(this, ScreenActivity::class.java))
        if (!ready || isDestroyed) return
        web.evaluateJavascript("window.PakerPhone&&PakerPhone.state(${Hub.state(this)})", null)
        val p = Hub.pairing
        if (p?.second != shownCode) { shownCode = p?.second; web.evaluateJavascript("window.PakerPhone&&PakerPhone.code(${if (p == null) "null" else JSONObject().put("pc", p.first).put("code", p.second).toString()})", null) }
    }
    private fun open(u: String) { if (Regex("^(https|mailto):").containsMatchIn(u)) try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) } catch (_: ActivityNotFoundException) {} }
    private fun go(vararg l: Intent) { for (i in l) try { startActivity(i); return } catch (_: Exception) {} }

    private fun start() { startAfter = false; startForegroundService(Intent(this, LinkService::class.java)) }
    private fun ask(f: String) {
        waiting = f
        when (f) {
            "drive" -> if (Build.VERSION.SDK_INT >= 30) go(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName")), Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)) else requestPermissions(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE), PERM)
            "note" -> { val n = NoteService.component(this).flattenToString()
                go(*listOfNotNull(if (Build.VERSION.SDK_INT >= 30) Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, n) else null, Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)).toTypedArray()) }
            "cam", "scan" -> requestPermissions(arrayOf(Manifest.permission.CAMERA), PERM)
            "mic" -> requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), PERM)
        }
    }
    override fun onRequestPermissionsResult(code: Int, p: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(code, p, r)
        if (code == NOTIF) { if (startAfter) start(); return }
        val f = waiting ?: return; waiting = null
        if (f == "scan") { if (Hub.perm(this, f)) { push(); return } } else if (Hub.perm(this, f)) { Hub.setOn(this, f, true); push(); return }
        if (p.isNotEmpty() && !shouldShowRequestPermissionRationale(p[0])) go(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) // odmowa na stałe: zostaje ustawienie systemu
        push()
    }

    /** Most JS → Android (window.PakerAndroid). */
    inner class Bridge {
        /** „Aktualizuj” przy nowej wersji: Menedżer aplikacji Paker instaluje sam; bez niego program otwiera plik z wydania. */
        @JavascriptInterface fun openManager(): Boolean {
            val p = "io.github.jkusa87art.pakermenedzer"; val i = packageManager.getLaunchIntentForPackage(p) ?: packageManager.getLeanbackLaunchIntentForPackage(p) ?: return false
            runOnUiThread { try { startActivity(i) } catch (e: android.content.ActivityNotFoundException) { } }; return true
        }
        @JavascriptInterface fun state(): String = Hub.state(this@MainActivity).toString()
        @JavascriptInterface fun version(): String = packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        @JavascriptInterface fun openUrl(u: String) { runOnUiThread { open(u) } }
        @JavascriptInterface fun setLang(l: String) { Hub.prefs(this@MainActivity).edit().putString("lang", l).apply(); runOnUiThread { Hub.service?.refresh() } }
        /** Zdarzenie do komputera (ruch palca, klawisz, kod). Bez przełączania wątku, żeby nie było opóźnienia. */
        @JavascriptInterface fun ev(line: String): Boolean = line.length < 600_000 && !line.contains('\n') && Hub.service?.emit(line) == true
        /** Strona dokumentu (JPEG w base64) → identyfikator, pod którym odbierze ją komputer. */
        @JavascriptInterface fun page(b64: String): String = try { Hub.service?.addPage(android.util.Base64.decode(b64, android.util.Base64.DEFAULT)) ?: "" } catch (_: Exception) { "" }
        @JavascriptInterface fun buzz() { try { @Suppress("DEPRECATION") (getSystemService(VIBRATOR_SERVICE) as android.os.Vibrator).vibrate(android.os.VibrationEffect.createOneShot(40, android.os.VibrationEffect.DEFAULT_AMPLITUDE)) } catch (_: Exception) {} }
        @JavascriptInterface fun cmd(name: String, arg: String) { runOnUiThread { if (!isDestroyed) run(name, arg) } }
        private fun run(name: String, arg: String) {
            val c = this@MainActivity
            when (name) {
                "start" -> if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !startAfter) { startAfter = true; requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), NOTIF) } else start()
                "stop" -> stopService(Intent(c, LinkService::class.java))
                "feature" -> { val (f, v) = arg.split(':'); if (f in Hub.FEATURES) Hub.setOn(c, f, v == "1") }
                "ask" -> if (arg in Hub.FEATURES || arg == "scan") ask(arg)
                "tab" -> { slides = arg == "pilot"; requestedOrientation = if (arg == "game") android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED; val on = arg in setOf("pad", "keys", "pilot", "scan", "game"); if (on) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
                "readOnly" -> { Hub.prefs(c).edit().putBoolean("readOnly", arg == "1").apply(); push() }
                "noteCodes" -> { Hub.prefs(c).edit().putBoolean("note-codes", arg == "1").apply(); push() }
                "noteApp" -> NoteService.mute(c, arg.substring(2), arg.startsWith("0"))
                "appInfo" -> { waiting = "note"; go(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
                "removePc" -> { val s = Hub.service; if (s != null) s.remove(arg) else Hub.editPcs(c) { it.remove(arg) } }
                "pair" -> { val a = Hub.answer; Hub.pairing = null; Hub.answer = null; shownCode = null; if (a != null) Thread { a(arg == "1") }.start() }
                "developer" -> go(Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS), Intent(Settings.ACTION_DEVICE_INFO_SETTINGS), Intent(Settings.ACTION_SETTINGS))
            }
        }
    }
}
