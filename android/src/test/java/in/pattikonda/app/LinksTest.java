package in.pattikonda.app;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class LinksTest {
    private static final String HOME = "https://mana-ooru.com/?source=app";

    @Test public void opensTheTappedPageAsItIs() {
        for (String page : new String[] {"/hyderabad/market-prices?crop=tomato#today", "/notices", "/search?q=%E0%B0%AA%E0%B1%82", "/"})
            assertEquals(Links.SITE + page, Links.destination(Links.SITE + page, null));
        assertEquals("https://mana-ooru.com/", Links.destination("HTTPS://Mana-Ooru.com", null));
    }

    @Test public void neverLeavesOurSite() {
        for (String link : new String[] {"http://mana-ooru.com/a", "https://mana-ooru.com.example.com/a", "https://mana-ooru.com@example.com/a",
                "https://example.com/mana-ooru.com", "https://user@mana-ooru.com/a", "https://mana-ooru.com:8443/a", "https://mana-ooru.com\\@example.com/",
                "javascript:alert(1)", "file:///etc/hosts", "content://x/y", "", "::"})
            assertEquals(link, HOME, Links.destination(link, null));
    }

    @Test public void shortcutsComeFromTheFixedList() {
        assertEquals("https://mana-ooru.com/buses?source=android-shortcut", Links.destination(null, "buses"));
        assertEquals(HOME, Links.destination(null, "https://example.com"));
        assertEquals(HOME, Links.destination(null, null));
    }
}
