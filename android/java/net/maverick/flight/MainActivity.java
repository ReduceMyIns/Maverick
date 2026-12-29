package net.maverick.flight;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.Surface;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicInteger;

/** Shows the game (the files in /web) full screen and gives it tilt, a voice and the update button. */
public class MainActivity extends Activity implements SensorEventListener {
    private static final String HOST = "appassets.androidplatform.net"; // reserved for apps, never on the internet
    private static final String LATEST = "https://github.com/ReduceMyIns/Maverick/releases/latest/download/maverick.apk";

    private WebView web;
    private SensorManager sensors;
    private Sensor accel;
    private volatile String gravity = "";
    private TextToSpeech tts;
    private volatile boolean ttsReady;
    private final AtomicInteger waiting = new AtomicInteger();

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        sensors = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        accel = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS) return;
            tts.setLanguage(Locale.US);
            tts.setPitch(1.1f);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { waiting.updateAndGet(n -> Math.max(0, n - 1)); }
                @Override public void onError(String id) { waiting.set(0); }
            });
            ttsReady = true;
        });
        openGame();
    }

    private void openGame() {
        web = new WebView(this);
        web.setBackgroundColor(0xFF12161B);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Tablet");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return asset(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/index.html");
        hideBars();
    }

    /** Every request is answered from inside the app. Nothing goes to the internet. */
    private WebResourceResponse asset(Uri u) {
        String path = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", "");
        try {
            if (HOST.equals(u.getHost())) return new WebResourceResponse(type(path), "utf-8", getAssets().open(path));
        } catch (IOException e) { /* not one of our files */ }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null, new ByteArrayInputStream(new byte[0]));
    }

    private static String type(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        return "application/octet-stream";
    }

    /** What the game can call as window.Tablet */
    final class Bridge {
        @JavascriptInterface public String gravity() { return gravity; }

        @JavascriptInterface public void speak(String text, boolean urgent) {
            if (!ttsReady) return;
            if (urgent) { tts.stop(); waiting.set(0); }
            if (text.isEmpty() || waiting.get() > 1) return;
            waiting.incrementAndGet();
            tts.speak(text, urgent ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, "coach");
        }

        /** Stops the screen flipping over while the tablet is being used as a steering wheel */
        @JavascriptInterface public void lock(boolean on) {
            runOnUiThread(() -> setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_LOCKED : ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE));
        }

        @JavascriptInterface public void update() {
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(LATEST))); }
                catch (ActivityNotFoundException | SecurityException e) { android.widget.Toast.makeText(MainActivity.this, "Open this from the grown-up profile to update", android.widget.Toast.LENGTH_LONG).show(); }
            });
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onSensorChanged(SensorEvent e) {
        float x = e.values[0], y = e.values[1], z = e.values[2], sx = x, sy = y;
        switch (getWindowManager().getDefaultDisplay().getRotation()) {
            case Surface.ROTATION_90: sx = -y; sy = x; break;
            case Surface.ROTATION_180: sx = -x; sy = -y; break;
            case Surface.ROTATION_270: sx = y; sy = -x; break;
            default: break;
        }
        gravity = sx + "," + sy + "," + z;
    }
    @Override public void onAccuracyChanged(Sensor s, int a) { }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) hideBars(); }

    @Override protected void onResume() {
        super.onResume();
        if (accel != null) sensors.registerListener(this, accel, SensorManager.SENSOR_DELAY_GAME);
        web.onResume();
        web.evaluateJavascript("window.FS&&FS.appResumed&&FS.appResumed()", null);
    }
    @Override protected void onPause() {
        sensors.unregisterListener(this);
        gravity = "";
        web.evaluateJavascript("window.FS&&FS.appPaused&&FS.appPaused()", null);
        if (ttsReady) tts.stop();
        web.onPause();
        super.onPause();
    }
    @Override protected void onDestroy() { if (tts != null) tts.shutdown(); web.destroy(); super.onDestroy(); }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.FS&&FS.back&&FS.back())", handled -> { if (!"true".equals(handled)) finish(); });
    }
}
