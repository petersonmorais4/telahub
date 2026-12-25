import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

// Compile and execute the real v2 classes against deterministic Android API doubles.
export function checkJava(body) {
  const root = mkdtempSync(join(tmpdir(), 'telahub-v2-test-'));
  const sources = {
    'android/content/SharedPreferences.java': `package android.content;
      import java.util.*;
      public class SharedPreferences {
        private Map<String,Object> values=new HashMap<>();
        public boolean getBoolean(String k,boolean d){return (boolean)values.getOrDefault(k,d);}
        public int getInt(String k,int d){return (int)values.getOrDefault(k,d);}
        public long getLong(String k,long d){return (long)values.getOrDefault(k,d);}
        public Editor edit(){return new Editor();}
        public class Editor {
          private Map<String,Object> pending=new HashMap<>();
          public Editor putBoolean(String k,boolean v){pending.put(k,v);return this;}
          public Editor putInt(String k,int v){pending.put(k,v);return this;}
          public Editor putLong(String k,long v){pending.put(k,v);return this;}
          public boolean commit(){values.putAll(pending);return true;}
        }
      }`,
    'android/content/Context.java': `package android.content;
      import java.util.*;
      public class Context {
        public static final String ALARM_SERVICE="alarm",POWER_SERVICE="power";public static final int MODE_PRIVATE=0;
        public static android.app.AlarmManager alarms=new android.app.AlarmManager();
        public static Map<String,SharedPreferences> stores=new HashMap<>();
        public static int launches=0;public static boolean refuse=false;
        public Object getSystemService(String n){return n.equals(ALARM_SERVICE)?alarms:new android.os.PowerManager();}
        public Context getApplicationContext(){return this;}
        public Object getContentResolver(){return this;}
        public android.content.res.AssetManager getAssets(){return new android.content.res.AssetManager();}
        public SharedPreferences getSharedPreferences(String n,int m){return stores.computeIfAbsent(n,k->new SharedPreferences());}
        public void startActivity(Intent i){if(refuse)throw new RuntimeException("refused");launches++;}
      }`,
    'android/content/Intent.java': `package android.content;
      public class Intent {
        public static final String ACTION_BOOT_COMPLETED="boot";
        public static final int FLAG_ACTIVITY_NEW_TASK=1,FLAG_ACTIVITY_CLEAR_TOP=2,FLAG_ACTIVITY_SINGLE_TOP=4,FLAG_ACTIVITY_CLEAR_TASK=8;
        private String action;private boolean auto=false;
        public Intent(String a){action=a;}public Intent(Context c,Class<?> t){}
        public String getAction(){return action;}public Intent addFlags(int f){return this;}
        public Intent putExtra(String k,boolean v){auto=v;return this;}
        public boolean getBooleanExtra(String k,boolean d){return auto;}
      }`,
    'android/content/BroadcastReceiver.java': `package android.content;
      public abstract class BroadcastReceiver {public abstract void onReceive(Context c,Intent i);}`,
    'android/provider/Settings.java': `package android.provider;
      public class Settings {public static class Global {
        public static final String BOOT_COUNT="boot_count";public static int count=1;
        public static int getInt(Object resolver,String key,int fallback){return count;}
      }}`,
    'android/os/SystemClock.java': `package android.os;
      public class SystemClock {public static long now=123456L;public static long elapsedRealtime(){return now;}}`,
    'android/os/PowerManager.java': `package android.os;
      public class PowerManager {public static boolean interactive=true;public boolean isInteractive(){return interactive;}}`,
    'android/os/Bundle.java': `package android.os;public class Bundle {}`,
    'android/os/Looper.java': `package android.os;public class Looper {public static Looper getMainLooper(){return new Looper();}}`,
    'android/os/Handler.java': `package android.os;
      import java.util.*;
      public class Handler {
        static Map<Runnable,Long> tasks=new LinkedHashMap<>();public Handler(Looper l){}
        public void post(Runnable r){tasks.put(r,SystemClock.now);}
        public void postDelayed(Runnable r,long delay){tasks.put(r,SystemClock.now+delay);}
        public void removeCallbacks(Runnable r){tasks.remove(r);}
        public static void advance(long delay){SystemClock.now+=delay;
          for(Runnable r:new ArrayList<>(tasks.keySet())) {
            Long at=tasks.get(r);if(at!=null&&at<=SystemClock.now){tasks.remove(r);r.run();}
          }
        }
      }`,
    'android/app/PendingIntent.java': `package android.app;
      public class PendingIntent {
        public static final int FLAG_UPDATE_CURRENT=1,FLAG_IMMUTABLE=2;
        public int request;public android.content.Intent intent;
        public static PendingIntent getActivity(android.content.Context c,int r,android.content.Intent i,int f){
          PendingIntent p=new PendingIntent();p.request=r;p.intent=i;return p;}
        public static PendingIntent getBroadcast(android.content.Context c,int r,android.content.Intent i,int f){return getActivity(c,r,i,f);}
      }`,
    'android/app/AlarmManager.java': `package android.app;
      public class AlarmManager {
        public static final int ELAPSED_REALTIME=1,ELAPSED_REALTIME_WAKEUP=2;
        public long at=-1;public int type=-1,calls=0,canceled=-1;public PendingIntent pending;
        public void set(int t,long a,PendingIntent p){type=t;at=a;calls++;pending=p;}
        public void cancel(PendingIntent p){canceled=p.request;}
      }`,
    'android/view/KeyEvent.java': `package android.view;
      public class KeyEvent {public static final int KEYCODE_BACK=4,KEYCODE_ESCAPE=111;
        private int key;public KeyEvent(int k){key=k;}public int getKeyCode(){return key;}}`,
    'android/view/View.java': `package android.view;public class View {
      public static final int SYSTEM_UI_FLAG_IMMERSIVE_STICKY=1,SYSTEM_UI_FLAG_LAYOUT_STABLE=2,
      SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION=4,SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN=8,
      SYSTEM_UI_FLAG_HIDE_NAVIGATION=16,SYSTEM_UI_FLAG_FULLSCREEN=32;
      public void setSystemUiVisibility(int flags){}
    }`,
    'android/view/WindowManager.java': `package android.view;public class WindowManager {
      public static class LayoutParams {public static final int FLAG_KEEP_SCREEN_ON=128;}}`,
    'android/view/Window.java': `package android.view;public class Window {
      public void addFlags(int f){}public View getDecorView(){return new View();}}`,
    'android/content/res/AssetManager.java': `package android.content.res;public class AssetManager {
      public java.io.InputStream open(String name){return new java.io.ByteArrayInputStream("offline viewer".getBytes());}}`,
    'android/webkit/WebView.java': `package android.webkit;public class WebView {
      public String url="https://telahub.app/app",base=null,html=null;
      public String getUrl(){return url;}
      public void loadDataWithBaseURL(String b,String h,String mime,String encoding,String history){base=b;html=h;url=b;}
    }`,
    'android/webkit/RenderProcessGoneDetail.java': `package android.webkit;public class RenderProcessGoneDetail {}`,
    'com/getcapacitor/WebViewListener.java': readFileSync(new URL('../../node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/WebViewListener.java', import.meta.url), 'utf8'),
    'com/getcapacitor/BridgeActivity.java': `package com.getcapacitor;
      public class BridgeActivity extends android.content.Context {
        public Builder bridgeBuilder=new Builder();public boolean finished=false;
        public android.content.Intent intent=new android.content.Intent("manual");
        public static class Builder {public WebViewListener listener;public void addWebViewListener(WebViewListener l){listener=l;}}
        public android.content.Intent getIntent(){return intent;}
        public void setIntent(android.content.Intent i){intent=i;}protected void onNewIntent(android.content.Intent i){}
        public void onCreate(android.os.Bundle b){}public void onResume(){}public void onPause(){}
        protected void onUserLeaveHint(){}public boolean isFinishing(){return finished;}
        public void finish(){finished=true;}public android.view.Window getWindow(){return new android.view.Window();}
        public boolean dispatchKeyEvent(android.view.KeyEvent e){return false;}public void onWindowFocusChanged(boolean f){}
      }`,
    'com/loomy/telahub/Check.java': `package com.loomy.telahub;
      import android.content.*;import android.os.*;import android.app.*;
      public class Check {
        static void require(boolean ok,String message){if(!ok)throw new AssertionError(message);}
        public static void main(String[] args){${body}}
      }`,
  };
  for (const name of ['MainActivity', 'BootReceiver', 'Relaunch', 'RelaunchReceiver']) {
    sources[`com/loomy/telahub/${name}.java`] = readFileSync(new URL(`./${name}.java`, import.meta.url), 'utf8');
  }
  try {
    const paths = Object.entries(sources).map(([name, source]) => {
      const path = join(root, name);mkdirSync(join(path, '..'), { recursive: true });writeFileSync(path, source);return path;
    });
    execFileSync('javac', ['-d', root, ...paths], { stdio: 'inherit' });
    execFileSync('java', ['-cp', root, 'com.loomy.telahub.Check'], { stdio: 'inherit' });
  } finally { rmSync(root, { recursive: true, force: true }); }
}
