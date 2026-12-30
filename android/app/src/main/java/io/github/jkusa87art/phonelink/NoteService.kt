package io.github.jkusa87art.phonelink

import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.pm.ApplicationInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.provider.Telephony
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Base64
import android.util.Log
import io.github.jkusa87art.phonelink.core.Identity
import io.github.jkusa87art.phonelink.core.Notes
import io.github.jkusa87art.phonelink.core.hex
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/** Powiadomienia telefonu dla sparowanego komputera. Nic nie zapisuje; wychodzą tylko nowe i tylko wtedy, gdy komputer o nie prosi. */
class NoteService : NotificationListenerService() {
    private val sent = object : LinkedHashMap<String, Pair<String, String>>() { override fun removeEldestEntry(e: MutableMap.MutableEntry<String, Pair<String, String>>) = size > 200 } // skrót klucza → klucz, ostatnia treść

    override fun onListenerConnected() { now = this; try { activeNotifications?.forEach { if (worth(it)) seen(this, it.packageName, label(it)) } } catch (e: RuntimeException) { Log.w("PhoneLink", "note", e) }; Hub.changed() }
    override fun onListenerDisconnected() { if (now === this) now = null; Hub.changed() }
    override fun onDestroy() { if (now === this) now = null; super.onDestroy() }

    private fun worth(n: StatusBarNotification): Boolean {
        val x = n.notification
        return n.packageName != packageName && !n.isOngoing && x.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_FOREGROUND_SERVICE) == 0 && x.visibility != Notification.VISIBILITY_SECRET && x.extras.getInt(Notification.EXTRA_PROGRESS_MAX, 0) <= 0 && x.category != Notification.CATEGORY_TRANSPORT
    }
    override fun onNotificationPosted(n: StatusBarNotification, r: RankingMap) {
        try { post(n, r) } catch (e: RuntimeException) { Log.w("PhoneLink", "note", e) } // cudze powiadomienie bywa uszkodzone
    }
    private fun post(n: StatusBarNotification, r: RankingMap) {
        if (!worth(n)) return
        val name = label(n); seen(this, n.packageName, name)
        val s = Hub.service ?: return
        if (!Hub.on(this, "note") || s.link?.second?.get("note") != "1" || muted(this, n.packageName)) return
        val k = Ranking(); if (r.getRanking(n.key, k) && (k.importance < NotificationManager.IMPORTANCE_DEFAULT || !k.matchesInterruptionFilter())) return // ciche i „Nie przeszkadzać”
        val e = n.notification.extras
        fun t(key: String) = e.getCharSequence(key)?.toString()?.trim().orEmpty()
        val title = t(Notification.EXTRA_TITLE); val text = t(Notification.EXTRA_TEXT).ifEmpty { t(Notification.EXTRA_BIG_TEXT) }
        if (title.isEmpty() && text.isEmpty()) return
        val id = hex(Identity.sha256(n.key.toByteArray())).take(24); val body = "$title\n$text"
        synchronized(sent) { if (sent[id]?.second == body) return; sent.remove(id); sent[id] = n.key to body }
        val o = JSONObject().put("t", "note").put("k", id).put("p", n.packageName).put("app", name.take(60))
        val sms = n.packageName == Telephony.Sms.getDefaultSmsPackage(this)
        if (!codes(this)) {
            if (Notes.bank(n.packageName, name)) { emit(s, o.put("hid", 1), n); return }
            if (Notes.secret("$body\n${t(Notification.EXTRA_BIG_TEXT)}\n${t(Notification.EXTRA_SUB_TEXT)}", sms)) { if (!Notes.secret("kod $title", true)) o.put("h", title.take(160)); emit(s, o.put("hid", 1), n); return }
        }
        emit(s, o.put("h", title.take(160)).put("s", text.take(1000)), n)
    }
    private fun emit(s: LinkService, o: JSONObject, n: StatusBarNotification) { icon(n)?.let { o.put("i", it) }; s.emit(o.toString()) }
    override fun onNotificationRemoved(n: StatusBarNotification) {
        val id = hex(Identity.sha256(n.key.toByteArray())).take(24)
        if (synchronized(sent) { sent.remove(id) } != null) Hub.service?.emit(JSONObject().put("t", "noteoff").put("k", id).toString())
    }
    private fun dismiss(id: String) { val key = synchronized(sent) { sent[id]?.first } ?: return; try { cancelNotification(key) } catch (e: RuntimeException) { Log.w("PhoneLink", "note", e) } }

    private fun app(n: StatusBarNotification): ApplicationInfo? = try { packageManager.getApplicationInfo(n.packageName, 0) } catch (_: Exception) {
        @Suppress("DEPRECATION") (n.notification.extras.getParcelable<ApplicationInfo>("android.appInfo"))
    }
    private fun label(n: StatusBarNotification) = try { app(n)?.loadLabel(packageManager)?.toString()?.takeIf { it.isNotBlank() } } catch (_: RuntimeException) { null } ?: n.packageName
    private val icons = HashMap<String, String?>()
    private fun icon(n: StatusBarNotification): String? = icons.getOrPut(n.packageName) {
        try {
            val d = app(n)?.loadIcon(packageManager) ?: return@getOrPut null
            val b = Bitmap.createBitmap(72, 72, Bitmap.Config.ARGB_8888); d.setBounds(0, 0, 72, 72); d.draw(Canvas(b))
            val o = ByteArrayOutputStream(); b.compress(Bitmap.CompressFormat.PNG, 100, o); Base64.encodeToString(o.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) { null }
    }

    companion object {
        @Volatile private var now: NoteService? = null
        fun component(c: Context) = ComponentName(c, NoteService::class.java)
        fun allowed(c: Context): Boolean = if (Build.VERSION.SDK_INT >= 27) c.getSystemService(NotificationManager::class.java).isNotificationListenerAccessGranted(component(c))
            else android.provider.Settings.Secure.getString(c.contentResolver, "enabled_notification_listeners").orEmpty().split(':').any { ComponentName.unflattenFromString(it) == component(c) }
        /** Po aktualizacji programu Android potrafi nie podłączyć usługi sam. */
        fun wake(c: Context) { if (now == null && allowed(c)) try { requestRebind(component(c)) } catch (e: RuntimeException) { Log.w("PhoneLink", "note", e) } }
        fun dismiss(id: String) { now?.dismiss(id) }
        fun codes(c: Context) = Hub.prefs(c).getBoolean("note-codes", false)
        private fun read(c: Context, k: String) = try { JSONObject(Hub.prefs(c).getString(k, "{}")!!) } catch (_: Exception) { JSONObject() }
        fun muted(c: Context, pkg: String) = read(c, "note-mute").has(pkg)
        @Synchronized fun mute(c: Context, pkg: String, v: Boolean) {
            if (!read(c, "note-apps").has(pkg)) return
            val o = read(c, "note-mute"); if (v) o.put(pkg, 1) else o.remove(pkg); Hub.prefs(c).edit().putString("note-mute", o.toString()).apply(); Hub.changed()
        }
        /** Lista do wyboru aplikacji: te, które coś już wyświetliły. Zapisana jest nazwa, nigdy treść. */
        @Synchronized private fun seen(c: Context, pkg: String, name: String) {
            val o = read(c, "note-apps"); if (o.optString(pkg) == name) return
            o.put(pkg, name); Hub.prefs(c).edit().putString("note-apps", o.toString()).apply(); Hub.changed()
        }
        fun state(c: Context): JSONObject {
            val a = read(c, "note-apps"); val m = read(c, "note-mute"); val l = ArrayList<JSONObject>()
            a.keys().forEach { l.add(JSONObject().put("p", it).put("n", a.optString(it)).put("on", !m.has(it))) }
            return JSONObject().put("codes", codes(c)).put("sys", Build.VERSION.SDK_INT >= 35 /* od Androida 15 kody jednorazowe ukrywa sam system */).put("apps", JSONArray(l.sortedBy { it.optString("n").lowercase() }))
        }
    }
}
