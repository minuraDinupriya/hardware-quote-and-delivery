package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

final class QuoteRules {
    private QuoteRules() {}

    static String text(String value, int max, String label) {
        if (value == null || value.isBlank() || value.strip().length() > max) {
            throw QuoteProblem.invalid("Enter a valid " + label + ".");
        }
        return value.strip();
    }

    static String phone(String value) {
        String number = text(value, 32, "phone number").replaceAll("[\\s()\\-]", "");
        if (number.matches("0[1-9][0-9]{8}")) return "+94" + number.substring(1);
        if (number.matches("\\+[1-9][0-9]{7,14}")) return number;
        throw QuoteProblem.invalid("Enter a Sri Lankan number or an international number starting with +.");
    }

    static Material material(Map<String, Material> catalog, String code) {
        Material value = code == null ? null : catalog.get(code);
        if (value == null) throw QuoteProblem.invalid("Choose a material from the catalogue.");
        return value;
    }

    static BigDecimal quantity(BigDecimal value, Material material) {
        if (value == null || value.signum() <= 0 || value.compareTo(new BigDecimal("999999999")) > 0
                || value.stripTrailingZeros().scale() > material.scale()) {
            throw QuoteProblem.invalid("Check the quantity for " + material.name() + " (" + material.unit() + ").");
        }
        return value.stripTrailingZeros();
    }

    static BigDecimal money(BigDecimal value, boolean allowZero) {
        if (value == null || value.signum() < (allowZero ? 0 : 1)
                || value.compareTo(new BigDecimal("999999999.99")) > 0 || value.stripTrailingZeros().scale() > 2) {
            throw QuoteProblem.invalid("Enter a valid LKR amount with up to two decimal places.");
        }
        return value.setScale(2);
    }

    static void day(LocalDate date, Clock clock) {
        LocalDate today = LocalDate.now(clock);
        if (date == null || date.isBefore(today) || date.isAfter(today.plusYears(1))) {
            throw QuoteProblem.invalid("Choose a delivery date within the next year.");
        }
    }

    static Window window(Window slot, Clock clock) {
        if (slot == null || slot.start() == null || slot.end() == null
                || !slot.start().isBefore(slot.end()) || slot.start().getSecond() != 0 || slot.end().getSecond() != 0
                || slot.start().getNano() != 0 || slot.end().getNano() != 0) {
            throw QuoteProblem.invalid("Choose a start and a later end time on the same day.");
        }
        day(slot.day(), clock);
        if (!slot.day().atTime(slot.start()).isAfter(LocalDateTime.now(clock))) {
            throw QuoteProblem.invalid("Choose a delivery window in the future.");
        }
        return slot;
    }

    static Bill price(Pricing form, List<RequestedLine> requested, Map<String, Material> catalog) {
        if (form == null || form.items() == null || form.items().isEmpty() || form.items().size() > 30) {
            throw QuoteProblem.invalid("Add at least one item to the quote (up to 30).");
        }
        var seen = new HashSet<String>();
        var lines = form.items().stream().map(input -> {
            if (input == null) throw QuoteProblem.invalid("Check the material rows.");
            Material m = material(catalog, input.code());
            if (!seen.add(m.code())) throw QuoteProblem.invalid("Combine duplicate material rows.");
            BigDecimal qty = quantity(input.quantity(), m);
            if (!requested.isEmpty() && requested.stream().noneMatch(r ->
                    r.code().equals(m.code()) && r.quantity().compareTo(qty) == 0)) {
                throw QuoteProblem.invalid("Price the quantities on the customer's request.");
            }
            return PriceLine.of(m.name(), m.unit(), qty, money(input.unitPrice(), false));
        }).toList();
        if (!requested.isEmpty() && seen.size() != requested.size()) throw QuoteProblem.invalid("Price every requested item.");
        return Bill.of(lines, money(form.deliveryFee(), true));
    }
}
