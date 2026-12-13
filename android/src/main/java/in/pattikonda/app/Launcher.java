package in.pattikonda.app;

import android.app.Activity;
import android.content.*;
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
        String route = getIntent().getStringExtra("route");
        // Never pass an arbitrary URL from an exported activity to a trusted session.
        String path = Arrays.asList("market-prices", "buses", "shops", "bengaluru/neighbourhood").contains(route) ? route : "";
        destination = Uri.parse("https://mana-ooru.com/" + path + (path.isEmpty() ? "?source=app" : "?source=android-shortcut"));
        try {
            ShortcutManager manager = getSystemService(ShortcutManager.class);
            if (manager != null && !manager.isRateLimitingActive()) {
                List<ShortcutInfo> items = Arrays.asList(shortcut("market-prices", R.string.prices),
                    shortcut("buses", R.string.buses), shortcut("shops", R.string.shops),
                    shortcut("bengaluru/neighbourhood", R.string.neighbourhood));
                if (manager.getDynamicShortcuts().size() != Math.min(items.size(), manager.getMaxShortcutCountPerActivity()))
                    manager.setDynamicShortcuts(items.subList(0, Math.min(items.size(), manager.getMaxShortcutCountPerActivity())));
            }
        } catch (RuntimeException unavailable) {
            // Some launchers restrict shortcut updates.
        }
        try {
            String provider = CustomTabsClient.getPackageName(this, Collections.emptyList());
            bound = provider != null && CustomTabsClient.bindCustomTabsService(this, provider, connection);
        } catch (SecurityException ignored) { bound = false; }
        if (bound) handler.postDelayed(this::fallback, 2500);
        else fallback();
    }

    private void fallback() {
        if (launched || isFinishing() || isDestroyed()) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, destination).addCategory(Intent.CATEGORY_BROWSABLE));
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
