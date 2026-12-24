package in.pattikonda.app;

import java.util.*;

final class Links {
    static final String API = "https://mana-ooru.com/api/";
    static final List<String> TYPES = Arrays.asList("kirana", "restaurants", "bakeries",
        "cafes-juice", "hotels-lodges", "mobile-shops", "home-hardware", "stationery-gifts",
        "fruit-veg-flowers", "schools", "colleges", "parks", "cinemas", "transport-stops",
        "places-of-worship", "auto-repair", "salons", "petrol-bunks", "repairs-services");

    private Links() {}
    static boolean accepts(String type) { return TYPES.contains(type); }
    static boolean point(double lat, double lon) {
        return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
    }
    static String nearby(double lat, double lon) {
        if (!point(lat, lon)) throw new IllegalArgumentException();
        return String.format(Locale.US, "nearby?lat=%.5f&lon=%.5f&radius=5000&limit=1000&category=%s",
            lat, lon, String.join(",", TYPES));
    }
}
