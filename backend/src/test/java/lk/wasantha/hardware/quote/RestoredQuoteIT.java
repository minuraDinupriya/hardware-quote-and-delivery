package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.io.ByteArrayInputStream;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

// Invoked by test-postgres-restore.sh after restoring into a new database.
class RestoredQuoteIT extends StaffApiTestSupport {
    @Autowired JdbcTemplate db;

    @Test
    void staffCanOpenTheOriginalOrderPhotoAndBookingAfterRecovery() throws Exception {
        assertThat(db.queryForObject("SELECT current_database()", String.class)).isEqualTo("shop_restored");
        var id = UUID.fromString(System.getenv("RESTORE_REQUEST_ID"));
        String reference = String.format(Locale.ROOT, "WH-%05d", Long.parseLong(System.getenv("RESTORE_REFERENCE_NUMBER")));
        var day = LocalDate.parse(System.getenv("RESTORE_DELIVERY_DAY"));
        var slot = new Window(day, LocalTime.NOON, LocalTime.of(13, 0));

        login();
        String path = "/api/staff/requests/" + id;
        var detailResponse = mvc.perform(get(path).session(session)).andExpect(status().isOk()).andReturn().getResponse();
        Detail detail = json.readValue(detailResponse.getContentAsByteArray(), Detail.class);
        assertThat(detail.request().id()).isEqualTo(id);
        assertThat(detail.request().reference()).isEqualTo(reference);
        assertThat(detail.request().stage()).isEqualTo(Stage.SCHEDULED);
        assertThat(detail.scheduled()).isEqualTo(slot);
        assertThat(detail.bill().items()).singleElement().satisfies(line -> {
            assertThat(line.name()).isEqualTo("Red clay bricks");
            assertThat(line.quantity()).isEqualByComparingTo("800");
            assertThat(line.unitPrice()).isEqualByComparingTo("50");
        });
        assertThat(detail.bill().deliveryFee()).isEqualByComparingTo("4000");
        assertThat(detail.bill().total()).isEqualByComparingTo("44000");

        byte[] photo = mvc.perform(get(path + "/photo").session(session))
                .andExpect(status().isOk()).andExpect(content().contentType("image/jpeg"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(photo)))
                .isEqualTo(System.getenv("RESTORE_PHOTO_SHA256"));
        assertThat(ImageIO.read(new ByteArrayInputStream(photo))).isNotNull();

        var diary = mvc.perform(get("/api/staff/deliveries").param("date", day.toString()).session(session))
                .andExpect(status().isOk()).andReturn().getResponse();
        assertThat(json.readValue(diary.getContentAsByteArray(), DeliveryStop[].class)).singleElement().satisfies(stop -> {
            assertThat(stop.request().id()).isEqualTo(id);
            assertThat(stop.slot()).isEqualTo(slot);
            assertThat(stop.load()).isEqualTo(detail.bill().items());
        });
    }
}
