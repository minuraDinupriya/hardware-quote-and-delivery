package lk.wasantha.hardware.quote;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice
class ApiErrors {
    record Message(String message) {}

    @ExceptionHandler(QuoteProblem.class)
    ResponseEntity<Message> problem(QuoteProblem ex) {
        return ResponseEntity.status(ex.status).body(new Message(ex.getMessage()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<Message> oversized() {
        return ResponseEntity.status(413).body(new Message("Choose a photo smaller than 4 MB."));
    }
}
