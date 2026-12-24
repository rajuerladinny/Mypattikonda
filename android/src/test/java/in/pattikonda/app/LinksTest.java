package in.pattikonda.app;

import static org.junit.Assert.*;
import org.junit.Test;

public class LinksTest {
    @Test public void rejectUnknownAndClinicalCategories() {
        for (String type : new String[]{"doctors", "hospitals", "pharmacies", "clinic-token", "blood", "unknown", null})
            assertFalse(Links.accepts(type));
        assertTrue(Links.accepts("kirana"));
        assertTrue(Links.accepts("transport-stops"));
    }
    @Test public void fixedPublicQuery() {
        String url = Links.nearby(15.4,77.52);
        assertTrue(url.startsWith("nearby?lat=15.40000&lon=77.52000&"));
        assertFalse(url.contains("hospital"));
        assertFalse(Links.point(Double.NaN, 77));
        assertFalse(Links.point(12, 181));
    }
}
