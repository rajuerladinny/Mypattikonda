package in.pattikonda.app;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Arrays;
import java.util.List;

/** Which page of the site to open. Any app can send this app a link, so the address is always built here on our own site. */
final class Links {
    static final String SITE = "https://mana-ooru.com";
    static final List<String> SHORTCUTS = Arrays.asList("market-prices", "buses", "shops", "bengaluru/neighbourhood");

    private Links() {}

    /** The page for a link someone tapped, else for a launcher shortcut, else the home page. */
    static String destination(String link, String shortcut) {
        String page = page(link);
        if (page != null) return page;
        return SHORTCUTS.contains(shortcut) ? SITE + "/" + shortcut + "?source=android-shortcut" : SITE + "/?source=app";
    }

    private static String page(String link) {
        if (link == null) return null;
        try {
            URI uri = new URI(link);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || !"mana-ooru.com".equalsIgnoreCase(uri.getRawAuthority())) return null;
            String path = uri.getRawPath();
            return SITE + (path == null || path.isEmpty() ? "/" : path)
                + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery())
                + (uri.getRawFragment() == null ? "" : "#" + uri.getRawFragment());
        } catch (URISyntaxException broken) {
            return null;
        }
    }
}
