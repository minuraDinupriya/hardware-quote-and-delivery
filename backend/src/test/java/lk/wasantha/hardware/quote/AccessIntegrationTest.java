package lk.wasantha.hardware.quote;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
class AccessIntegrationTest {
    @DynamicPropertySource
    static void config(DynamicPropertyRegistry props) { TestSettings.configure(props); }

    @Autowired WebApplicationContext context;
    @Autowired FilterChainProxy security;
    @Autowired Clock clock;
    final JsonMapper json = new JsonMapper();
    MockMvc mvc;
    MockHttpSession session;

    @BeforeEach
    void browser() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(security).build();
        session = new MockHttpSession();
    }

    String csrf() throws Exception {
        return json.readTree(mvc.perform(get("/api/session").session(session)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("csrf").asString();
    }

    void login() throws Exception {
        mvc.perform(post("/api/staff/login").session(session).header("X-CSRF-TOKEN", csrf())
                .param("username", "owner").param("password", TestSettings.PASSWORD)).andExpect(status().isNoContent());
    }

    @Test
    void anonymousStaffReadsAreBlockedAndLoginAndLogoutRequireCsrf() throws Exception {
        mvc.perform(get("/api/staff/requests")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/staff/requests/" + UUID.randomUUID() + "/photo")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/staff/login").session(session).param("username", "owner").param("password", TestSettings.PASSWORD))
                .andExpect(status().isForbidden());
        login();
        mvc.perform(get("/api/staff/requests").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/staff/logout").session(session).header("X-CSRF-TOKEN", csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/staff/requests")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/customer/quote").header("X-Quote-Token", "invalid")).andExpect(status().isNotFound());
    }

    @Test
    void photoRequestBecomesPrivateCustomerQuoteThenABookedDelivery() throws Exception {
        UUID id = UUID.randomUUID();
        var day = LocalDate.now(clock).plusDays(8);
        String payload = """
                {"key":"%s","name":"Demo Customer","phone":"0770000000","destination":"Demo Lane",
                "preferredDate":"%s","items":[]}
                """.formatted(id, day);
        var request = new MockMultipartFile("request", "", "application/json", payload.getBytes());
        var broken = new MockMultipartFile("photo", "photo.png", "image/png", new byte[]{0, 1, 2});
        mvc.perform(multipart("/api/requests").file(request).file(broken).session(session).header("X-CSRF-TOKEN", csrf()))
                .andExpect(status().isBadRequest());

        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(8, 9, BufferedImage.TYPE_INT_RGB), "png", bytes);
        var photo = new MockMultipartFile("photo", "list.png", "image/png", bytes.toByteArray());
        String response = mvc.perform(multipart("/api/requests").file(request).file(photo).session(session)
                .header("X-CSRF-TOKEN", csrf())).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String reference = json.readTree(response).get("reference").asString();
        login();
        String path = "/api/staff/requests/" + id;
        mvc.perform(get(path + "/photo").session(session)).andExpect(status().isOk()).andExpect(content().contentType("image/jpeg"));
        String slot = "{\"day\":\"" + day + "\",\"start\":\"12:00\",\"end\":\"13:00\"}";
        String pricing = "{\"items\":[{\"code\":\"bricks\",\"quantity\":800,\"unitPrice\":50}],\"deliveryFee\":4000,\"proposed\":" + slot + "}";
        mvc.perform(post(path + "/quote").session(session).header("X-CSRF-TOKEN", csrf()).contentType("application/json")
                .content(pricing)).andExpect(status().isOk());
        String token = json.readTree(mvc.perform(get(path + "/link").session(session)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("token").asString();

        var staff = session;
        session = new MockHttpSession();
        JsonNode quote = json.readTree(mvc.perform(get("/api/customer/quote").session(session).header("X-Quote-Token", token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(quote.get("reference").asString()).isEqualTo(reference);
        assertThat(quote.get("bill").get("total").decimalValue()).isEqualByComparingTo("44000");
        assertThat(quote.has("phone") || quote.has("destination")).isFalse();
        mvc.perform(post("/api/customer/accept").session(session).header("X-CSRF-TOKEN", csrf()).header("X-Quote-Token", token))
                .andExpect(status().isOk());
        session = staff;
        mvc.perform(post(path + "/schedule").session(session).header("X-CSRF-TOKEN", csrf()).contentType("application/json")
                .content(slot)).andExpect(status().isOk());
        mvc.perform(get("/api/staff/deliveries").session(session).param("date", day.toString()))
                .andExpect(status().isOk()).andExpect(content().string(org.hamcrest.Matchers.containsString(reference)));
    }
}
