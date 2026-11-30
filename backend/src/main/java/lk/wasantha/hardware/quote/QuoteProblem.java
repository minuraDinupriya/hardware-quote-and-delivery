package lk.wasantha.hardware.quote;

import org.springframework.http.HttpStatus;

class QuoteProblem extends RuntimeException {
    final HttpStatus status;

    private QuoteProblem(HttpStatus status, String message) {
        super(message);
        this.status = status;
    }

    static QuoteProblem invalid(String message) { return new QuoteProblem(HttpStatus.BAD_REQUEST, message); }
    static QuoteProblem conflict(String message) { return new QuoteProblem(HttpStatus.CONFLICT, message); }
    static QuoteProblem unavailable() { return new QuoteProblem(HttpStatus.NOT_FOUND, "This quote link is invalid or has expired."); }
    static QuoteProblem missing() { return new QuoteProblem(HttpStatus.NOT_FOUND, "Request not found."); }
}
