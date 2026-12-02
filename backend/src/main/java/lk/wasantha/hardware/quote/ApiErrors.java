package lk.wasantha.hardware.quote;

import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.TransactionException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice
class ApiErrors {
    private static final Logger log = LoggerFactory.getLogger(ApiErrors.class);

    record Message(String message) {}

    @ExceptionHandler(QuoteProblem.class)
    ResponseEntity<Message> problem(QuoteProblem ex) {
        return ResponseEntity.status(ex.status).body(new Message(ex.getMessage()));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<Message> oversized() {
        return ResponseEntity.status(413).body(new Message("Choose a photo smaller than 4 MB."));
    }

    @ExceptionHandler({DataAccessException.class, TransactionException.class})
    ResponseEntity<Message> databaseFailure(RuntimeException failure, HandlerMethod handler) {
        UUID reference = UUID.randomUUID();
        // Driver messages can contain SQL parameters or the contents of a rejected row.
        log.error("Database failure reference={} operation={} type={}",
                reference, handler.getMethod().getName(), failure.getClass().getSimpleName());
        return ResponseEntity.internalServerError().contentType(MediaType.APPLICATION_JSON)
                .body(new Message("The shop could not complete this request. If you contact the shop, give error reference " + reference + "."));
    }
}
