package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class QuoteService {
    private final QuoteRepository repo;
    private final QuoteLinks links;
    private final Clock clock;

    QuoteService(QuoteRepository repo, QuoteLinks links, Clock clock) {
        this.repo = repo;
        this.links = links;
        this.clock = clock;
    }

    @Transactional
    Receipt submit(RequestForm input, byte[] photo) {
        if (input == null || input.key() == null) throw QuoteProblem.invalid("A request key is required.");
        boolean hasItems = input.items() != null && !input.items().isEmpty();
        if (hasItems == (photo != null)) throw QuoteProblem.invalid("Send either a photo or a material list.");
        if (hasItems && input.items().size() > 30) throw QuoteProblem.invalid("Send up to 30 material rows.");
        if (input.preferredDate() == null) throw QuoteProblem.invalid("Choose a preferred date.");
        var catalog = repo.catalog();
        var seen = new HashSet<String>();
        List<Selection> items = hasItems ? input.items().stream().map(item -> {
            if (item == null) throw QuoteProblem.invalid("Check your material list.");
            var m = QuoteRules.material(catalog, item.code());
            if (!seen.add(m.code())) throw QuoteProblem.invalid("Combine duplicate material rows.");
            return new Selection(m.code(), QuoteRules.quantity(item.quantity(), m));
        }).sorted(Comparator.comparing(Selection::code)).toList() : List.of();
        var form = new RequestForm(input.key(), QuoteRules.text(input.name(), 100, "name"), QuoteRules.phone(input.phone()),
                QuoteRules.text(input.destination(), 240, "village or landmark"), input.preferredDate(), items);
        String fingerprint = fingerprint(form, photo);
        if (repo.insertRequest(form, fingerprint, clock.instant())) {
            QuoteRules.day(form.preferredDate(), clock);
            repo.addRequestedItems(form.key(), items, photo);
        }
        return repo.receipt(form.key(), fingerprint);
    }

    private static String fingerprint(RequestForm form, byte[] photo) {
        try {
            var digest = MessageDigest.getInstance("SHA-256");
            for (String value : List.of(form.name(), form.phone(), form.destination(), form.preferredDate().toString())) {
                byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
                digest.update(java.nio.ByteBuffer.allocate(Integer.BYTES).putInt(bytes.length).array());
                digest.update(bytes);
            }
            for (var item : form.items()) {
                digest.update((item.code() + "=" + item.quantity().toPlainString() + ";").getBytes(StandardCharsets.UTF_8));
            }
            if (photo != null) digest.update(photo);
            return HexFormat.of().formatHex(digest.digest());
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    @Transactional(readOnly = true)
    Detail detail(UUID id) {
        var h = repo.header(id, false);
        return new Detail(h.summary(), h.phone(), repo.requested(id), h.hasPhoto(), repo.bill(h),
                h.proposed(), repo.scheduled(id), h.expiresAt());
    }

    @Transactional(readOnly = true)
    Bill preview(UUID id, Pricing form) {
        if (repo.header(id, false).summary().stage() != Stage.REQUESTED) throw QuoteProblem.conflict("This request has already been priced.");
        if (form == null) throw QuoteProblem.invalid("Enter pricing details.");
        QuoteRules.window(form.proposed(), clock);
        return QuoteRules.price(form, repo.requested(id), repo.catalog());
    }

    @Transactional
    Detail publish(UUID id, Pricing form) {
        var h = repo.header(id, true);
        if (h.summary().stage() != Stage.REQUESTED) throw QuoteProblem.conflict("The quote was already issued. Reopen it to share the saved price.");
        if (form == null) throw QuoteProblem.invalid("Enter pricing details.");
        Window slot = QuoteRules.window(form.proposed(), clock);
        Bill bill = QuoteRules.price(form, repo.requested(id), repo.catalog());
        repo.publish(id, bill, slot, clock.instant().plus(Duration.ofDays(7)));
        return detail(id);
    }

    PrivateLink link(UUID id) {
        var h = repo.header(id, false);
        checkActive(h);
        return new PrivateLink(links.issue(id));
    }

    private void checkActive(QuoteRepository.Header h) {
        if (h.expiresAt() == null || !clock.instant().isBefore(h.expiresAt())) throw QuoteProblem.unavailable();
    }

    @Transactional(readOnly = true)
    CustomerQuote customer(String token) {
        var h = repo.header(links.verify(token), false);
        checkActive(h);
        return customerView(h);
    }

    private CustomerQuote customerView(QuoteRepository.Header h) {
        return new CustomerQuote(h.summary().reference(), h.summary().stage(), repo.bill(h),
                h.proposed(), repo.scheduled(h.summary().id()), h.expiresAt());
    }

    @Transactional
    CustomerQuote accept(String token) {
        UUID id = links.verify(token);
        var h = repo.header(id, true);
        checkActive(h);
        if (h.summary().stage() == Stage.QUOTED) {
            if (!h.proposed().day().atTime(h.proposed().start()).atZone(clock.getZone()).toInstant().isAfter(clock.instant())) {
                throw QuoteProblem.conflict("This delivery proposal has passed. Please request a fresh quote.");
            }
            repo.accept(id, clock.instant());
            h = repo.header(id, false);
        }
        return customerView(h);
    }

    @Transactional
    Detail schedule(UUID id, Window slot) {
        Stage stage = repo.header(id, true).summary().stage();
        Window existing = repo.scheduled(id);
        if (existing != null && existing.equals(slot)) return detail(id);
        if (stage != Stage.ACCEPTED) throw QuoteProblem.conflict("Only an accepted, unscheduled quote can be booked.");
        repo.book(id, QuoteRules.window(slot, clock));
        return detail(id);
    }

    @Transactional
    Detail advance(UUID id, Stage next) {
        Stage current = repo.header(id, true).summary().stage();
        if (next != Stage.LOADING && next != Stage.ON_THE_WAY && next != Stage.DELIVERED) {
            throw QuoteProblem.invalid("Choose a delivery status.");
        }
        if (current != next) {
            if (!current.canAdvanceTo(next)) throw QuoteProblem.conflict("Refresh the delivery and use its next available status.");
            repo.setStage(id, next);
        }
        return detail(id);
    }
}
