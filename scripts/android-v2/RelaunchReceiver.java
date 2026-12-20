package com.loomy.telahub;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;

/** Fires when the watchdog alarm was not pushed forward: the app left the screen without the user asking. */
public class RelaunchReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (MainActivity.inFront) return;
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        // Box in standby (TV off): leave it alone and do not spend an attempt.
        if (power != null && !power.isInteractive()) return;
        if (!Relaunch.allowed(context)) return;
        Relaunch.record(context);
        try {
            context.startActivity(Relaunch.launchIntent(context, false));
        } catch (RuntimeException ignored) {
            // The system refused the launch; never retry in a loop.
        }
    }
}
