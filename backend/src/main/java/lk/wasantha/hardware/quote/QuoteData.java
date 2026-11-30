package lk.wasantha.hardware.quote;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

final class QuoteData {
    private QuoteData() {}

    enum Stage {
        REQUESTED, QUOTED, ACCEPTED, SCHEDULED, LOADING, ON_THE_WAY, DELIVERED;

        boolean canAdvanceTo(Stage next) {
            return (this == SCHEDULED && next == LOADING) || (this == LOADING && next == ON_THE_WAY)
                    || (this == ON_THE_WAY && next == DELIVERED);
        }
    }

    record Material(String code, String name, String unit, int scale) {}
    record Selection(String code, BigDecimal quantity) {}
    record RequestForm(UUID key, String name, String phone, String destination, LocalDate preferredDate,
                       List<Selection> items) {}
    record Receipt(String reference) {}
    record RequestedLine(String code, String name, String unit, BigDecimal quantity) {}
    record PriceInput(String code, BigDecimal quantity, BigDecimal unitPrice) {}
    record Window(LocalDate day, LocalTime start, LocalTime end) {}
    record Pricing(List<PriceInput> items, BigDecimal deliveryFee, Window proposed) {}
    record PriceLine(String name, String unit, BigDecimal quantity, BigDecimal unitPrice, BigDecimal amount) {
        static PriceLine of(String name, String unit, BigDecimal quantity, BigDecimal price) {
            return new PriceLine(name, unit, quantity, price,
                    quantity.multiply(price).setScale(2, RoundingMode.HALF_UP));
        }
    }
    record Bill(List<PriceLine> items, BigDecimal subtotal, BigDecimal deliveryFee, BigDecimal total) {
        static Bill of(List<PriceLine> items, BigDecimal fee) {
            BigDecimal subtotal = items.stream().map(PriceLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            return new Bill(items, subtotal, fee, subtotal.add(fee));
        }
    }
    record Summary(UUID id, String reference, String name, String destination, LocalDate preferredDate,
                   Instant createdAt, Stage stage) {}
    record Detail(Summary request, String phone, List<RequestedLine> items, boolean hasPhoto,
                  Bill bill, Window proposed, Window scheduled, Instant expiresAt) {}
    record CustomerQuote(String reference, Stage stage, Bill bill, Window proposed, Window scheduled,
                         Instant expiresAt) {}
    record DeliveryStop(Summary request, Window slot, List<PriceLine> load) {}
    record PrivateLink(String token) {}
    record Progress(Stage stage) {}
}
