package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;
import static org.assertj.core.api.Assertions.*;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class WorkflowIntegrationTest {
    @DynamicPropertySource
    static void config(DynamicPropertyRegistry props) {
        TestSettings.configure(props);
    }

    @Autowired QuoteService service;
    @Autowired QuoteRepository repo;
    @Autowired JdbcTemplate db;
    @Autowired Clock clock;

    RequestForm order(UUID key) {
        return new RequestForm(key, "Demo Mason", "077 000 0000", "Demo building site", LocalDate.now(clock).plusDays(4),
                List.of(new Selection("bricks", new BigDecimal("800"))));
    }

    Window slot() {
        return new Window(LocalDate.now(clock).plusDays(4), LocalTime.of(8, 0), LocalTime.of(10, 0));
    }

    String issue(RequestForm request) {
        var form = new Pricing(List.of(new PriceInput("bricks", new BigDecimal("800"), new BigDecimal("50"))),
                new BigDecimal("4000"), slot());
        service.submit(request, null);
        assertThat(service.preview(request.key(), form).total()).isEqualByComparingTo("44000");
        service.publish(request.key(), form);
        return service.link(request.key()).token();
    }

    @Test
    void simultaneousRetriesProduceOneRequestAndChangedPayloadConflicts() throws Exception {
        var form = order(UUID.randomUUID());
        try (var pool = Executors.newFixedThreadPool(3)) {
            var go = new CountDownLatch(1);
            var results = java.util.stream.IntStream.range(0, 3).mapToObj(n -> pool.submit(() -> {
                go.await();
                return service.submit(form, null);
            })).toList();
            go.countDown();
            var first = results.getFirst().get(15, java.util.concurrent.TimeUnit.SECONDS);
            for (var result : results) assertThat(result.get(15, java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(first);
        }
        var changed = new RequestForm(form.key(), form.name(), form.phone(), "Another site", form.preferredDate(), form.items());
        assertThatThrownBy(() -> service.submit(changed, null)).isInstanceOf(QuoteProblem.class);
        assertThat(repo.requested(form.key())).hasSize(1);
    }

    @Test
    void acceptanceIsIdempotentAndOneLorryCannotBeDoubleBooked() throws Exception {
        var a = order(UUID.randomUUID());
        var b = order(UUID.randomUUID());
        String token = issue(a);
        assertThatThrownBy(() -> service.schedule(a.key(), slot())).isInstanceOf(QuoteProblem.class);
        service.accept(token);
        assertThat(service.accept(token).stage()).isEqualTo(Stage.ACCEPTED);
        service.accept(issue(b));
        var go = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(3)) {
            var bookings = List.of(a, b).stream().map(order -> pool.submit(() -> {
                go.await();
                try {
                    service.schedule(order.key(), slot());
                    return true;
                } catch (QuoteProblem ex) {
                    assertThat(ex.status.value()).isEqualTo(409);
                    return false;
                }
            })).toList();
            go.countDown();
            assertThat(List.of(bookings.get(0).get(15, java.util.concurrent.TimeUnit.SECONDS), bookings.get(1).get(15, java.util.concurrent.TimeUnit.SECONDS))).containsExactlyInAnyOrder(true, false);
        }
        UUID scheduled = service.detail(a.key()).scheduled() != null ? a.key() : b.key();
        assertThat(service.schedule(scheduled, slot()).request().stage()).isEqualTo(Stage.SCHEDULED);
        assertThatThrownBy(() -> service.advance(scheduled, Stage.DELIVERED)).isInstanceOf(QuoteProblem.class);
        for (Stage status : List.of(Stage.LOADING, Stage.ON_THE_WAY, Stage.DELIVERED)) {
            assertThat(service.advance(scheduled, status).request().stage()).isEqualTo(status);
        }
        assertThat(repo.diary(slot().day())).anyMatch(stop -> stop.request().id().equals(scheduled));
    }

    @Test
    void persistedQuoteKeepsItsIssuedValuesAndExpires() {
        var form = order(UUID.randomUUID());
        var token = issue(form);
        try {
            db.update("UPDATE material SET name='Renamed bricks' WHERE code='bricks'");
            var quote = service.customer(token);
            assertThat(quote.bill().items().getFirst().name()).isEqualTo("Red clay bricks");
            assertThat(quote.bill().total()).isEqualByComparingTo("44000");
        } finally {
            db.update("UPDATE material SET name='Red clay bricks' WHERE code='bricks'");
        }
        assertThatThrownBy(() -> service.customer(token.substring(1))).isInstanceOf(QuoteProblem.class);
        db.update("UPDATE quote_request SET link_expiry=CURRENT_TIMESTAMP WHERE id=?", form.key());
        assertThatThrownBy(() -> service.accept(token)).isInstanceOf(QuoteProblem.class);
    }
}
