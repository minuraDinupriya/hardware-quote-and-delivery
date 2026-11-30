package lk.wasantha.hardware.quote;

import java.util.UUID;
import org.springframework.test.context.DynamicPropertyRegistry;

final class TestSettings {
    static final String PASSWORD = UUID.randomUUID().toString();
    private static final String LINK_SECRET = UUID.randomUUID().toString();
    private static final String MEMORY = "jdbc:h2:mem:" + UUID.randomUUID() + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1";

    private TestSettings() {}

    static void configure(DynamicPropertyRegistry props) {
        props.add("spring.datasource.url", () -> System.getenv().getOrDefault("TEST_DATABASE_URL", MEMORY));
        props.add("spring.datasource.username", () -> System.getenv().getOrDefault("TEST_DB_USER", "sa"));
        props.add("spring.datasource.password", () -> System.getenv().getOrDefault("TEST_DB_PASSWORD", ""));
        props.add("shop.staff-password", () -> PASSWORD);
        props.add("shop.link-secret", () -> LINK_SECRET);
        props.add("server.servlet.session.cookie.secure", () -> false);
    }
}
