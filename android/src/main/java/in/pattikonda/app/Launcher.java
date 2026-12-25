package in.pattikonda.app;

import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.*;
import android.widget.Toast;
import androidx.browser.customtabs.*;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import java.util.*;

public final class Launcher extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Uri destination;
    private String provider;
    private boolean bound, launched;

    private final CustomTabsServiceConnection connection = new CustomTabsServiceConnection() {
        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (launched || isDestroyed() || isFinishing()) return;
            try {
                client.warmup(0);
                CustomTabsSession session = client.newSession(null);
                if (session != null) {
                    new TrustedWebActivityIntentBuilder(destination)
                        .setToolbarColor(0xff145a3e).build(session).launchTrustedWebActivity(Launcher.this);
                    complete();
                    return;
                }
            } catch (RuntimeException unavailable) {
                // A browser can disappear or reject a session during binding.
            }
            fallback();
        }
        @Override public void onServiceDisconnected(ComponentName name) { fallback(); }
    };

    private ShortcutInfo shortcut(String route, int label) {
        Intent intent = new Intent(this, Launcher.class).setAction(Intent.ACTION_VIEW)
            .putExtra("route", route);
        return new ShortcutInfo.Builder(this, route).setShortLabel(getString(label))
            .setIcon(Icon.createWithResource(this, R.mipmap.launcher)).setIntent(intent).build();
    }

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (movedToOwnTask()) return;
        destination = Uri.parse(Links.destination(getIntent().getDataString(), getIntent().getStringExtra("route")));
        new Thread(this::updateShortcuts, "shortcuts").start(); // slow on some phones, and opening the site mustn't wait for it
        try {
            provider = CustomTabsClient.getPackageName(this, Collections.emptyList());
            bound = provider != null && CustomTabsClient.bindCustomTabsService(this, provider, connection);
        } catch (SecurityException ignored) { bound = false; }
        if (bound) handler.postDelayed(this::fallback, 2500);
        else fallback();
    }

    private void updateShortcuts() {
        try {
            ShortcutManager manager = getSystemService(ShortcutManager.class);
            if (manager != null && !manager.isRateLimitingActive()) {
                // Versions before 6 had a Doctors shortcut. This also turns off one kept on the home screen.
                for (List<ShortcutInfo> old : Arrays.asList(manager.getDynamicShortcuts(), manager.getPinnedShortcuts()))
                    for (ShortcutInfo one : old)
                        if (one.getId().equals("doctors") && one.isEnabled()) manager.disableShortcuts(Collections.singletonList("doctors"));
                List<ShortcutInfo> items = Arrays.asList(shortcut("shops", R.string.shops),
                    shortcut("buses", R.string.buses), shortcut("this-week", R.string.this_week));
                if (manager.getDynamicShortcuts().size() != Math.min(items.size(), manager.getMaxShortcutCountPerActivity()))
                    manager.setDynamicShortcuts(items.subList(0, Math.min(items.size(), manager.getMaxShortcutCountPerActivity())));
            }
        } catch (RuntimeException unavailable) {
            // Some launchers restrict shortcut updates.
        }
    }

    /** A link tapped in another app starts us inside that app. Start again on our own, so Back and the recent apps list work. */
    private boolean movedToOwnTask() {
        int flags = getIntent().getFlags();
        if (getIntent().getData() == null) return false;
        if ((flags & Intent.FLAG_ACTIVITY_NEW_TASK) != 0 && (flags & Intent.FLAG_ACTIVITY_NEW_DOCUMENT) == 0) return false;
        launched = true;
        startActivity(new Intent(getIntent()).setClass(this, Launcher.class)
            .setFlags((flags | Intent.FLAG_ACTIVITY_NEW_TASK) & ~Intent.FLAG_ACTIVITY_NEW_DOCUMENT));
        finish();
        return true;
    }

    /** A browser to open the site in. Never this app: it opens the site's links too, and would start itself forever. */
    private String browser() {
        if (provider != null) return provider;
        Intent anySite = new Intent(Intent.ACTION_VIEW, Uri.fromParts("https", "", null)).addCategory(Intent.CATEGORY_BROWSABLE);
        ResolveInfo usual = getPackageManager().resolveActivity(anySite, PackageManager.MATCH_DEFAULT_ONLY);
        List<ResolveInfo> all = new ArrayList<>(getPackageManager().queryIntentActivities(anySite, 0));
        // With no usual browser Android answers with its own chooser, which isn't in the list of browsers.
        for (ResolveInfo one : all)
            if (usual != null && one.activityInfo.packageName.equals(usual.activityInfo.packageName)) return one.activityInfo.packageName;
        for (ResolveInfo one : all)
            if (!one.activityInfo.packageName.equals(getPackageName())) return one.activityInfo.packageName;
        return null;
    }

    private void fallback() {
        if (launched || isFinishing() || isDestroyed()) return;
        try {
            String browser = browser();
            if (browser == null) throw new ActivityNotFoundException();
            startActivity(new Intent(Intent.ACTION_VIEW, destination).addCategory(Intent.CATEGORY_BROWSABLE).setPackage(browser));
        } catch (ActivityNotFoundException | SecurityException error) {
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_LONG).show();
        }
        complete();
    }

    private void complete() {
        launched = true;
        handler.removeCallbacksAndMessages(null);
        finish();
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (bound) unbindService(connection);
        super.onDestroy();
    }
}
