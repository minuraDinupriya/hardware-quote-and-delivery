package lk.wasantha.hardware.quote;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.UUID;
import java.util.regex.Pattern;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest(properties = {"spring.flyway.enabled=false", "spring.sql.init.mode=never"})
@ExtendWith(OutputCaptureExtension.class)
class DatabaseFailureReportingTest extends StaffApiTestSupport {
    private static final String PRIVATE_DATABASE = "fictional-private-shop";
    private static final String PRIVATE_TOKEN = "fictional-private-link";
    private static final Pattern REFERENCE = Pattern.compile("error reference ([0-9a-f-]+)\\.");

    @TestConfiguration(proxyBeanMethods = false)
    static class UnavailableDatabase {
        @Bean
        DataSource dataSource() {
            // H2 includes the database name in the driver error when this database is absent.
            return new DriverManagerDataSource("jdbc:h2:mem:" + PRIVATE_DATABASE + ";IFEXISTS=TRUE", "sa", "");
        }
    }

    @Test
    void failedReadsAndTransactionsProduceDistinctReferencesWithoutPrivateDetails(CapturedOutput logs) throws Exception {
        UUID requestId = UUID.randomUUID();
        UUID read = checkIncident(get("/api/materials"), "materials", "CannotGetJdbcConnectionException", logs);
        login();
        UUID transaction = checkIncident(get("/api/staff/requests/" + requestId).session(session),
                "detail", "CannotCreateTransactionException", logs);
        assertThat(read).isNotEqualTo(transaction);
        assertThat(logs.getAll()).doesNotContain(PRIVATE_DATABASE, PRIVATE_TOKEN, requestId.toString());
    }

    private UUID checkIncident(MockHttpServletRequestBuilder request, String operation, String type, CapturedOutput logs)
            throws Exception {
        var result = mvc.perform(request.header("X-Quote-Token", PRIVATE_TOKEN))
                .andExpect(status().isInternalServerError()).andExpect(content().contentType("application/json"))
                .andReturn();
        assertThat(result.getResolvedException()).hasStackTraceContaining(PRIVATE_DATABASE);
        String response = result.getResponse().getContentAsString();
        assertThat(response).doesNotContain(PRIVATE_DATABASE, PRIVATE_TOKEN, type);
        var match = REFERENCE.matcher(json.readTree(response).get("message").asString());
        assertThat(match.find()).isTrue();
        UUID reference = UUID.fromString(match.group(1));
        assertThat(logs.getAll()).contains("Database failure reference=" + reference + " operation=" + operation + " type=" + type);
        return reference;
    }
}
