package in.pattikonda.app;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class LinksTest {
    private static final String HOME = "https://mana-ooru.com/?source=android-app";

    @Test public void reviewEntryStaysOnVerifiedHost() {
        String entry = "https://mana-ooru.com/app-review";
        assertEquals(entry + "?source=android-link", Links.destination(entry, null));
        assertEquals(HOME, Links.destination("https://mana-ooru-play-review.onrender.com/review", null));
    }

    @Test public void opensTheTappedPageAsItIs() {
        assertEquals(Links.SITE + "/hyderabad/market-prices?source=android-link&crop=tomato#today",
            Links.destination(Links.SITE + "/hyderabad/market-prices?crop=tomato#today", null));
        assertEquals(Links.SITE + "/search?source=android-link&q=%E0%B0%AA%E0%B1%82", Links.destination(Links.SITE + "/search?q=%E0%B0%AA%E0%B1%82", null));
        for (String page : new String[] {"/notices", "/"})
            assertEquals(Links.SITE + page + "?source=android-link", Links.destination(Links.SITE + page, null));
        assertEquals("https://mana-ooru.com/?source=android-link", Links.destination("HTTPS://Mana-Ooru.com", null));
    }

    @Test public void neverLeavesOurSite() {
        for (String link : new String[] {"http://mana-ooru.com/a", "https://mana-ooru.com.example.com/a", "https://mana-ooru.com@example.com/a",
                "https://example.com/mana-ooru.com", "https://user@mana-ooru.com/a", "https://mana-ooru.com:8443/a", "https://mana-ooru.com\\@example.com/",
                "javascript:alert(1)", "file:///etc/hosts", "content://x/y", "", "::"})
            assertEquals(link, HOME, Links.destination(link, null));
    }

    @Test public void tripLinksTakePriorityOverAnOldShortcut() {
        for (String path : new String[] {
                "/visakhapatnam/visit?stops=kailasagiri%2Cramakrishna-beach&lang=te",
                "/journey/hyderabad?day=4&start=2027-01-05&lang=te",
                "/journey?trip=hyderabad&day=2&lang=kn#route",
                "/hyderabad/journey/hyderabad?day=1&lang=en"})
            assertEquals(Links.SITE + path.replace("?", "?source=android-link&"), Links.destination(Links.SITE + path, "buses"));
    }

    @Test public void shortcutsComeFromTheFixedList() {
        assertEquals("https://mana-ooru.com/buses?source=android-shortcut", Links.destination(null, "buses"));
        assertEquals("the shortcut of older versions", HOME, Links.destination(null, "doctors"));
        assertEquals(HOME, Links.destination(null, "https://example.com"));
        assertEquals(HOME, Links.destination(null, null));
    }
}
