package com.loomy.telahub;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import java.nio.charset.StandardCharsets;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/**
 * v2 shell: same player as v1, plus protection against leaving the app by accident.
 * - Back/Exit on the remote is ignored (Home still leaves the app, and then nothing reopens it).
 * - A crashed WebView is replaced instead of closing the app.
 * - A watchdog alarm reopens the app when it dies or is pushed off screen without the user asking.
 */
public class MainActivity extends BridgeActivity {
    static volatile boolean inFront = false;
    private static boolean crashHandlerInstalled = false;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean userLeft = false;
    private boolean restarting = false;
    private boolean pageLoaded = false;
    private boolean recoveryReady = false;

    private final Runnable heartbeat = new Runnable() {
        @Override
        public void run() {
            if (!recoveryReady || !inFront || userLeft) return;
            Relaunch.arm(MainActivity.this, Relaunch.WATCHDOG_MS);
            handler.postDelayed(this, Relaunch.HEARTBEAT_MS);
        }
    };

    private final Runnable stableOpening = () -> {
        if (!inFront || !pageLoaded || userLeft || restarting) return;
        recoveryReady = true;
        Relaunch.enable(MainActivity.this);
        heartbeat.run();
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public void onPageLoaded(WebView webView) {
                    // The packaged error page has a different origin and cannot see saved ads.
                    // Render our trusted, embedded viewer at the player origin (no JS bridge).
                    String url = webView.getUrl();
                    if (url != null && url.endsWith("/offline.html")) {
                        try (InputStream input = getAssets().open("public/offline.html")) {
                            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                            byte[] buffer = new byte[8192];
                            int length;
                            while ((length = input.read(buffer)) != -1) bytes.write(buffer, 0, length);
                            String html = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
                            webView.loadDataWithBaseURL("https://telahub.app/app", html,
                                "text/html", "UTF-8", "https://telahub.app/app");
                        } catch (Exception ignored) {
                            // Never relaunch repeatedly just because local storage is unavailable.
                        }
                        return;
                    }
                    pageLoaded = true;
                    waitForStableOpening();
                }

                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    handler.post(MainActivity.this::restartAfterWebViewLoss);
                    return true;
                }
            }
        );
        Relaunch.prepare(this, !getIntent().getBooleanExtra(Relaunch.AUTO_LAUNCH, false));
        super.onCreate(savedInstanceState);
        // Manual opening cancels the pending boot attempt, so Home remains a deliberate exit.
        BootReceiver.cancel(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();
        installCrashRelaunch(getApplicationContext());
    }

    private static synchronized void installCrashRelaunch(final Context app) {
        if (crashHandlerInstalled) return;
        crashHandlerInstalled = true;
        final Thread.UncaughtExceptionHandler previous = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            try {
                if (inFront && Relaunch.allowed(app)) Relaunch.arm(app, Relaunch.CRASH_MS);
            } catch (Throwable ignored) {
                // Nothing else can be done while crashing.
            }
            if (previous != null) previous.uncaughtException(thread, error);
            else System.exit(2);
        });
    }

    private void restartAfterWebViewLoss() {
        if (restarting) return;
        restarting = true;
        handler.removeCallbacks(heartbeat);
        handler.removeCallbacks(stableOpening);
        Relaunch.cancel(this);
        if (Relaunch.allowed(this)) {
            Relaunch.record(this);
            try {
                startActivity(Relaunch.launchIntent(this, true));
            } catch (RuntimeException ignored) {
                // Leave the box usable if Android refuses recovery.
            }
        }
        finish();
    }

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
        userLeft = false;
        handler.removeCallbacks(heartbeat);
        recoveryReady = false;
        Relaunch.disable(this);
        waitForStableOpening();
    }

    private void waitForStableOpening() {
        handler.removeCallbacks(stableOpening);
        if (inFront && pageLoaded && !userLeft && !restarting) {
            handler.postDelayed(stableOpening, Relaunch.STABLE_OPEN_MS);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        BootReceiver.cancel(this);
        Relaunch.prepare(this, !intent.getBooleanExtra(Relaunch.AUTO_LAUNCH, false));
        userLeft = false;
        recoveryReady = false;
        handler.removeCallbacks(heartbeat);
        waitForStableOpening();
    }

    @Override
    public void onPause() {
        inFront = false;
        handler.removeCallbacks(heartbeat);
        handler.removeCallbacks(stableOpening);
        if (!recoveryReady || userLeft || restarting || isFinishing()) Relaunch.cancel(this);
        else Relaunch.arm(this, Relaunch.LEFT_FRONT_MS);
        super.onPause();
    }

    @Override
    protected void onUserLeaveHint() {
        // Home (or any deliberate switch to another app): the user wants out, so never reopen.
        userLeft = true;
        recoveryReady = false;
        handler.removeCallbacks(stableOpening);
        Relaunch.disable(this);
        Relaunch.cancel(this);
        super.onUserLeaveHint();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int key = event.getKeyCode();
        if (key == KeyEvent.KEYCODE_BACK || key == KeyEvent.KEYCODE_ESCAPE) return true;
        return super.dispatchKeyEvent(event);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN);
    }
}
