import { test } from 'node:test';
import { checkJava } from './android-test-fixture.mjs';

test('boot waits one minute, ignores other signals, and manual opening cancels it', () => checkJava(`
  Context c=new Context();BootReceiver receiver=new BootReceiver();
  receiver.onReceive(c,new Intent("other"));require(Context.alarms.calls==0,"Ignore unrelated signals");
  receiver.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));
  require(Context.alarms.at==183456L,"Wait 60000ms from receipt");
  require(Context.alarms.type==AlarmManager.ELAPSED_REALTIME_WAKEUP,"Use one inexact wakeup alarm");
  require(Context.alarms.pending.intent.getBooleanExtra(Relaunch.AUTO_LAUNCH,false),"Mark boot as automatic");
  BootReceiver.cancel(c);require(Context.alarms.canceled==60,"Cancel boot pending intent");
  Context.alarms=null;receiver.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));BootReceiver.cancel(c);
`));

for (const action of ['android.intent.action.QUICKBOOT_POWERON', 'com.htc.intent.action.QUICKBOOT_POWERON']) {
  test(`quick boot ${action} schedules once, ignores duplicate boot signals and permits next reboot`, () => checkJava(`
    Context c=new Context();BootReceiver receiver=new BootReceiver();
    receiver.onReceive(c,new Intent("${action}"));require(Context.alarms.calls==1,"Quick boot schedules");
    SystemClock.now+=10000;receiver.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));
    receiver.onReceive(c,new Intent("${action}"));require(Context.alarms.calls==1,"No duplicated or postponed boot");
    BootReceiver.cancel(c);receiver.onReceive(c,new Intent("${action}"));
    require(Context.alarms.calls==1,"Manual opening prevents another boot attempt");
    android.provider.Settings.Global.count++;SystemClock.now=1000;
    receiver.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));require(Context.alarms.calls==2,"Next reboot allowed");
    require(!Relaunch.allowed(c),"No watchdog during boot");
  `));
}

test('missing boot counter still suppresses duplicate signals within startup', () => checkJava(`
  android.provider.Settings.Global.count=-1;Context c=new Context();BootReceiver r=new BootReceiver();
  r.onReceive(c,new Intent(BootReceiver.QUICK_BOOT));SystemClock.now+=10000;
  r.onReceive(c,new Intent(Intent.ACTION_BOOT_COMPLETED));require(Context.alarms.calls==1,"Fallback deduplicates");
`));
