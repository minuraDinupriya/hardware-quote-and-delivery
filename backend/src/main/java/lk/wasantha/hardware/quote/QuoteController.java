package lk.wasantha.hardware.quote;

import static lk.wasantha.hardware.quote.QuoteData.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
class QuoteController {
    private final QuoteRepository repo;
    private final QuoteService service;

    QuoteController(QuoteRepository repo, QuoteService service) {
        this.repo = repo;
        this.service = service;
    }

    @GetMapping("/materials")
    List<Material> materials() { return repo.materials(); }

    @PostMapping(value = "/requests", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    Receipt submit(@RequestPart("request") RequestForm input,
                   @RequestPart(value = "photo", required = false) MultipartFile photo) {
        return service.submit(input, ListPhoto.read(photo));
    }

    @GetMapping("/staff/requests")
    List<Summary> inbox(@RequestParam(defaultValue = "false") boolean answered,
                        @RequestParam(defaultValue = "0") int offset) {
        if (offset < 0) throw QuoteProblem.invalid("Choose a valid page.");
        return repo.inbox(answered, offset);
    }

    @GetMapping("/staff/requests/{id}")
    Detail detail(@PathVariable UUID id) { return service.detail(id); }

    @GetMapping(value = "/staff/requests/{id}/photo", produces = MediaType.IMAGE_JPEG_VALUE)
    byte[] photo(@PathVariable UUID id) { return repo.photo(id); }

    @PostMapping("/staff/requests/{id}/preview")
    Bill preview(@PathVariable UUID id, @RequestBody Pricing form) { return service.preview(id, form); }

    @PostMapping("/staff/requests/{id}/quote")
    Detail publish(@PathVariable UUID id, @RequestBody Pricing form) { return service.publish(id, form); }

    @GetMapping("/staff/requests/{id}/link")
    PrivateLink link(@PathVariable UUID id) { return service.link(id); }

    @GetMapping("/customer/quote")
    CustomerQuote customer(@RequestHeader(value = "X-Quote-Token", required = false) String token) {
        return service.customer(token);
    }

    @PostMapping("/customer/accept")
    CustomerQuote accept(@RequestHeader(value = "X-Quote-Token", required = false) String token) {
        return service.accept(token);
    }

    @PostMapping("/staff/requests/{id}/schedule")
    Detail schedule(@PathVariable UUID id, @RequestBody Window slot) { return service.schedule(id, slot); }

    @PostMapping("/staff/requests/{id}/progress")
    Detail advance(@PathVariable UUID id, @RequestBody Progress next) { return service.advance(id, next.stage()); }

    @GetMapping("/staff/deliveries")
    List<DeliveryStop> deliveries(@RequestParam LocalDate date) { return repo.diary(date); }
}
