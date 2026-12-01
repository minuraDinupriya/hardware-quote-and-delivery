package lk.wasantha.hardware.quote;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
abstract class StaffApiTestSupport {
    @DynamicPropertySource
    static void config(DynamicPropertyRegistry props) { TestSettings.configure(props); }

    @Autowired private WebApplicationContext context;
    @Autowired private FilterChainProxy security;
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
}
