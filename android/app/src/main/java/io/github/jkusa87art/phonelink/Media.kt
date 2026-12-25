package io.github.jkusa87art.phonelink

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CaptureRequest
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.Image
import android.media.ImageReader
import android.media.MediaRecorder
import android.os.Handler
import android.os.HandlerThread
import android.util.Range
import android.util.Size
import android.view.OrientationEventListener
import io.github.jkusa87art.phonelink.core.Frames
import io.github.jkusa87art.phonelink.core.Mic
import io.github.jkusa87art.phonelink.core.Speaker
import java.io.ByteArrayOutputStream
import java.util.ArrayDeque

/** Aparat jako strumień klatek JPEG. Zawsze oddaje najnowszą klatkę, starsze pomija. */
class CamSource(private val c: Context, front: Boolean, w: Int, h: Int) : Frames {
    private val lock = Object()
    private val th = HandlerThread("cam").apply { start() }
    private val hd = Handler(th.looper)
    private val cm = c.getSystemService(CameraManager::class.java)
    private val id: String
    private val size: Size
    private val sensor: Int
    private val isFront: Boolean
    private val flash: Boolean
    private val fps: Range<Int>?
    private var device: CameraDevice? = null
    private var session: CameraCaptureSession? = null
    private var builder: CaptureRequest.Builder? = null
    private val reader: ImageReader
    private var ready: ByteArray? = null
    private val free = ArrayDeque<ByteArray>()
    private var closed = false
    @Volatile private var tilt = 0
    private val turn = object : OrientationEventListener(c) { override fun onOrientationChanged(o: Int) { if (o != ORIENTATION_UNKNOWN) { val d = Math.abs((o - tilt + 540) % 360 - 180); if (d > 60) tilt = (o + 45) / 90 * 90 % 360 } } }

    init {
        val all = cm.cameraIdList.map { it to cm.getCameraCharacteristics(it) }
        if (all.isEmpty()) { th.quitSafely(); throw IllegalStateException("camera") }
        val want = if (front) CameraCharacteristics.LENS_FACING_FRONT else CameraCharacteristics.LENS_FACING_BACK
        val (i, ch) = all.firstOrNull { it.second.get(CameraCharacteristics.LENS_FACING) == want } ?: all[0]
        id = i; isFront = ch.get(CameraCharacteristics.LENS_FACING) == CameraCharacteristics.LENS_FACING_FRONT
        sensor = ch.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90; flash = ch.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        val sizes = ch.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)?.getOutputSizes(ImageFormat.YUV_420_888)?.toList().orEmpty()
        size = sizes.firstOrNull { it.width == w && it.height == h }
            ?: sizes.filter { it.width <= w && it.height <= h }.maxByOrNull { it.width.toLong() * it.height } ?: sizes.minByOrNull { it.width.toLong() * it.height } ?: Size(640, 480)
        val f = ch.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES).orEmpty()
        fps = f.filter { it.upper == 30 && it.lower <= 24 }.maxByOrNull { it.lower } ?: f.filter { it.upper <= 30 }.maxByOrNull { it.upper * 100 + it.lower }
        reader = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 3)
        repeat(3) { free.add(ByteArray(size.width * size.height * 3 / 2)) }
        reader.setOnImageAvailableListener({ r -> try { r.acquireLatestImage()?.use { grab(it) } } catch (_: IllegalStateException) {} }, hd)
        turn.enable(); open()
    }

    @SuppressLint("MissingPermission")
    private fun open() = try {
        cm.openCamera(id, object : CameraDevice.StateCallback() {
            override fun onOpened(d: CameraDevice) { synchronized(lock) { if (closed) { d.close(); return }; device = d }; begin(d) }
            override fun onDisconnected(d: CameraDevice) { d.close(); fail() }
            override fun onError(d: CameraDevice, e: Int) { d.close(); fail() }
        }, hd)
    } catch (_: Exception) { fail() }

    @Suppress("DEPRECATION")
    private fun begin(d: CameraDevice) {
        try {
            val b = d.createCaptureRequest(CameraDevice.TEMPLATE_RECORD); b.addTarget(reader.surface); fps?.let { b.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, it) }
            b.set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO); builder = b
            d.createCaptureSession(listOf(reader.surface), object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(s: CameraCaptureSession) { session = s; try { s.setRepeatingRequest(b.build(), null, hd) } catch (_: Exception) { fail() } }
                override fun onConfigureFailed(s: CameraCaptureSession) = fail()
            }, hd)
        } catch (_: Exception) { fail() }
    }

    fun torch(on: Boolean) = hd.post { val b = builder ?: return@post; if (flash) try { b.set(CaptureRequest.FLASH_MODE, if (on) CaptureRequest.FLASH_MODE_TORCH else CaptureRequest.FLASH_MODE_OFF); session?.setRepeatingRequest(b.build(), null, hd) } catch (_: Exception) {} }

    private val rowU = ByteArray(size.width * 2 + 64); private val rowV = ByteArray(size.width * 2 + 64)
    /** YUV_420_888 → NV21; układ płaszczyzn zależy od telefonu, więc czytamy go z obrazu. */
    private fun grab(m: Image) {
        val o = synchronized(lock) { if (closed) return; free.poll() } ?: return
        val w = size.width; val h = size.height; val y = m.planes[0]; val yb = y.buffer
        for (r in 0 until h) { yb.position(r * y.rowStride); yb.get(o, r * w, w) }
        val u = m.planes[1]; val v = m.planes[2]; val ub = u.buffer; val vb = v.buffer; var p = w * h; val ps = u.pixelStride; val n = (w / 2 - 1) * ps + 1
        for (r in 0 until h / 2) {
            ub.position(r * u.rowStride); ub.get(rowU, 0, minOf(n, ub.remaining())); vb.position(r * v.rowStride); vb.get(rowV, 0, minOf(n, vb.remaining()))
            var k = 0; repeat(w / 2) { o[p++] = rowV[k]; o[p++] = rowU[k]; k += ps }
        }
        synchronized(lock) { ready?.let { free.add(it) }; ready = o; lock.notifyAll() }
    }

    private val jpg = ByteArrayOutputStream(400_000)
    override fun next(): Pair<Int, ByteArray>? {
        val b = synchronized(lock) {
            val end = System.nanoTime() + 8_000_000_000L
            while (ready == null && !closed) { val left = (end - System.nanoTime()) / 1_000_000; if (left <= 0) return null; lock.wait(left) }
            if (closed) return null
            ready!!.also { ready = null }
        }
        jpg.reset(); YuvImage(b, ImageFormat.NV21, size.width, size.height, null).compressToJpeg(Rect(0, 0, size.width, size.height), 80, jpg)
        synchronized(lock) { free.add(b) }
        return ((sensor + if (isFront) -tilt else tilt) + 360) % 360 / 90 to jpg.toByteArray()
    }
    private fun fail() = synchronized(lock) { closed = true; lock.notifyAll() }
    override fun close() {
        fail(); turn.disable()
        hd.post { try { session?.close() } catch (_: Exception) {}; device?.close(); reader.close(); th.quitSafely() }
    }
}

@SuppressLint("MissingPermission")
class MicSource : Mic {
    private val r: AudioRecord
    init {
        val f = AudioFormat.ENCODING_PCM_16BIT; val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, f)
        r = AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO, f, maxOf(min, 7680))
        if (r.state != AudioRecord.STATE_INITIALIZED) { r.release(); throw IllegalStateException("mic") }
        r.startRecording()
        if (r.recordingState != AudioRecord.RECORDSTATE_RECORDING) { r.release(); throw IllegalStateException("mic") }
    }
    override fun read(b: ByteArray): Int = r.read(b, 0, b.size)
    override fun close() { try { r.stop() } catch (_: Exception) {}; r.release() }
    companion object { const val RATE = 48000 }
}

/** Gra bez blokowania: gdy w kolejce jest ponad 150 ms, fragment przepada, żeby dźwięk nie zostawał w tyle za obrazem. */
class SpeakerSink : Speaker {
    private val t: AudioTrack
    private var written = 0L; private var headHigh = 0L; private var last = 0L
    init {
        val f = AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(48000).setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build()
        val min = AudioTrack.getMinBufferSize(48000, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
        t = AudioTrack.Builder().setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            .setAudioFormat(f).setBufferSizeInBytes(maxOf(min * 2, 48000)).setTransferMode(AudioTrack.MODE_STREAM).setPerformanceMode(AudioTrack.PERFORMANCE_MODE_LOW_LATENCY).build()
        val s = ByteArray(48 * 4 * 60); t.write(s, 0, s.size, AudioTrack.WRITE_NON_BLOCKING); written = s.size / 4L // 60 ms zapasu
        t.play()
    }
    override fun play(b: ByteArray, n: Int) {
        val h = t.playbackHeadPosition.toLong() and 0xffffffffL; if (h < last) headHigh += 1L shl 32; last = h
        val ahead = written - (headHigh + h); if (ahead > 48 * 150) return
        val k = t.write(b, 0, n and 3.inv(), AudioTrack.WRITE_NON_BLOCKING); if (k > 0) written += k / 4
    }
    override fun close() { try { t.stop() } catch (_: Exception) {}; t.release() }
}
