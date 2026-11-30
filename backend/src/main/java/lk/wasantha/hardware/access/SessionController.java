package lk.wasantha.hardware.access;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SessionController {
    record Session(boolean staff, String csrf) {}

    @GetMapping("/api/session")
    Session session(HttpServletRequest request, CsrfToken token) {
        return new Session(request.isUserInRole("STAFF"), token.getToken());
    }
}
