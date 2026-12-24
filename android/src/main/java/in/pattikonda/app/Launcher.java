package in.pattikonda.app;

import android.app.*;
import android.content.*;
import android.content.pm.ShortcutManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

/** A native directory. No browser session, arbitrary URLs or private website routes. */
public final class Launcher extends Activity {
    private static final int GREEN = 0xff145a3e;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final List<JSONObject> towns = new ArrayList<>(), areas = new ArrayList<>(), places = new ArrayList<>();
    private SharedPreferences prefs;
    private Button townButton, areaButton, savedButton;
    private SearchView search;
    private TextView status;
    private LinearLayout filters;
    private ListView list;
    private int language, generation;
    private boolean savedOnly, loading, failed;
    private String type = "", town = "";

    private String tr(String en, String te, String kn) {
        return language == 1 ? te : language == 2 ? kn : en;
    }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    private LinearLayout box(int orientation) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(orientation);
        row.setGravity(Gravity.CENTER_VERTICAL);
        return row;
    }
    private void grow(LinearLayout parent, View v) {
        parent.addView(v, new LinearLayout.LayoutParams(0, -2, 1));
    }
    private TextView label(String value, int size) {
        TextView t = new TextView(this);
        t.setText(value);
        t.setTextColor(0xff16382e);
        t.setTextSize(size);
        t.setPadding(dp(6), dp(5), dp(6), dp(5));
        return t;
    }
    private void surface(View view, int color) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(dp(14));
        view.setBackground(bg);
    }
    private Button button(String name, View.OnClickListener click) {
        Button b = new Button(this);
        b.setAllCaps(false);
        b.setText(name);
        b.setTextColor(GREEN);
        b.setMinHeight(dp(48));
        b.setMinWidth(dp(48));
        b.setPadding(dp(10), dp(6), dp(10), dp(6));
        b.setOnClickListener(click);
        surface(b, 0xffe2f2ea);
        return b;
    }
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("directory", MODE_PRIVATE);
        language = prefs.getInt("language", 0);
        try {
            ShortcutManager sm = getSystemService(ShortcutManager.class);
            if (sm != null) {
                sm.removeAllDynamicShortcuts();
                sm.disableShortcuts(Arrays.asList("doctors","this-week","buses","shops"));
            }
        } catch (RuntimeException ignored) { /* Even stale intents open only this directory. */ }
        LinearLayout root = box(LinearLayout.VERTICAL);
        root.setGravity(Gravity.TOP);
        root.setBackgroundColor(0xfff7f8f2);
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(dp(12)+insets.getSystemWindowInsetLeft(), dp(8)+insets.getSystemWindowInsetTop(),
                dp(12)+insets.getSystemWindowInsetRight(), dp(4)+insets.getSystemWindowInsetBottom());
            return insets;
        });
        root.setPadding(dp(12), dp(8), dp(12), dp(4));
        LinearLayout head = box(LinearLayout.HORIZONTAL);
        TextView brand = label("Mana Ooru", 22);
        brand.setTypeface(Typeface.DEFAULT_BOLD);
        grow(head, brand);
        String[] langs = {"English", "తెలుగు", "ಕನ್ನಡ"};
        head.addView(button(langs[language], v -> new AlertDialog.Builder(this).setTitle("Language")
            .setItems(langs, (dialog,i) -> {
                prefs.edit().putInt("language", i).apply();
                recreate();
            }).show()));
        Button info = button("ⓘ", v -> info());
        info.setContentDescription(tr("Privacy and sources","గోప్యత, ఆధారాలు","ಗೌಪ್ಯತೆ ಮತ್ತು ಮೂಲಗಳು"));
        head.addView(info);
        root.addView(head);
        LinearLayout scope = box(LinearLayout.HORIZONTAL);
        townButton = button(tr("Town", "ఊరు", "ಊರು"), v -> pick(towns, true));
        areaButton = button(tr("Area", "ప్రాంతం", "ಪ್ರದೇಶ"), v -> pick(areas, false));
        grow(scope, townButton);
        grow(scope, areaButton);
        root.addView(scope);
        LinearLayout tools = box(LinearLayout.HORIZONTAL);
        search = new SearchView(this);
        search.setIconifiedByDefault(false);
        search.setQueryHint(tr("Search places", "వెతకండి", "ಹುಡುಕಿ"));
        grow(tools, search);
        savedButton = button("", v -> { savedOnly = !savedOnly; render(); });
        tools.addView(savedButton);
        root.addView(tools);
        HorizontalScrollView strip = new HorizontalScrollView(this);
        filters = box(LinearLayout.HORIZONTAL);
        strip.addView(filters);
        root.addView(strip);
        LinearLayout summary = box(LinearLayout.HORIZONTAL);
        status = label("", 14);
        grow(summary, status);
        summary.addView(button(tr("Refresh","రిఫ్రెష్","ರಿಫ್ರೆಶ್"), v -> start()));
        root.addView(summary);
        list = new ListView(this);
        list.setDividerHeight(dp(7));
        root.addView(list, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(label("© OpenStreetMap contributors · ODbL / Overture Maps Places · CDLA-Permissive-2.0", 11));
        setContentView(root);
        search.clearFocus();
        root.requestApplyInsets();
        search.setOnQueryTextListener(new SearchView.OnQueryTextListener() {
            public boolean onQueryTextSubmit(String s) { search.clearFocus(); return true; }
            public boolean onQueryTextChange(String s) { render(); return true; }
        });
        start();
    }

    private void info() {
        new AlertDialog.Builder(this).setTitle("Mana Ooru · Privacy")
            .setMessage("No sign-in or GPS. The guide requests listings for the town and area you choose from mana-ooru.com. Searches and saved places stay on this device. Directions share the place with a maps app. Clear app storage to erase local data.\n\nPrivacy: https://mana-ooru.com/privacy\nSources: openstreetmap.org/copyright and overturemaps.org\nSupport: officedays033@gmail.com")
            .setPositiveButton(android.R.string.ok, null).show();
    }
    private static String value(JSONObject row, String field) {
        return row.isNull(field) ? "" : row.optString(field, "").trim();
    }
    private String name(JSONObject row) {
        String local = language == 0 ? "" : value(row, "name_local");
        if (local.isEmpty() && language != 0) local = value(row, "name_te");
        if (!local.isEmpty()) return local;
        String normal = value(row, "name");
        return normal.isEmpty() ? value(row, "name_en") : normal;
    }
    private void pick(List<JSONObject> rows, boolean city) {
        if (rows.isEmpty()) return;
        String[] names = new String[rows.size()];
        for (int i=0; i<names.length; i++) names[i]=name(rows.get(i));
        List<JSONObject> snapshot = new ArrayList<>(rows);
        int token = generation;
        new AlertDialog.Builder(this).setTitle(city ? townButton.getText() : areaButton.getText())
            .setItems(names, (dialog,i) -> {
                if (token != generation) return;
                if (city) selectTown(snapshot.get(i)); else selectArea(snapshot.get(i));
            }).show();
    }
    private static String get(String path, String slug) throws IOException {
        HttpsURLConnection conn = (HttpsURLConnection)new URL(Links.API + path).openConnection();
        try {
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(15000);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("X-Location", slug);
            conn.setRequestProperty("Accept", "application/json");
            if (conn.getResponseCode() != 200) throw new IOException();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                StringBuilder text = new StringBuilder();
                char[] buf = new char[4096];
                int n;
                while ((n=in.read(buf))!=-1) {
                    text.append(buf,0,n);
                    if (text.length()>4000000) throw new IOException();
                }
                return text.toString();
            }
        } finally { conn.disconnect(); }
    }
    private static List<JSONObject> rows(JSONArray array) throws JSONException {
        List<JSONObject> result = new ArrayList<>();
        for (int i=0;i<array.length();i++) result.add(array.getJSONObject(i));
        return result;
    }
    private void load(Callable<List<JSONObject>> work, java.util.function.Consumer<List<JSONObject>> apply) {
        int token = ++generation;
        loading = true;
        failed = false;
        render();
        pool.execute(() -> {
            try {
                List<JSONObject> result = work.call();
                runOnUiThread(() -> {
                    if (token != generation || isDestroyed()) return;
                    loading = false;
                    apply.accept(result);
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    if (token != generation || isDestroyed()) return;
                    loading = false;
                    failed = true;
                    render();
                });
            }
        });
    }
    private void start() {
        load(() -> {
            List<JSONObject> all = rows(new JSONArray(get("locations","pattikonda")));
            all.removeIf(t -> !value(t,"slug").matches("[a-z0-9-]+") || "draft".equals(value(t,"status"))
                || !Links.point(t.optDouble("latitude"),t.optDouble("longitude")));
            if (all.isEmpty()) throw new IOException();
            return all;
        }, all -> {
            towns.clear();
            towns.addAll(all);
            JSONObject chosen = all.get(0);
            for (JSONObject t : all) if (value(t,"slug").equals(prefs.getString("town","pattikonda"))) chosen=t;
            selectTown(chosen);
        });
    }
    private void selectTown(JSONObject t) {
        town = value(t,"slug");
        String slug = town;
        prefs.edit().putString("town", town).apply();
        townButton.setText(name(t)+" ▾");
        areas.clear();
        areas.add(t);
        areaButton.setText(tr("Centre","కేంద్రం","ಕೇಂದ್ರ")+" ▾");
        areaButton.setEnabled(false);
        places.clear();
        filters.removeAllViews();
        type = "";
        selectArea(t);
        pool.execute(() -> {
            try {
                List<JSONObject> data = rows(new JSONObject(get("localities",slug)).getJSONArray("localities"));
                data.removeIf(a -> !Links.point(a.optDouble("lat"),a.optDouble("lon")) || name(a).isEmpty());
                data.sort(Comparator.comparing(this::name));
                runOnUiThread(() -> {
                    if (isDestroyed() || areas.isEmpty() || areas.get(0)!=t) return;
                    areas.addAll(data);
                    areaButton.setEnabled(!data.isEmpty());
                    for (JSONObject a : data) if (value(a,"name").equals(prefs.getString("area:"+slug,""))) {
                        selectArea(a);
                        break;
                    }
                });
            } catch (IOException | JSONException ignored) { /* Town centre still works. */ }
        });
    }
    private void selectArea(JSONObject a) {
        String slug = town;
        boolean centre = areas.get(0) == a;
        if (!centre) areaButton.setText(name(a)+" ▾");
        else areaButton.setText(tr("Centre","కేంద్రం","ಕೇಂದ್ರ")+" ▾");
        if (!centre || areaButton.isEnabled())
            prefs.edit().putString("area:"+town, centre ? "" : value(a,"name")).apply();
        double lat = a.optDouble(centre ? "latitude":"lat");
        double lon = a.optDouble(centre ? "longitude":"lon");
        places.clear();
        type = "";
        filters.removeAllViews();
        search.setQuery("",false);
        load(() -> {
            List<JSONObject> data = rows(new JSONObject(get(Links.nearby(lat,lon),slug)).getJSONArray("places"));
            data.removeIf(r -> !Links.accepts(value(r,"category")) || value(r,"name").isEmpty()
                || value(r,"id").isEmpty() || !Links.point(r.optDouble("lat"),r.optDouble("lon")));
            return data;
        }, data -> {
            places.addAll(data);
            chips();
            render();
        });
    }
    private String category(String key) {
        switch (key) {
            case "": return tr("All","అన్నీ","ಎಲ್ಲಾ");
            case "kirana": return tr("Groceries","కిరాణా","ದಿನಸಿ");
            case "restaurants": return tr("Restaurants","హోటళ్లు","ಉಪಾಹಾರ ಗೃಹಗಳು");
            case "schools": return tr("Schools","పాఠశాలలు","ಶಾಲೆಗಳು");
            case "colleges": return tr("Colleges","కళాశాలలు","ಕಾಲೇಜುಗಳು");
            case "transport-stops": return tr("Transport","రవాణా","ಸಾರಿಗೆ");
            case "places-of-worship": return tr("Worship","ప్రార్థనా స్థలాలు","ಪ್ರಾರ್ಥನಾ ಸ್ಥಳಗಳು");
            case "parks": return tr("Parks","పార్కులు","ಉದ್ಯಾನಗಳು");
            case "cinemas": return tr("Cinemas","సినిమా హాళ్లు","ಚಿತ್ರಮಂದಿರಗಳು");
            case "bakeries": return tr("Bakeries","బేకరీలు","ಬೇಕರಿಗಳು");
            case "cafes-juice": return tr("Cafés and juice","కాఫీ, జ్యూస్","ಕಾಫಿ ಮತ್ತು ಜ್ಯೂಸ್");
            case "hotels-lodges": return tr("Stays","వసతి","ವಸತಿ");
            case "mobile-shops": return tr("Mobile shops","మొబైల్ దుకాణాలు","ಮೊಬೈಲ್ ಅಂಗಡಿಗಳು");
            case "home-hardware": return tr("Hardware","హార్డ్‌వేర్","ಹಾರ್ಡ್‌ವೇರ್");
            case "stationery-gifts": return tr("Stationery and gifts","స్టేషనరీ, బహుమతులు","ಲೇಖನ ಸಾಮಗ್ರಿ ಮತ್ತು ಉಡುಗೊರೆಗಳು");
            case "fruit-veg-flowers": return tr("Produce and flowers","పండ్లు, కూరగాయలు, పూలు","ಹಣ್ಣು, ತರಕಾರಿ, ಹೂವು");
            case "auto-repair": return tr("Vehicle repair","వాహన మరమ్మతులు","ವಾಹನ ದುರಸ್ತಿ");
            case "salons": return tr("Salons","సెలూన్లు","ಸಲೂನ್‌ಗಳು");
            case "petrol-bunks": return tr("Fuel","పెట్రోల్ బంకులు","ಪೆಟ್ರೋಲ್ ಬಂಕ್");
            case "repairs-services": return tr("Repair services","మరమ్మతులు","ದುರಸ್ತಿ ಸೇವೆಗಳು");
            default: return key.substring(0,1).toUpperCase(Locale.ROOT)+key.substring(1).replace('-',' ');
        }
    }
    private void chips() {
        filters.removeAllViews();
        Set<String> kinds = new LinkedHashSet<>();
        kinds.add("");
        for (JSONObject r:places) kinds.add(value(r,"category"));
        for (String key:kinds) {
            Button b = button(category(key), v -> { type=key; chips(); render(); });
            if (type.equals(key)) {
                surface(b,GREEN);
                b.setTextColor(0xffffffff);
                b.setSelected(true);
            }
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2,-2);
            params.setMarginEnd(dp(6));
            filters.addView(b,params);
        }
    }
    private String key(JSONObject p) { return "saved:"+town+":"+value(p,"id"); }
    private void render() {
        String query = search.getQuery().toString().trim().toLowerCase(Locale.ROOT);
        List<JSONObject> shown = new ArrayList<>();
        for (JSONObject row:places) {
            String kind = value(row,"category");
            if (!type.isEmpty() && !type.equals(kind)) continue;
            if (savedOnly && !prefs.getBoolean(key(row),false)) continue;
            String haystack = name(row)+" "+value(row,"area")+" "+category(kind)+" "+kind;
            if (haystack.toLowerCase(Locale.ROOT).contains(query)) shown.add(row);
        }
        savedButton.setText(savedOnly ? tr("Show all","అన్నీ","ಎಲ್ಲಾ") : tr("★ Saved","★ సేవ్","★ ಉಳಿಸಿದ"));
        status.setText(loading ? tr("Loading…","లోడవుతోంది…","ಲೋಡ್ ಆಗುತ್ತಿದೆ…") :
            failed ? tr("Refresh failed. Try again.","మళ్లీ ప్రయత్నించండి.","ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.") :
            shown.isEmpty() ? tr("No matches here","ఫలితాలు లేవు","ಫಲಿತಾಂಶ ಇಲ್ಲ") :
            shown.size()+tr(" places · 5 km"," స్థలాలు · 5 కి.మీ"," ಸ್ಥಳಗಳು · 5 ಕಿಮೀ"));
        list.setAdapter(new BaseAdapter() {
            public int getCount() { return shown.size(); }
            public JSONObject getItem(int i) { return shown.get(i); }
            public long getItemId(int i) { return i; }
            public View getView(int i, View unused, ViewGroup parent) {
                JSONObject row = getItem(i);
                LinearLayout card = box(LinearLayout.VERTICAL);
                card.setPadding(dp(10),dp(8),dp(10),dp(8));
                surface(card,0xffffffff);
                TextView title = label(name(row),18);
                title.setTypeface(Typeface.DEFAULT_BOLD);
                card.addView(title);
                String area = value(row,"area");
                card.addView(label(category(value(row,"category"))+(area.isEmpty()?"":" · "+area),14));
                LinearLayout actions = box(LinearLayout.HORIZONTAL);
                String id = key(row);
                Button star = button("",null);
                Runnable update = () -> star.setText(prefs.getBoolean(id,false) ?
                    tr("★ Saved","★ సేవ్ అయింది","★ ಉಳಿಸಲಾಗಿದೆ") : tr("☆ Save","☆ సేవ్","☆ ಉಳಿಸಿ"));
                update.run();
                star.setOnClickListener(v -> {
                    prefs.edit().putBoolean(id,!prefs.getBoolean(id,false)).apply();
                    if (savedOnly) render(); else update.run();
                });
                grow(actions,star);
                grow(actions,button(tr("Directions","దారి","ದಾರಿ"), v -> {
                    String point = row.optDouble("lat")+","+row.optDouble("lon");
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse("geo:0,0?q="+point)));
                    } catch (ActivityNotFoundException missing) {
                        Toast.makeText(Launcher.this,point,Toast.LENGTH_LONG).show();
                    }
                }));
                card.addView(actions);
                return card;
            }
        });
    }
    @Override protected void onDestroy() {
        generation++;
        pool.shutdownNow();
        super.onDestroy();
    }
}
