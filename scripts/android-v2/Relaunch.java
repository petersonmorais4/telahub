package com.loomy.telahub;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;

/**
 * Bounded auto-relaunch for the v2 APK. The app never registers as the device's home screen;
 * Recovery starts only after a stable opening. Three attempts exhaust the budget until
 * manual opening; waiting or rebooting never starts another cycle of failed launches.
 */
final class Relaunch {
    static final long HEARTBEAT_MS = 15_000L;
    static final long WATCHDOG_MS = 45_000L;
    static final long LEFT_FRONT_MS = 10_000L;
    static final long CRASH_MS = 2_000L;
    static final long STABLE_OPEN_MS = 60_000L;
    static final String AUTO_LAUNCH = "telahub_auto_launch";

    private static final int MAX_RELAUNCHES = 3;
    private static final String PREFS = "telahub_relaunch";

    private Relaunch() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized boolean allowed(Context context) {
        return prefs(context).getBoolean("ready", false)
            && prefs(context).getInt("attempts", 0) < MAX_RELAUNCHES;
    }

    static synchronized void record(Context context) {
        prefs(context).edit().putInt("attempts", Math.min(MAX_RELAUNCHES,
            prefs(context).getInt("attempts", 0) + 1)).commit();
    }

    static synchronized void prepare(Context context, boolean manual) {
        SharedPreferences.Editor editor = prefs(context).edit().putBoolean("ready", false);
        if (manual) editor.putInt("attempts", 0);
        editor.commit();
        cancel(context);
    }

    static synchronized void enable(Context context) {
        prefs(context).edit().putBoolean("ready", true).commit();
    }

    static synchronized void disable(Context context) {
        prefs(context).edit().putBoolean("ready", false).commit();
        cancel(context);
    }

    private static PendingIntent alarmIntent(Context context) {
        Context app = context.getApplicationContext();
        return PendingIntent.getBroadcast(
            app,
            0,
            new Intent(app, RelaunchReceiver.class),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /** Schedules (or pushes forward) the single relaunch alarm; a no-op once the limit is reached. */
    static void arm(Context context, long delayMs) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        PendingIntent intent = alarmIntent(context);
        if (!allowed(context)) {
            alarms.cancel(intent);
            return;
        }
        alarms.set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + delayMs, intent);
    }

    static void cancel(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(alarmIntent(context));
    }

    /** fresh = replace the running screen (dead WebView); otherwise just bring the app back. */
    static Intent launchIntent(Context context, boolean fresh) {
        Intent launch = new Intent(context, MainActivity.class);
        launch.putExtra(AUTO_LAUNCH, true);
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        launch.addFlags(fresh ? Intent.FLAG_ACTIVITY_CLEAR_TASK : Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return launch;
    }
}
