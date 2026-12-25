package io.github.jkusa87art.phonelink

import android.app.Activity
import android.graphics.Color
import android.media.MediaCodec
import android.media.MediaFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.Toast
import io.github.jkusa87art.phonelink.core.Screen
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.abs
import kotlin.math.hypot

/** Obraz z komputera: dekoduje klatki wprost na powierzchnię okna. Bez okna klatki przepadają, a po powrocie prosimy o klatkę kluczową. */
class ScreenSink(val w: Int, val h: Int, private val mime: String, val touch: Boolean, private val emit: (String) -> Boolean, private val onEnd: (ScreenSink) -> Unit) : Screen {
    private var surface: Surface? = null
    private var codec: MediaCodec? = null
    private var out: Thread? = null
    private var needKey = true
    private var asked = 0L
    private var pts = 0L
    @Volatile private var closed = false
    @Volatile var shown = 0; private set

    fun event(s: String) = emit(s)
    @Synchronized fun show(s: Surface?) { if (s === surface) return; stop(); surface = s; if (s != null) { asked = 0; askKey() } }
    private fun askKey() { val t = System.nanoTime(); if (asked != 0L && t - asked < 400_000_000L) return; asked = t; emit("{\"t\":\"key\"}") }
    private fun stop() { needKey = true; val c = codec ?: return; codec = null; out?.interrupt(); try { c.stop() } catch (_: IllegalStateException) {}; try { out?.join(500) } catch (_: InterruptedException) { Thread.currentThread().interrupt() }; c.release() }
    private fun start(): MediaCodec {
        val f = MediaFormat.createVideoFormat(mime, w, h); f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, maxOf(1 shl 20, w * h)); f.setInteger(MediaFormat.KEY_PRIORITY, 0)
        if (Build.VERSION.SDK_INT >= 30) f.setInteger(MediaFormat.KEY_LOW_LATENCY, 1)
        val c = MediaCodec.createDecoderByType(mime); try { c.configure(f, surface, null, 0); c.start() } catch (e: RuntimeException) { c.release(); throw e }
        codec = c
        out = Thread({ val i = MediaCodec.BufferInfo(); try { while (codec === c) { val n = c.dequeueOutputBuffer(i, 20_000); if (n >= 0) { c.releaseOutputBuffer(n, true); shown++ } } } catch (_: IllegalStateException) { /* zatrzymany */ } }, "phone-link-screen").apply { isDaemon = true; start() }
        return c
    }
    @Synchronized override fun frame(b: ByteArray, key: Boolean): Boolean {
        if (closed) return false
        if (surface?.isValid != true) return true
        if (needKey && !key) { askKey(); return true }
        try {
            val c = codec ?: start(); val n = c.dequeueInputBuffer(60_000)
            if (n < 0) { needKey = true; askKey(); return true }
            val d = c.getInputBuffer(n)!!; if (d.capacity() < b.size) { c.queueInputBuffer(n, 0, 0, pts, 0); needKey = true; askKey(); return true }
            d.clear(); d.put(b); pts += 16_667; c.queueInputBuffer(n, 0, b.size, pts, if (key) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0); needKey = false
        } catch (e: Exception) { Log.w("PhoneLink", "ekran", e); stop(); askKey() }
        return true
    }
    /** Zamknięcie przez użytkownika na telefonie: komputer dostaje wiadomość od razu, nie dopiero przy następnej klatce. */
    fun end() { emit("{\"t\":\"screen\",\"off\":1}"); close() }
    override fun close() { synchronized(this) { if (closed) return; closed = true; stop(); surface = null }; onEnd(this) }
    companion object { val now = AtomicReference<ScreenSink?>(null) }
}

/** Ekran komputera na całym telefonie. Dotyk steruje myszą: stuknięcie klika, przytrzymanie to prawy przycisk, dwa palce przewijają. */
class ScreenActivity : Activity(), SurfaceHolder.Callback {
    private lateinit var view: SurfaceView
    private var sink: ScreenSink? = null
    private var surface: Surface? = null
    private var backAt = 0L
    private val main = Handler(Looper.getMainLooper())

    companion object {
        @Volatile var alive = false; private set
        @Volatile private var me: ScreenActivity? = null
        fun changed() { me?.let { a -> a.main.post { a.attach() } } }
    }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b); alive = true; me = this
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); if (Build.VERSION.SDK_INT >= 28) window.attributes = window.attributes.apply { layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES }
        val root = FrameLayout(this); root.setBackgroundColor(Color.BLACK); view = SurfaceView(this); root.addView(view, FrameLayout.LayoutParams(-1, -1, Gravity.CENTER)); setContentView(root)
        view.holder.addCallback(this); root.addOnLayoutChangeListener { _, l, t, r, bt, ol, ot, or, ob -> if (r - l != or - ol || bt - t != ob - ot) root.post { fit() } }
        view.setOnTouchListener { _, e -> touch(e) }; attach()
    }
    private val gone = Runnable { if (ScreenSink.now.get() == null) finish() }
    private fun attach() {
        if (isDestroyed) return; main.removeCallbacks(gone); val s = ScreenSink.now.get()
        if (s === sink && s != null) return; sink = s
        if (s == null) { main.postDelayed(gone, 2500); return } // po zerwaniu sieci komputer zaraz wróci
        fit(); surface?.let { s.show(it) }
    }
    private fun fit() {
        val s = sink ?: return; val p = view.parent as View; if (p.width == 0 || p.height == 0) return
        val k = minOf(p.width.toFloat() / s.w, p.height.toFloat() / s.h); val w = Math.round(s.w * k); val h = Math.round(s.h * k); val l = view.layoutParams; if (l.width != w || l.height != h) { l.width = w; l.height = h; view.layoutParams = l }
    }
    override fun surfaceCreated(h: SurfaceHolder) { surface = h.surface; sink?.show(h.surface) }
    override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, he: Int) {}
    override fun surfaceDestroyed(h: SurfaceHolder) { surface = null; sink?.show(null) }
    @Suppress("DEPRECATION")
    override fun onWindowFocusChanged(f: Boolean) { super.onWindowFocusChanged(f); if (f) window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION }
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val t = System.currentTimeMillis(); if (t - backAt > 2500) { backAt = t; Toast.makeText(this, Hub.texts(this).getString(R.string.again), Toast.LENGTH_SHORT).show(); return }
        sink?.let { s -> Thread { s.end() }.start() }; finish()
    }
    override fun onDestroy() { alive = false; if (me === this) me = null; main.removeCallbacksAndMessages(null); if (isFinishing) sink?.let { s -> Thread { s.end() }.start() }; super.onDestroy() }

    /* ---- dotyk ---- */
    private var mode = 0 // 0 nic, 1 czeka, 2 ciągnie, 3 przewija, 4 załatwione
    private var x0 = 0f; private var y0 = 0f; private var px = 0f; private var py = 0f; private var sx = 0f; private var sy = 0f; private var moved = 0f
    private var tapAt = 0L; private var tx = 0f; private var ty = 0f
    private fun send(a: String, x: Float, y: Float) { sink?.event("{\"t\":\"s\",\"a\":\"$a\",\"x\":${(x / view.width).coerceIn(0f, 1f)},\"y\":${(y / view.height).coerceIn(0f, 1f)}}") }
    private val hold = Runnable { if (mode == 1) { mode = 4; view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS); send("r", x0, y0) } }
    private fun touch(e: MotionEvent): Boolean {
        val s = sink ?: return true; if (!s.touch) return true; val slop = ViewConfiguration.get(this).scaledTouchSlop; val d = resources.displayMetrics.density
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> { x0 = e.x; y0 = e.y; mode = 1; if (e.eventTime - tapAt < 350 && hypot(e.x - tx, e.y - ty) < 32 * d) { x0 = tx; y0 = ty }; send("m", x0, y0); main.postDelayed(hold, 550) }
            MotionEvent.ACTION_POINTER_DOWN -> if (mode == 1 && e.pointerCount == 2) { main.removeCallbacks(hold); mode = 3; moved = 0f; sx = 0f; sy = 0f; px = (e.getX(0) + e.getX(1)) / 2; py = (e.getY(0) + e.getY(1)) / 2 }
            MotionEvent.ACTION_MOVE -> if (mode == 1 && hypot(e.x - x0, e.y - y0) > slop) { main.removeCallbacks(hold); mode = 2; send("d", x0, y0); send("m", e.x, e.y) }
                else if (mode == 2) send("m", e.x, e.y)
                else if (mode == 3 && e.pointerCount >= 2) {
                    val x = (e.getX(0) + e.getX(1)) / 2; val y = (e.getY(0) + e.getY(1)) / 2; moved += abs(x - px) + abs(y - py); sx -= (x - px) * 2 / d; sy += (y - py) * 2 / d; px = x; py = y
                    if (moved > slop) { if (abs(sx) > abs(sy)) sy = 0f else sx = 0f; val a = sy.toInt() / 20 * 20; val b = sx.toInt() / 20 * 20; if (a != 0 || b != 0) { sy -= a; sx -= b; s.event("{\"t\":\"s\",\"a\":\"w\",\"x\":$b,\"y\":$a}") } }
                }
            MotionEvent.ACTION_POINTER_UP -> if (mode == 3) { if (moved <= slop) send("r", x0, y0); mode = 4 }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> { main.removeCallbacks(hold); if (mode == 2) send("u", e.x, e.y) else if (mode == 1 && e.actionMasked == MotionEvent.ACTION_UP) { send("c", x0, y0); tapAt = e.eventTime; tx = x0; ty = y0 }; mode = 0 }
        }
        return true
    }
}
