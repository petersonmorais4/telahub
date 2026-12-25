import { test } from 'node:test';
import { checkJava } from './android-test-fixture.mjs';

const loaded = `MainActivity a=new MainActivity();a.onCreate(null);a.onResume();
  a.bridgeBuilder.listener.onPageLoaded(new android.webkit.WebView());`;

test('packaged fallback uses player origin to recover cached media without relaunching', () => checkJava(`
  MainActivity a=new MainActivity();a.onCreate(null);a.onResume();
  android.webkit.WebView w=new android.webkit.WebView();w.url="https://localhost/offline.html";
  a.bridgeBuilder.listener.onPageLoaded(w);
  require("https://telahub.app/app".equals(w.base)&&w.html!=null,"Local viewer restores player origin");
  require(Context.launches==0&&!Relaunch.allowed(a),"No recovery loop on offline startup");
  a.bridgeBuilder.listener.onPageLoaded(w);Handler.advance(60000);
  require(Relaunch.allowed(a),"Stable offline viewer can arm recovery");
`));

test('no recovery until the page loads and stays in front for a full minute', () => checkJava(`
  MainActivity a=new MainActivity();a.onCreate(null);a.onResume();Handler.advance(120000);
  require(!Relaunch.allowed(a)&&Context.alarms.calls==0,"No recovery on a blank startup");
  a.bridgeBuilder.listener.onPageLoaded(new android.webkit.WebView());Handler.advance(59999);
  require(!Relaunch.allowed(a),"Not ready before one minute");Handler.advance(1);
  require(Relaunch.allowed(a)&&Context.alarms.calls==1,"Stable loaded opening arms recovery");
`));

test('leaving during startup never pulls the app back', () => checkJava(`
  ${loaded}Handler.advance(10000);a.onPause();Handler.advance(120000);
  require(!Relaunch.allowed(a)&&Context.alarms.calls==0,"No early reopens");
  new RelaunchReceiver().onReceive(a,new Intent("alarm"));require(Context.launches==0,"Old alarm ignored");
`));

test('stable playback recovers accidental exits but Home cancels recovery', () => checkJava(`
  ${loaded}Handler.advance(60000);a.onPause();
  require(Context.alarms.at==SystemClock.now+10000,"Accidental exit schedules recovery");
  new RelaunchReceiver().onReceive(a,new Intent("alarm"));require(Context.launches==1,"Recover accidental exit");
  a.onResume();Handler.advance(60000);a.onUserLeaveHint();a.onPause();
  new RelaunchReceiver().onReceive(a,new Intent("alarm"));require(Context.launches==1,"Never reopen after Home");
  require(a.dispatchKeyEvent(new android.view.KeyEvent(4)),"Back remains blocked");
  require(!a.dispatchKeyEvent(new android.view.KeyEvent(3)),"Home is not intercepted");
`));

test('three recovery attempts stop until manual opening, even across waiting and reboot', () => checkJava(`
  Context c=new Context();Relaunch.prepare(c,true);Relaunch.enable(c);MainActivity.inFront=false;
  RelaunchReceiver r=new RelaunchReceiver();
  for(int i=0;i<3;i++)r.onReceive(c,new Intent("alarm"));
  require(Context.launches==3&&!Relaunch.allowed(c),"Three attempt ceiling");
  SystemClock.now+=20*60000;r.onReceive(c,new Intent("alarm"));require(Context.launches==3,"Waiting does not reset");
  Relaunch.prepare(c,false);Relaunch.enable(c);SystemClock.now=1000;
  r.onReceive(c,new Intent("alarm"));require(Context.launches==3,"Reboot or auto opening does not reset");
  MainActivity manual=new MainActivity();manual.onCreate(null);manual.onResume();
  manual.bridgeBuilder.listener.onPageLoaded(new android.webkit.WebView());Handler.advance(60000);
  require(Relaunch.allowed(manual),"Manual stable opening restores budget");
`));

test('dead WebView during startup finishes without relaunching', () => checkJava(`
  ${loaded}a.bridgeBuilder.listener.onRenderProcessGone(new android.webkit.WebView(),new android.webkit.RenderProcessGoneDetail());
  Handler.advance(0);require(Context.launches==0&&a.finished,"Startup crash cannot loop");
`));

test('stable WebView crash uses one attempt and marks its restart automatic', () => checkJava(`
  ${loaded}Handler.advance(60000);
  require(Relaunch.launchIntent(a,true).getBooleanExtra(Relaunch.AUTO_LAUNCH,false),"Recovery marker survives launch");
  a.bridgeBuilder.listener.onRenderProcessGone(new android.webkit.WebView(),new android.webkit.RenderProcessGoneDetail());
  Handler.advance(0);require(Context.launches==1&&a.finished,"Stable WebView recovers once");
  MainActivity automatic=new MainActivity();automatic.intent=Relaunch.launchIntent(a,true);automatic.onCreate(null);
  require(!Relaunch.allowed(automatic),"Automatic restart must stabilize again");
  require(automatic.getSharedPreferences("telahub_relaunch",0).getInt("attempts",0)==1,"Auto startup keeps count");
`));

test('Android refusing a recovery and device standby never cause repeated launches', () => checkJava(`
  Context c=new Context();Relaunch.prepare(c,true);Relaunch.enable(c);MainActivity.inFront=false;
  android.os.PowerManager.interactive=false;new RelaunchReceiver().onReceive(c,new Intent("alarm"));
  require(c.getSharedPreferences("telahub_relaunch",0).getInt("attempts",0)==0,"Standby consumes no attempts");
  android.os.PowerManager.interactive=true;Context.refuse=true;
  for(int i=0;i<4;i++)new RelaunchReceiver().onReceive(c,new Intent("alarm"));
  require(!Relaunch.allowed(c)&&Context.launches==0,"Refused launches exhaust budget safely");
`));

test('manual icon opening resets budget even when Android reuses the existing activity', () => checkJava(`
  ${loaded}Handler.advance(60000);for(int i=0;i<3;i++)Relaunch.record(a);
  require(!Relaunch.allowed(a),"Budget exhausted");a.onNewIntent(new Intent("manual"));
  Handler.advance(59999);require(!Relaunch.allowed(a),"Manual return still waits for stability");
  Handler.advance(1);require(Relaunch.allowed(a),"Reused activity restores budget after manual return");
`));
