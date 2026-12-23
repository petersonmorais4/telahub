package com.loomy.telahub;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.provider.Settings;

/** One boot attempt, never a launcher or a repeating alarm. Android may refuse the launch. */
public class BootReceiver extends BroadcastReceiver {
    static final long BOOT_DELAY_MS = 60_000L;
    static final String QUICK_BOOT = "android.intent.action.QUICKBOOT_POWERON";
    static final String HTC_QUICK_BOOT = "com.htc.intent.action.QUICKBOOT_POWERON";

    private static PendingIntent launch(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP
            | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra(Relaunch.AUTO_LAUNCH, true);
        return PendingIntent.getActivity(context, 60, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
            && !QUICK_BOOT.equals(action) && !HTC_QUICK_BOOT.equals(action)) return;
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        android.content.SharedPreferences prefs = context.getSharedPreferences("telahub_boot", Context.MODE_PRIVATE);
        int bootCount = Settings.Global.getInt(context.getContentResolver(), Settings.Global.BOOT_COUNT, -1);
        long now = SystemClock.elapsedRealtime();
        long last = prefs.getLong("scheduled_at", -1L);
        // Vendors may emit both signals. Do not postpone or repeat the same boot attempt.
        if (bootCount >= 0 && prefs.getInt("boot_count", -2) == bootCount) return;
        if (bootCount < 0 && last >= 0 && now >= last && now - last < 10 * 60_000L) return;
        prefs.edit().putInt("boot_count", bootCount).putLong("scheduled_at", now).commit();
        Relaunch.prepare(context, false);
        // Inexact on purpose: no special alarm permission; never fire before one minute.
        alarms.set(AlarmManager.ELAPSED_REALTIME_WAKEUP,
            now + BOOT_DELAY_MS, launch(context));
    }

    static void cancel(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(launch(context));
    }
}