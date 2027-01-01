package com.music.bitchord

import android.content.ComponentName
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.music.bitchord.data.YtMusicRepository
import com.music.bitchord.data.lyrics.LyricsRepository
import com.music.bitchord.data.model.SearchFilter
import com.music.bitchord.data.model.SearchResult
import com.music.bitchord.data.model.Song
import com.music.bitchord.data.settings.AppSettings
import com.music.bitchord.playback.PlaybackService
import com.music.bitchord.playback.playSongs
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/**
 * Eva Music's bridge between the HTML front end and the native engine.
 *
 * The page calls window.EvaNative.request(id, method, argsJson) for data (search, home,
 * lyrics) and EvaNative.play/pause/resume/seek for playback. Answers come back through
 * window.__evaResolve / __evaReject, and playback state is pushed with window.__evaState.
 * Audio itself is played by the original playback service, so full-length streams,
 * the notification and lock-screen controls all come from the engine.
 */
/** Lets the notification / lock screen / headset skip buttons reach the page's own queue. */
object EvaBridge {
    @Volatile var onNext: (() -> Unit)? = null
    @Volatile var onPrev: (() -> Unit)? = null
    @Volatile var onLike: (() -> Unit)? = null
}

class EvaEngine(private val activity: android.app.Activity, private val web: WebView) {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val main = Handler(Looper.getMainLooper())
    private var future: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null
    private var pending: Song? = null

    // The page's id for the song it asked for, and the id the player currently uses for it.
    // A version swap (e.g. "Full track") changes the player's id; the page must keep seeing its own.
    private var pageId: String? = null
    private var nativeId: String? = null
    private var nativeSeen = false

    private val ticker = object : Runnable {
        override fun run() {
            pushState()
            if (controller?.isPlaying == true) main.postDelayed(this, 500)
        }
    }

    private val listener = object : Player.Listener {
        override fun onIsPlayingChanged(isPlaying: Boolean) {
            pushState()
            main.removeCallbacks(ticker)
            if (isPlaying) main.postDelayed(ticker, 500)
        }
        override fun onPlaybackStateChanged(playbackState: Int) = pushState()
        override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) = pushState()
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) = pushState()
        override fun onPlayerError(error: PlaybackException) = pushState(error = error.message ?: "Playback error")
    }

    init {
        // Eva has its own queue and autoplay logic in the page; the engine plays one track at a time.
        AppSettings.setAutoplay(false)
        EvaBridge.onNext = { main.post { web.evaluateJavascript("(window.evaCmd&&evaCmd('next'))", null) } }
        EvaBridge.onPrev = { main.post { web.evaluateJavascript("(window.evaCmd&&evaCmd('prev'))", null) } }
        EvaBridge.onLike = { main.post { web.evaluateJavascript("(window.evaCmd&&evaCmd('like'))", null) } }
        main.post {
            val token = SessionToken(activity, ComponentName(activity, PlaybackService::class.java))
            val f = MediaController.Builder(activity, token).buildAsync()
            future = f
            f.addListener({
                controller = runCatching { f.get() }.getOrNull()
                controller?.addListener(listener)
                pending?.let { s -> pending = null; startPlayback(s) }
                pushState()
            }, ContextCompat.getMainExecutor(activity))
        }
    }

    fun release() {
        EvaBridge.onNext = null
        EvaBridge.onPrev = null
        EvaBridge.onLike = null
        stopListen()
        runCatching { stopRec() }
        stopTake()
        main.removeCallbacks(ticker)
        controller?.removeListener(listener)
        future?.let { MediaController.releaseFuture(it) }
        controller = null
        scope.cancel()
    }


    // ---------- in-app updates ----------

    private val apkFile get() = java.io.File(activity.cacheDir, "updates/EvaMusic.apk")

    /** Which build is installed, so the page can tell whether a newer one exists. */
    @JavascriptInterface
    fun appInfo(): String {
        val pi = activity.packageManager.getPackageInfo(activity.packageName, 0)
        val code = if (android.os.Build.VERSION.SDK_INT >= 28) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
        return JSONObject()
            .put("build", code - 1000)
            .put("version", pi.versionName ?: "")
            .put("arm64", android.os.Build.SUPPORTED_ABIS.contains("arm64-v8a"))
            .toString()
    }

    private fun updateState(json: JSONObject) =
        main.post { web.evaluateJavascript("(window.__evaUpdate&&__evaUpdate($json))", null) }

    /** Downloads a release APK from this app's own GitHub releases and hands it to the installer. */
    @JavascriptInterface
    fun installUpdate(url: String) {
        if (!url.startsWith("https://github.com/santhoshff/Clone-2/releases/download/")) {
            updateState(JSONObject().put("state", "error").put("msg", "Unexpected update address"))
            return
        }
        scope.launch(Dispatchers.IO) {
            try {
                val out = apkFile.also { it.parentFile?.mkdirs(); it.delete() }
                val c = java.net.URL(url).openConnection() as java.net.HttpURLConnection
                c.connectTimeout = 15000; c.readTimeout = 30000; c.instanceFollowRedirects = true
                if (c.responseCode !in 200..299) error("Download failed (${c.responseCode})")
                val total = c.contentLengthLong
                var done = 0L; var lastPct = -1
                c.inputStream.use { inp -> out.outputStream().use { o ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = inp.read(buf); if (n < 0) break
                        o.write(buf, 0, n); done += n
                        val pct = if (total > 0) (done * 100 / total).toInt() else -1
                        if (pct != lastPct) { lastPct = pct; updateState(JSONObject().put("state", "downloading").put("pct", pct)) }
                    }
                } }
                updateState(JSONObject().put("state", "ready"))
                main.post { launchInstaller() }
            } catch (e: Throwable) {
                updateState(JSONObject().put("state", "error").put("msg", e.message ?: "Download failed"))
            }
        }
    }

    @JavascriptInterface
    fun installDownloaded() { main.post { launchInstaller() } }

    private fun launchInstaller() {
        val f = apkFile
        if (!f.exists()) { updateState(JSONObject().put("state", "error").put("msg", "Update file is missing. Download it again.")); return }
        if (android.os.Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
            updateState(JSONObject().put("state", "perm"))
            activity.startActivity(android.content.Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                android.net.Uri.parse("package:" + activity.packageName)))
            return
        }
        val uri = androidx.core.content.FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", f)
        activity.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION or android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    // ---------- playlist import ----------

    private suspend fun spotify(url: String): JSONObject {
        val id = com.music.bitchord.data.spotify.SpotifyImporter.extractPlaylistId(url)
            ?: error("That doesn't look like a Spotify playlist link")
        val (title, tracks) = com.music.bitchord.data.spotify.SpotifyImporter.fetchPlaylistTracks(id)
        val arr = JSONArray()
        tracks.forEach { arr.put(JSONObject().put("title", it.title).put("artist", it.artist)) }
        return JSONObject().put("name", title).put("tracks", arr)
    }

    private suspend fun ytPlaylist(list: String): JSONObject {
        val id = list.removePrefix("VL")
        val songs = YtMusicRepository.allSongs("VL$id").getOrThrow()
        val arr = JSONArray()
        songs.distinctBy { it.videoId }.forEach { arr.put(track(it)) }
        return JSONObject().put("name", "YouTube playlist").put("songs", arr)
    }

    // ---------- sleep timer, vocal level, share, notifications ----------

    /** minutes > 0 starts a timer, -1 stops after this song, 0 cancels. */
    @JavascriptInterface
    fun sleep(minutes: Int) {
        main.post {
            when {
                minutes > 0 -> com.music.bitchord.playback.SleepTimer.start(minutes)
                minutes < 0 -> com.music.bitchord.playback.SleepTimer.startAfterTrack()
                else -> com.music.bitchord.playback.SleepTimer.cancel()
            }
            runCatching { com.music.bitchord.widget.MediaWidget.refresh(activity) }
        }
    }

    /** Minutes left (0 when off, -1 when waiting for the song to end). */
    @JavascriptInterface
    fun sleepLeft(): Int {
        val st = com.music.bitchord.playback.SleepTimer
        if (st.afterTrack.value) return -1
        return ((st.remainingMs() ?: 0L) / 60000L).toInt() + if ((st.remainingMs() ?: 0L) > 0) 1 else 0
    }

    /** Lead vocal level: 1 = full, 0 = off. */
    @JavascriptInterface
    fun setVocal(level: Float) { AppSettings.setSingLevel(1f - level.coerceIn(0f, 1f)) }

    @JavascriptInterface
    fun share(text: String) {
        main.post {
            val i = android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain")
                .putExtra(android.content.Intent.EXTRA_TEXT, text)
            activity.startActivity(android.content.Intent.createChooser(i, "Share").addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    @JavascriptInterface
    fun notify(title: String, text: String) {
        val nm = activity.getSystemService(android.content.Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        if (android.os.Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(android.app.NotificationChannel("eva_new", "New releases", android.app.NotificationManager.IMPORTANCE_DEFAULT))
        val open = android.app.PendingIntent.getActivity(activity, 78, android.content.Intent(activity, EvaWebActivity::class.java),
            android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_IMMUTABLE)
        val n = androidx.core.app.NotificationCompat.Builder(activity, "eva_new").setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title).setContentText(text).setContentIntent(open).setAutoCancel(true).build()
        runCatching { nm.notify((System.currentTimeMillis() % 100000).toInt(), n) }
    }

    /** Car mode: open by itself when the phone joins a car's Bluetooth. */
    @JavascriptInterface
    fun carAuto(on: Boolean) {
        activity.getSharedPreferences("eva", android.content.Context.MODE_PRIVATE).edit().putBoolean("car_auto", on).apply()
        if (on && android.os.Build.VERSION.SDK_INT >= 31)
            main.post { activity.requestPermissions(arrayOf(android.Manifest.permission.BLUETOOTH_CONNECT), 902) }
    }

    @JavascriptInterface
    fun carAutoOn(): Boolean = activity.getSharedPreferences("eva", android.content.Context.MODE_PRIVATE).getBoolean("car_auto", false)

    // ---------- voice: hum / sing / say ----------

    private var recognizer: android.speech.SpeechRecognizer? = null

    private fun voice(kind: String, text: String) {
        web.post { web.evaluateJavascript("window.__evaVoice&&window.__evaVoice(${JSONObject.quote(kind)},${JSONObject.quote(text)})", null) }
    }

    @JavascriptInterface
    fun listen(lang: String) {
        main.post {
            if (activity.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                activity.requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), 901)
                voice("perm", ""); return@post
            }
            if (!android.speech.SpeechRecognizer.isRecognitionAvailable(activity)) { fallbackSpeech(lang); return@post }
            stopListen()
            val r = android.speech.SpeechRecognizer.createSpeechRecognizer(activity)
            recognizer = r
            r.setRecognitionListener(object : android.speech.RecognitionListener {
                override fun onReadyForSpeech(p: Bundle?) { voice("ready", "") }
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(v: Float) { web.post { web.evaluateJavascript("window.__evaLevel&&window.__evaLevel($v)", null) } }
                override fun onBufferReceived(b: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onError(e: Int) {
                    when (e) {
                        android.speech.SpeechRecognizer.ERROR_NO_MATCH, android.speech.SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                            voice("error", "I didn't catch anything. Try again closer to the phone.")
                        android.speech.SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> voice("perm", "")
                        else -> fallbackSpeech(lang)
                    }
                }
                override fun onResults(b: Bundle?) { voice("final", b?.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()) }
                override fun onPartialResults(b: Bundle?) { voice("partial", b?.getStringArrayList(android.speech.SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()) }
                override fun onEvent(t: Int, p: Bundle?) {}
            })
            r.startListening(android.content.Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, lang)
                .putExtra(android.speech.RecognizerIntent.EXTRA_PARTIAL_RESULTS, true))
        }
    }

    /** Google's own voice dialog, used when the in-app recogniser is missing or fails. */
    private fun fallbackSpeech(lang: String) {
        val act = activity as? EvaWebActivity
        if (act == null) { voice("error", "Voice input isn't available on this phone"); return }
        act.askSpeech(lang) { text -> voice("final", text.orEmpty()) }
    }

    @JavascriptInterface
    fun stopListen() { main.post { recognizer?.let { runCatching { it.destroy() } }; recognizer = null } }

    fun openCar() { web.post { web.evaluateJavascript("window.evaX&&evaX.car()", null) } }


    // ---------- downloads: saved into a folder the user picks ----------

    private val prefs get() = activity.getSharedPreferences("eva", android.content.Context.MODE_PRIVATE)
    private var dlWatch: kotlinx.coroutines.Job? = null
    private var dlPending: Song? = null

    /** JSON {"uri","name"} of the chosen folder, or "" if none yet. */
    @JavascriptInterface
    fun downloadFolder(): String {
        val u = prefs.getString("dl_tree", null) ?: return ""
        val ok = activity.contentResolver.persistedUriPermissions.any { it.uri.toString() == u && it.isWritePermission }
        if (!ok) return ""
        val name = runCatching {
            val t = android.net.Uri.parse(u)
            val doc = android.provider.DocumentsContract.buildDocumentUriUsingTree(t, android.provider.DocumentsContract.getTreeDocumentId(t))
            activity.contentResolver.query(doc, arrayOf(android.provider.DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        }.getOrNull() ?: android.net.Uri.parse(u).lastPathSegment?.substringAfterLast(':') ?: "Selected folder"
        return JSONObject().put("uri", u).put("name", name).toString()
    }

    @JavascriptInterface
    fun pickDownloadFolder() {
        main.post { (activity as? EvaWebActivity)?.pickFolder { uri -> onFolderPicked(uri) } }
    }

    private fun onFolderPicked(uri: android.net.Uri?) {
        if (uri == null) { jsCall("window.__evaFolder&&window.__evaFolder('')"); return }
        runCatching {
            activity.contentResolver.takePersistableUriPermission(uri,
                android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION or android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        }
        prefs.edit().putString("dl_tree", uri.toString()).apply()
        jsCall("window.__evaFolder&&window.__evaFolder(${JSONObject.quote(JSONObject(downloadFolder().ifBlank { "{}" }).optString("name"))})")
        reconcileDownloads()
    }

    @JavascriptInterface
    fun wifiOnly(): Boolean = prefs.getBoolean("dl_wifionly", true)

    @JavascriptInterface
    fun setWifiOnly(on: Boolean) { prefs.edit().putBoolean("dl_wifionly", on).apply(); AppSettings.wifiOnlyDownloads.value = on }

    /** Start downloading one song; the finished file is copied into the chosen folder. */
    @JavascriptInterface
    fun download(json: String) {
        val a = JSONObject(json)
        val song = Song(
            videoId = a.getString("id"),
            title = a.optString("title"),
            artist = a.optString("artist"),
            thumbnailUrl = a.optString("cover").ifBlank { null },
            durationText = fmtDuration(a.optInt("dur", 0)),
            albumName = a.optString("album").ifBlank { null },
        )
        main.post {
            if (downloadFolder().isBlank()) { jsCall("window.__evaDl&&window.__evaDl(${JSONObject.quote(song.videoId)},'nofolder',0,'')"); return@post }
            val want = JSONObject(prefs.getString("dl_want", "{}") ?: "{}")
            want.put(song.videoId, JSONObject().put("title", song.title).put("artist", song.artist))
            prefs.edit().putString("dl_want", want.toString()).apply()
            AppSettings.wifiOnlyDownloads.value = wifiOnly()
            com.music.bitchord.download.Downloads.enqueue(activity.applicationContext, song)
            startDownloadWatch()
        }
    }

    /** Ids of songs already exported to the folder, so each is copied once. */
    private fun exported(): MutableSet<String> = prefs.getStringSet("dl_done", emptySet())!!.toMutableSet()

    @JavascriptInterface
    fun downloadedIds(): String = JSONArray(exported().toList()).toString()


    /** Live truth for the page: {"id":{"st":"queued|running|failed","f":0.4,"m":"reason"}} for every download in flight or failed. */
    @JavascriptInterface
    fun downloadStates(): String {
        val o = JSONObject()
        for ((id, st) in com.music.bitchord.download.Downloads.active.value) {
            val e = JSONObject()
            when (st) {
                is com.music.bitchord.download.DownloadState.Queued -> e.put("st", "queued")
                is com.music.bitchord.download.DownloadState.Running -> e.put("st", "running").put("f", st.fraction.toDouble())
                is com.music.bitchord.download.DownloadState.Failed -> e.put("st", "failed").put("m", st.reason)
            }
            if (e.length() > 0) o.put(id, e)
        }
        return o.toString()
    }

    private fun startDownloadWatch() {
        if (dlWatch?.isActive == true) return
        dlWatch = scope.launch {
            kotlinx.coroutines.flow.combine(
                com.music.bitchord.download.Downloads.active,
                com.music.bitchord.download.Downloads.saved,
            ) { act, saved -> act to saved }.collect { (act, saved) ->
                val want = JSONObject(prefs.getString("dl_want", "{}") ?: "{}")
                val ids = want.keys().asSequence().toList()
                for (id in ids) {
                    when (val st = act[id]) {
                        is com.music.bitchord.download.DownloadState.Running -> jsCall("window.__evaDl&&window.__evaDl(${JSONObject.quote(id)},'running',${st.fraction},'')")
                        is com.music.bitchord.download.DownloadState.Queued -> jsCall("window.__evaDl&&window.__evaDl(${JSONObject.quote(id)},'queued',0,'')")
                        is com.music.bitchord.download.DownloadState.Failed -> {
                            want.remove(id); prefs.edit().putString("dl_want", want.toString()).apply()
                            jsCall("window.__evaDl&&window.__evaDl(${JSONObject.quote(id)},'failed',0,${JSONObject.quote(st.reason)})")
                        }
                        else -> if (saved.containsKey(id)) exportOne(id, want)
                    }
                }
            }
        }
    }

    private fun reconcileDownloads() { startDownloadWatch() }

    private suspend fun exportOne(id: String, want: JSONObject) {
        val meta = want.optJSONObject(id) ?: return
        val treeStr = prefs.getString("dl_tree", null) ?: return
        val tree = android.net.Uri.parse(treeStr)
        val src = com.music.bitchord.download.Downloads.savedUri(activity.applicationContext, id) ?: return
        try {
            val res = activity.contentResolver
            val srcName = src.lastPathSegment.orEmpty().lowercase()
            val ext = listOf("m4a", "flac", "opus", "webm", "mp3", "ogg", "wav").firstOrNull { srcName.endsWith(".$it") }
                ?: com.music.bitchord.download.Downloads.savedFormat(id)?.lowercase()?.takeIf { it in listOf("m4a", "flac", "opus", "webm", "mp3", "ogg") } ?: "m4a"
            val mime = when (ext) { "m4a" -> "audio/mp4"; "flac" -> "audio/flac"; "opus", "ogg" -> "audio/ogg"; "webm" -> "audio/webm"; "mp3" -> "audio/mpeg"; else -> "audio/*" }
            val clean = { t: String -> t.replace(Regex("[\\\\/:*?\"<>|\\n\\r]"), " ").replace(Regex("\\s+"), " ").trim() }
            val name = clean("${meta.optString("title")} - ${meta.optString("artist")}").take(120).ifBlank { id } + "." + ext
            val parent = android.provider.DocumentsContract.buildDocumentUriUsingTree(tree, android.provider.DocumentsContract.getTreeDocumentId(tree))
            val out = android.provider.DocumentsContract.createDocument(res, parent, mime, name)
                ?: error("Could not create the file in your folder")
            res.openInputStream(src).use { input ->
                res.openOutputStream(out, "w").use { os ->
                    if (input == null || os == null) error("Could not open the file")
                    input.copyTo(os)
                }
            }
            val done = exported().also { it.add(id) }
            want.remove(id)
            prefs.edit().putStringSet("dl_done", done).putString("dl_want", want.toString()).apply()
            jsCall("window.__evaDl&&window.__evaDl(${JSONObject.quote(id)},'done',1,${JSONObject.quote(name)})")
        } catch (e: Exception) {
            want.remove(id); prefs.edit().putString("dl_want", want.toString()).apply()
            jsCall("window.__evaDl&&window.__evaDl(${JSONObject.quote(id)},'failed',0,${JSONObject.quote(e.message ?: "Could not save")})")
        }
    }

    private fun jsCall(js: String) { web.post { web.evaluateJavascript(js, null) } }


    // ---------- sing along and record ----------

    private var rec: android.media.MediaRecorder? = null
    private var recFile: java.io.File? = null
    private var recStart = 0L
    private var takePlayer: android.media.MediaPlayer? = null

    private fun takesDir() = java.io.File(activity.filesDir, "takes").apply { mkdirs() }
    private fun takeFile(name: String) = java.io.File(takesDir(), java.io.File(name).name)

    @JavascriptInterface
    fun micOk(): Boolean =
        activity.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED

    @JavascriptInterface
    fun askMic() { main.post { activity.requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), 902) } }

    /** Starts recording the voice. Returns "ok", "perm", or a short error message. */
    @JavascriptInterface
    fun startRec(): String {
        if (!micOk()) return "perm"
        stopRec()
        stopListen()
        return try {
            val f = java.io.File(takesDir(), "take_" + System.currentTimeMillis() + ".m4a")
            @Suppress("DEPRECATION")
            val r = if (android.os.Build.VERSION.SDK_INT >= 31) android.media.MediaRecorder(activity) else android.media.MediaRecorder()
            r.setAudioSource(android.media.MediaRecorder.AudioSource.VOICE_COMMUNICATION)
            r.setOutputFormat(android.media.MediaRecorder.OutputFormat.MPEG_4)
            r.setAudioEncoder(android.media.MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(128000)
            r.setAudioSamplingRate(44100)
            r.setOutputFile(f.absolutePath)
            r.prepare(); r.start()
            rec = r; recFile = f; recStart = android.os.SystemClock.elapsedRealtime()
            "ok"
        } catch (e: Exception) {
            rec?.release(); rec = null; recFile = null
            "Could not start the microphone. Another app may be using it."
        }
    }

    /** Stops recording. Returns {"file","ms"} or "" if nothing was recorded. */
    @JavascriptInterface
    fun stopRec(): String {
        val r = rec ?: return ""
        val f = recFile
        rec = null; recFile = null
        val ms = android.os.SystemClock.elapsedRealtime() - recStart
        return try {
            r.stop(); r.release()
            if (f == null) "" else JSONObject().put("file", f.name).put("ms", ms).toString()
        } catch (e: Exception) {
            runCatching { r.release() }; f?.delete(); ""
        }
    }

    @JavascriptInterface
    fun playTake(name: String) {
        main.post {
            stopTake()
            val f = takeFile(name); if (!f.exists()) return@post
            val p = android.media.MediaPlayer()
            try {
                p.setDataSource(f.absolutePath)
                p.setOnCompletionListener { jsCall("window.__evaTakeEnd&&window.__evaTakeEnd()") }
                p.prepare(); p.start(); takePlayer = p
            } catch (e: Exception) { runCatching { p.release() } }
        }
    }

    @JavascriptInterface
    fun stopTake() { main.post { takePlayer?.let { runCatching { it.stop() }; runCatching { it.release() } }; takePlayer = null } }

    @JavascriptInterface
    fun deleteTake(name: String) { takeFile(name).delete() }

    @JavascriptInterface
    fun setMix(mode: String) {
        main.post {
            when (mode) {
                "auto" -> { AppSettings.setSmartFadeEnabled(true); AppSettings.setCrossfadeSeconds(6) }
                "fade" -> { AppSettings.setSmartFadeEnabled(false); AppSettings.setCrossfadeSeconds(6) }
                else -> { AppSettings.setSmartFadeEnabled(false); AppSettings.setCrossfadeSeconds(0) }
            }
        }
    }

    @JavascriptInterface
    fun setWidgetStyle(style: String) { activity.getSharedPreferences("eva_looks", 0).edit().putString("widget", style).apply() }

    private fun shareFile(f: java.io.File, mime: String, label: String) {
        val uri = androidx.core.content.FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", f)
        val i = android.content.Intent(android.content.Intent.ACTION_SEND).setType(mime)
            .putExtra(android.content.Intent.EXTRA_STREAM, uri)
            .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
        activity.startActivity(android.content.Intent.createChooser(i, label))
    }

    /** Write a text file (playlist export) into the share cache and hand it to Android's share sheet. */
    @JavascriptInterface
    fun shareText(name: String, mime: String, text: String) {
        main.post {
            try {
                val dir = java.io.File(activity.cacheDir, "shared").apply { mkdirs() }
                val f = java.io.File(dir, name.replace(Regex("[^A-Za-z0-9 ._-]"), "").ifBlank { "export.txt" })
                f.writeText(text)
                shareFile(f, mime, "Share")
            } catch (e: Exception) { jsCall("window.evaX&&evaX.toast&&evaX.toast('Could not share the file')") }
        }
    }

    /** Share a PNG (metal card). [b64] is the base64 body of the image's data URL. */
    @JavascriptInterface
    fun shareImage(name: String, b64: String) {
        main.post {
            try {
                val dir = java.io.File(activity.cacheDir, "shared").apply { mkdirs() }
                val f = java.io.File(dir, name.replace(Regex("[^A-Za-z0-9 ._-]"), "").ifBlank { "card.png" })
                f.writeBytes(android.util.Base64.decode(b64, android.util.Base64.DEFAULT))
                shareFile(f, "image/png", "Share card")
            } catch (e: Exception) { jsCall("window.evaX&&evaX.toast&&evaX.toast('Could not share the card')") }
        }
    }

    @JavascriptInterface
    fun shareTake(name: String, title: String) {
        main.post {
            val f = takeFile(name); if (!f.exists()) return@post
            try {
                val dir = java.io.File(activity.cacheDir, "shared").apply { mkdirs() }
                val safe = title.replace(Regex("[^A-Za-z0-9 _-]"), "").trim().ifBlank { "My take" }
                val out = java.io.File(dir, "$safe.m4a"); f.copyTo(out, overwrite = true)
                val uri = androidx.core.content.FileProvider.getUriForFile(activity, activity.packageName + ".fileprovider", out)
                val i = android.content.Intent(android.content.Intent.ACTION_SEND).setType("audio/mp4")
                    .putExtra(android.content.Intent.EXTRA_STREAM, uri)
                    .putExtra(android.content.Intent.EXTRA_TEXT, "My take on $title, recorded on Eva Music")
                    .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
                activity.startActivity(android.content.Intent.createChooser(i, "Share my take"))
            } catch (e: Exception) { jsCall("window.evaX&&evaX.toast&&evaX.toast('Could not share the recording')") }
        }
    }

    // ---------- data requests ----------

    @JavascriptInterface
    fun request(id: String, method: String, args: String) {
        scope.launch {
            try {
                val a = JSONObject(args.ifBlank { "{}" })
                val out: Any = when (method) {
                    "search" -> search(a.optString("q"))
                    "recs" -> recs(a.optString("genre"), a.optInt("limit", 20))
                    "lyrics" -> lyrics(a)
                    "spotify" -> spotify(a.optString("url"))
                    "ytplaylist" -> ytPlaylist(a.optString("list"))
                    else -> error("Unknown method $method")
                }
                reply("__evaResolve", id, out.toString())
            } catch (e: Throwable) {
                reply("__evaReject", id, JSONObject.quote(e.message ?: e.javaClass.simpleName))
            }
        }
    }

    private suspend fun search(q: String): JSONArray {
        val page = YtMusicRepository.searchPage(q, SearchFilter.SONGS).getOrThrow()
        val out = JSONArray()
        val seen = HashSet<String>()
        for (row in page.rows) {
            val song = when (row) {
                is SearchResult.Track -> row.song
                is SearchResult.TopTrack -> row.song
                else -> null
            } ?: continue
            if (seen.add(song.videoId)) out.put(track(song))
        }
        return out
    }

    private suspend fun recs(genre: String, limit: Int): JSONArray {
        val songs: List<Song> = if (genre.isBlank()) {
            YtMusicRepository.quickPicks().getOrThrow()
        } else {
            val page = YtMusicRepository.searchPage(genre, SearchFilter.SONGS).getOrThrow()
            page.rows.mapNotNull { (it as? SearchResult.Track)?.song ?: (it as? SearchResult.TopTrack)?.song }
        }
        val out = JSONArray()
        songs.distinctBy { it.videoId }.take(limit).forEach { out.put(track(it)) }
        return out
    }

    private suspend fun lyrics(a: JSONObject): JSONObject {
        // The page can ask for one provider by name, to try another version of the words.
        val only = a.optString("source").takeIf { it.isNotBlank() }
            ?.let { n -> com.music.bitchord.data.lyrics.LyricsSource.entries.firstOrNull { it.name == n } }
        val avail = AppSettings.lyricsSourceOrder.value.filter { it in AppSettings.lyricsSources.value && !it.hidden }
        val res = LyricsRepository.lyrics(
            videoId = a.optString("id"),
            title = a.optString("title"),
            artist = a.optString("artist"),
            durationMs = a.optLong("durMs", 0L),
            album = a.optString("album").ifBlank { null },
            sources = if (only != null) setOf(only) else AppSettings.lyricsSources.value,
            order = if (only != null) listOf(only) else AppSettings.lyricsSourceOrder.value,
        )
        val o = JSONObject()
        val synced = JSONArray()
        val lines = JSONArray()
        if (res != null) {
            val ls = res.lines.filter { !it.isGap }
            val timed = ls.map { it.timeMs }.distinct().size > 1
            for (l in ls) {
                lines.put(l.text)
                if (timed) synced.put(JSONObject().put("time", l.timeMs / 1000.0).put("text", l.text))
            }
            o.put("provider", res.source.toString()).put("src", res.source.name)
        } else {
            o.put("provider", "none")
        }
        o.put("synced", synced).put("lines", lines)
        o.put("all", JSONArray().also { arr -> avail.forEach { arr.put(it.name) } })
        return o
    }

    private fun track(s: Song): JSONObject = JSONObject()
        .put("id", s.videoId)
        .put("title", s.title)
        .put("artist", s.artist)
        .put("artistId", s.artistId ?: JSONObject.NULL)
        .put("album", s.albumName ?: JSONObject.NULL)
        .put("albumId", s.albumId ?: JSONObject.NULL)
        .put("coverUrl", s.thumbnailUrl ?: "")
        .put("durationSeconds", parseDuration(s.durationText))

    private fun parseDuration(t: String?): Int {
        if (t.isNullOrBlank()) return 0
        return t.split(":").mapNotNull { it.trim().toIntOrNull() }.fold(0) { acc, p -> acc * 60 + p }
    }

    private fun fmtDuration(sec: Int): String? =
        if (sec <= 0) null else "%d:%02d".format(sec / 60, sec % 60)

    private fun reply(fn: String, id: String, jsLiteral: String) {
        web.post { web.evaluateJavascript("window.$fn&&window.$fn(${JSONObject.quote(id)},$jsLiteral)", null) }
    }

    // ---------- playback ----------

    @JavascriptInterface
    fun play(json: String) {
        val a = JSONObject(json)
        val song = Song(
            videoId = a.getString("id"),
            title = a.optString("title"),
            artist = a.optString("artist"),
            thumbnailUrl = a.optString("cover").ifBlank { null },
            durationText = fmtDuration(a.optInt("dur", 0)),
            albumName = a.optString("album").ifBlank { null },
        )
        main.post { startPlayback(song) }
    }

    private fun startPlayback(song: Song) {
        pageId = song.videoId; nativeId = song.videoId; nativeSeen = false
        val c = controller
        if (c == null) { pending = song; return }
        scope.launch(Dispatchers.Main) { c.playSongs(listOf(song), 0) }
    }

    @JavascriptInterface fun resume() { main.post { controller?.play() } }
    @JavascriptInterface fun pause() { main.post { controller?.pause() } }
    @JavascriptInterface fun seek(ms: Long) { main.post { controller?.seekTo(ms) } }

    /** The id to tell the page: its own id for the song it asked for, even after the player swapped versions. */
    private fun reportedId(cur: String): String {
        val page = pageId ?: return cur
        if (cur == nativeId) { nativeSeen = true; return page }
        // The player was showing our song and now shows another id without the page asking: a version swap.
        if (nativeSeen && cur.isNotEmpty()) { nativeId = cur; return page }
        return cur   // still the previous song: the page ignores these updates
    }

    private fun pushState(error: String? = null) {
        val c = controller ?: return
        val o = JSONObject()
            .put("playing", c.playWhenReady && c.playbackState != Player.STATE_ENDED && c.playbackState != Player.STATE_IDLE)
            .put("pos", c.currentPosition.coerceAtLeast(0))
            .put("dur", if (c.duration > 0) c.duration else 0)
            .put("state", c.playbackState)
            .put("id", reportedId(c.currentMediaItem?.mediaId ?: ""))
        if (error != null) o.put("error", error)
        web.post { web.evaluateJavascript("window.__evaState&&window.__evaState(${o})", null) }
    }
}
