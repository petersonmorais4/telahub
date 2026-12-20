package com.loomy.telahub;

import android.content.Context;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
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

    private final Runnable heartbeat = new Runnable() {
        @Override
        public void run() {
            Relaunch.arm(MainActivity.this, Relaunch.WATCHDOG_MS);
            handler.postDelayed(this, Relaunch.HEARTBEAT_MS);
        }
    };

    @Override
    public void onCreate(Bundle savedInstanceState) {
        bridgeBuilder.addWebViewListener(
            new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    handler.post(MainActivity.this::restartAfterWebViewLoss);
                    return true;
                }
            }
        );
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
                if (inFront) Relaunch.arm(app, Relaunch.CRASH_MS);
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
        Relaunch.cancel(this);
        if (Relaunch.allowed(this)) {
            Relaunch.record(this);
            startActivity(Relaunch.launchIntent(this, true));
        }
        finish();
    }

    @Override
    public void onResume() {
        super.onResume();
        inFront = true;
        userLeft = false;
        handler.removeCallbacks(heartbeat);
        heartbeat.run();
    }

    @Override
    public void onPause() {
        inFront = false;
        handler.removeCallbacks(heartbeat);
        if (userLeft || restarting || isFinishing()) Relaunch.cancel(this);
        else Relaunch.arm(this, Relaunch.LEFT_FRONT_MS);
        super.onPause();
    }

    @Override
    protected void onUserLeaveHint() {
        // Home (or any deliberate switch to another app): the user wants out, so never reopen.
        userLeft = true;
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
