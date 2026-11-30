package lk.wasantha.hardware.quote;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class QuoteLinks {
    private final SecretKeySpec key;

    QuoteLinks(@Value("${shop.link-secret}") String secret) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("Configure a random quote-link key of at least 32 bytes.");
        key = new SecretKeySpec(bytes, "HmacSHA256");
    }

    String issue(UUID id) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            byte[] signature = mac.doFinal(("customer-quote:v1:" + id).getBytes(StandardCharsets.US_ASCII));
            return id + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Cannot sign a quote link.", ex);
        }
    }

    UUID verify(String token) {
        if (token == null || token.length() != 80 || token.charAt(36) != '.') throw QuoteProblem.unavailable();
        UUID id;
        try {
            id = UUID.fromString(token.substring(0, 36));
        } catch (IllegalArgumentException ex) {
            throw QuoteProblem.unavailable();
        }
        if (!MessageDigest.isEqual(issue(id).getBytes(StandardCharsets.US_ASCII),
                token.getBytes(StandardCharsets.US_ASCII))) throw QuoteProblem.unavailable();
        return id;
    }
}
