import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";

// Execute the real receiver against small Android API doubles, without a device or Gradle.
test("boot waits one minute, ignores other signals, and manual opening cancels it", () => {
  const root = mkdtempSync(join(tmpdir(), "telahub-boot-test-"));
  const sources = {
    "android/content/Context.java": `package android.content;
      public class Context { public static final String ALARM_SERVICE="alarm";
      public android.app.AlarmManager alarms=new android.app.AlarmManager();
      public Object getSystemService(String name){return alarms;} }`,
    "android/content/Intent.java": `package android.content;
      public class Intent { public static final String ACTION_BOOT_COMPLETED="boot";
      public static final int FLAG_ACTIVITY_NEW_TASK=1, FLAG_ACTIVITY_CLEAR_TOP=2, FLAG_ACTIVITY_SINGLE_TOP=4;
      private String action; public Intent(String action){this.action=action;}
      public Intent(Context context, Class<?> target){} public String getAction(){return action;}
      public Intent addFlags(int flags){return this;} }`,
    "android/content/BroadcastReceiver.java": `package android.content;
      public abstract class BroadcastReceiver { public abstract void onReceive(Context c, Intent i); }`,
    "android/os/SystemClock.java": `package android.os;
      public class SystemClock { public static long elapsedRealtime(){return 123456L;} }`,
    "android/app/PendingIntent.java": `package android.app;
      public class PendingIntent { public static final int FLAG_UPDATE_CURRENT=1, FLAG_IMMUTABLE=2;
      public int request; public static PendingIntent getActivity(android.content.Context c,int r,
      android.content.Intent i,int flags){PendingIntent p=new PendingIntent();p.request=r;return p;} }`,
    "android/app/AlarmManager.java": `package android.app;
      public class AlarmManager { public static final int ELAPSED_REALTIME_WAKEUP=2;
      public long at=-1;public int type=-1,calls=0,canceled=-1;
      public void set(int t,long a,PendingIntent p){type=t;at=a;calls++;}
      public void cancel(PendingIntent p){canceled=p.request;} }`,
    "com/loomy/telahub/MainActivity.java": `package com.loomy.telahub; public class MainActivity {}`,
    "com/loomy/telahub/BootReceiver.java": readFileSync(new URL("./BootReceiver.java", import.meta.url), "utf8"),
    "com/loomy/telahub/BootTest.java": `package com.loomy.telahub;
      import android.content.*;import android.app.*;
      public class BootTest { public static void main(String[] args){
        Context c=new Context();BootReceiver receiver=new BootReceiver();
        receiver.onReceive(c,new Intent("other"));
        if(c.alarms.calls!=0)throw new AssertionError("Non-boot signal scheduled a launch");
        receiver.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));
        if(c.alarms.at!=183456L)throw new AssertionError("Must wait exactly 60000ms from receipt");
        if(c.alarms.type!=AlarmManager.ELAPSED_REALTIME_WAKEUP||c.alarms.calls!=1)
          throw new AssertionError("Must schedule one non-repeating alarm");
        BootReceiver.cancel(c);
        if(c.alarms.canceled!=60)throw new AssertionError("Must cancel the boot pending intent");
        c.alarms=null;receiver.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));
        BootReceiver.cancel(c);
        System.out.println("Boot receiver checks passed");
      } }`,
  };
  try {
    const paths = Object.entries(sources).map(([name, source]) => {
      const path = join(root, name);
      mkdirSync(join(path, ".."), { recursive: true });
      writeFileSync(path, source);
      return path;
    });
    execFileSync("javac", ["-d", root, ...paths], { stdio: "inherit" });
    execFileSync("java", ["-cp", root, "com.loomy.telahub.BootTest"], { stdio: "inherit" });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});