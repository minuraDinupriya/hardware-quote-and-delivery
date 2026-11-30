package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
class QuoteRepository {
    private final JdbcTemplate db;

    QuoteRepository(JdbcTemplate db) { this.db = db; }

    List<Material> materials() {
        return db.query("SELECT * FROM material ORDER BY sort_order", (rs, row) ->
                new Material(rs.getString("code"), rs.getString("name"), rs.getString("unit"), rs.getInt("quantity_scale")));
    }

    Map<String, Material> catalog() {
        return materials().stream().collect(Collectors.toMap(Material::code, material -> material));
    }

    boolean insertRequest(RequestForm form, String fingerprint, Instant now) {
        return db.update("""
                INSERT INTO quote_request(id, fingerprint, created_at, customer_name, phone, destination, preferred_date, stage)
                VALUES(?, ?, ?, ?, ?, ?, ?, 'REQUESTED') ON CONFLICT DO NOTHING
                """, form.key(), fingerprint, Timestamp.from(now), form.name(), form.phone(), form.destination(),
                form.preferredDate()) == 1;
    }

    Receipt receipt(UUID id, String fingerprint) {
        return db.queryForObject("SELECT reference_number, fingerprint FROM quote_request WHERE id=?",
                (rs, row) -> {
                    if (!fingerprint.equals(rs.getString("fingerprint"))) {
                        throw QuoteProblem.conflict("This request was already submitted with different details.");
                    }
                    return new Receipt(reference(rs));
                }, id);
    }

    void addRequestedItems(UUID id, List<Selection> items, byte[] photo) {
        for (var item : items) {
            db.update("INSERT INTO requested_item(request_id, material_code, quantity) VALUES(?, ?, ?)",
                    id, item.code(), item.quantity());
        }
        if (photo != null) db.update("INSERT INTO list_photo(request_id, jpeg) VALUES(?, ?)", id, photo);
    }

    List<Summary> inbox(boolean answered, int offset) {
        String filter = answered ? "stage <> 'REQUESTED'" : "stage = 'REQUESTED'";
        String order = answered ? "created_at DESC, id" : "created_at, id";
        return db.query("SELECT * FROM quote_request WHERE " + filter + " ORDER BY " + order + " LIMIT 30 OFFSET ?",
                (rs, row) -> summary(rs), offset);
    }

    private static String reference(ResultSet rs) throws SQLException {
        return "WH-" + String.format(java.util.Locale.ROOT, "%05d", rs.getLong("reference_number"));
    }

    private static Summary summary(ResultSet rs) throws SQLException {
        return new Summary(rs.getObject("id", UUID.class), reference(rs), rs.getString("customer_name"),
                rs.getString("destination"), rs.getObject("preferred_date", LocalDate.class),
                rs.getTimestamp("created_at").toInstant(), Stage.valueOf(rs.getString("stage")));
    }

    private static Window window(ResultSet rs, String day, String start, String end) throws SQLException {
        if (rs.getDate(day) == null) return null;
        return new Window(rs.getDate(day).toLocalDate(), rs.getTime(start).toLocalTime(), rs.getTime(end).toLocalTime());
    }

    record Header(Summary summary, String phone, java.math.BigDecimal fee, Window proposed, Instant expiresAt,
                  boolean hasPhoto) {}

    Header header(UUID id, boolean lock) {
        // A quote's row serialises pricing, acceptance and delivery transitions.
        String sql = """
                SELECT q.*, EXISTS (SELECT 1 FROM list_photo p WHERE p.request_id=q.id) AS has_photo
                FROM quote_request q WHERE q.id=?
                """ + (lock ? " FOR UPDATE" : "");
        return db.query(sql, (rs, row) -> {
            Timestamp expiry = rs.getTimestamp("link_expiry");
            return new Header(summary(rs), rs.getString("phone"), rs.getBigDecimal("delivery_fee"),
                    window(rs, "proposed_day", "proposed_start", "proposed_end"),
                    expiry == null ? null : expiry.toInstant(), rs.getBoolean("has_photo"));
        }, id).stream().findFirst().orElseThrow(QuoteProblem::missing);
    }

    List<RequestedLine> requested(UUID id) {
        return db.query("""
                SELECT m.code, m.name, m.unit, i.quantity FROM requested_item i JOIN material m ON m.code=i.material_code
                WHERE i.request_id=? ORDER BY m.sort_order
                """, (rs, row) -> new RequestedLine(rs.getString("code"), rs.getString("name"), rs.getString("unit"),
                rs.getBigDecimal("quantity")), id);
    }

    byte[] photo(UUID id) {
        return db.query("SELECT jpeg FROM list_photo WHERE request_id=?", (rs, row) -> rs.getBytes(1), id)
                .stream().findFirst().orElseThrow(QuoteProblem::missing);
    }

    void publish(UUID id, Bill bill, Window slot, Instant expiry) {
        int position = 0;
        for (var item : bill.items()) {
            db.update("""
                    INSERT INTO quoted_item(request_id, line_number, material_name, unit, quantity, unit_price)
                    VALUES(?, ?, ?, ?, ?, ?)
                    """, id, ++position, item.name(), item.unit(), item.quantity(), item.unitPrice());
        }
        db.update("""
                UPDATE quote_request SET stage='QUOTED', delivery_fee=?, proposed_day=?, proposed_start=?,
                proposed_end=?, link_expiry=? WHERE id=?
                """, bill.deliveryFee(), slot.day(), Time.valueOf(slot.start()), Time.valueOf(slot.end()), Timestamp.from(expiry), id);
    }

    List<PriceLine> lines(UUID id) {
        return db.query("SELECT * FROM quoted_item WHERE request_id=? ORDER BY line_number", (rs, row) ->
                PriceLine.of(rs.getString("material_name"), rs.getString("unit"), rs.getBigDecimal("quantity"),
                        rs.getBigDecimal("unit_price")), id);
    }

    Bill bill(Header header) {
        return header.fee() == null ? null : Bill.of(lines(header.summary().id()), header.fee());
    }

    void accept(UUID id, Instant now) {
        db.update("UPDATE quote_request SET stage='ACCEPTED', accepted_at=? WHERE id=?", Timestamp.from(now), id);
    }

    Window scheduled(UUID id) {
        return db.query("SELECT * FROM delivery WHERE request_id=?",
                (rs, row) -> window(rs, "delivery_day", "starts_at", "ends_at"), id).stream().findFirst().orElse(null);
    }

    void book(UUID id, Window slot) {
        db.queryForObject("SELECT id FROM lorry WHERE id=1 FOR UPDATE", Integer.class);
        int overlaps = db.queryForObject("""
                SELECT count(*) FROM delivery WHERE lorry_id=1 AND delivery_day=? AND starts_at < ? AND ends_at > ?
                """, Integer.class, slot.day(), Time.valueOf(slot.end()), Time.valueOf(slot.start()));
        if (overlaps > 0) throw QuoteProblem.conflict("The lorry is already booked during that window. Choose another time.");
        db.update("INSERT INTO delivery(request_id, lorry_id, delivery_day, starts_at, ends_at) VALUES(?,1,?,?,?)",
                id, slot.day(), Time.valueOf(slot.start()), Time.valueOf(slot.end()));
        setStage(id, Stage.SCHEDULED);
    }

    void setStage(UUID id, Stage stage) {
        db.update("UPDATE quote_request SET stage=? WHERE id=?", stage.name(), id);
    }

    List<DeliveryStop> diary(LocalDate day) {
        var stops = db.query("""
                SELECT q.*, d.delivery_day, d.starts_at, d.ends_at FROM delivery d JOIN quote_request q ON q.id=d.request_id
                WHERE d.delivery_day=? ORDER BY d.starts_at
                """, (rs, row) -> new DeliveryStop(summary(rs), window(rs, "delivery_day", "starts_at", "ends_at"), List.of()), day);
        return stops.stream().map(stop -> new DeliveryStop(stop.request(), stop.slot(), lines(stop.request().id()))).toList();
    }
}
