package com.loomy.telahub;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.SystemClock;
import java.util.ArrayList;
import java.util.List;

/**
 * Bounded auto-relaunch for the v2 APK. The app never registers as the device's home screen;
 * it only asks to be reopened, and at most MAX_RELAUNCHES times per WINDOW_MS, so the box can
 * always reach its own home screen and settings.
 */
final class Relaunch {
    static final long HEARTBEAT_MS = 15_000L;
    static final long WATCHDOG_MS = 45_000L;
    static final long LEFT_FRONT_MS = 10_000L;
    static final long CRASH_MS = 2_000L;

    private static final int MAX_RELAUNCHES = 3;
    private static final long WINDOW_MS = 10 * 60_000L;
    private static final String PREFS = "telahub_relaunch";
    private static final String KEY = "recent";

    private Relaunch() {}

    /** Recent relaunch times on the uptime clock; entries from before a reboot are dropped. */
    private static List<Long> recent(Context context, long now) {
        List<Long> kept = new ArrayList<>();
        String raw = prefs(context).getString(KEY, "");
        if (raw == null || raw.isEmpty()) return kept;
        for (String part : raw.split(",")) {
            try {
                long at = Long.parseLong(part.trim());
                if (at <= now && now - at < WINDOW_MS) kept.add(at);
            } catch (NumberFormatException ignored) {
                // Unreadable entry: skip it.
            }
        }
        return kept;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized boolean allowed(Context context) {
        return recent(context, SystemClock.elapsedRealtime()).size() < MAX_RELAUNCHES;
    }

    static synchronized void record(Context context) {
        long now = SystemClock.elapsedRealtime();
        List<Long> kept = recent(context, now);
        kept.add(now);
        StringBuilder out = new StringBuilder();
        for (Long at : kept) {
            if (out.length() > 0) out.append(',');
            out.append(at);
        }
        // commit(): the process may die right after this call.
        prefs(context).edit().putString(KEY, out.toString()).commit();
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
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        launch.addFlags(fresh ? Intent.FLAG_ACTIVITY_CLEAR_TASK : Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return launch;
    }
}
