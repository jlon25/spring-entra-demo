package io.github.jlon25.springentrademo.venue;

import java.net.URI;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Profile;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("postgres")
@RequestMapping(path = "/api/hearing-venues", produces = MediaType.APPLICATION_JSON_VALUE)
public class HearingVenueController {
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Europe/Zurich");
    private final HearingVenueRepository repository;
    private final Clock clock;

    public HearingVenueController(HearingVenueRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @GetMapping
    public List<HearingVenue> list(@RequestParam(defaultValue = "true") boolean active,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate onDate) {
        return repository.findByActive(active, dateOrToday(onDate));
    }

    @GetMapping("/{id}")
    public HearingVenue get(@PathVariable UUID id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate onDate) {
        return repository.findById(id, dateOrToday(onDate)).orElseThrow(HearingVenueController::notFound);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<HearingVenue> create(@Valid @RequestBody CreateRequest request) {
        HearingVenue created = repository.create(request.label(), today());
        return ResponseEntity.created(URI.create("/api/hearing-venues/" + created.id())).body(created);
    }

    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public HearingVenue update(@PathVariable UUID id, @Valid @RequestBody UpdateRequest request) {
        LocalDate today = today();
        return repository.update(id, request.label(), request.version(), today)
                .orElseGet(() -> conflictOrNotFound(id, today));
    }

    @PutMapping(path = "/{id}/status", consumes = MediaType.APPLICATION_JSON_VALUE)
    public HearingVenue schedule(@PathVariable UUID id, @Valid @RequestBody StatusRequest request) {
        LocalDate today = today();
        validateDate(request.effectiveDate());
        if (request.effectiveDate().isBefore(today)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The effective date cannot be before today in Europe/Zurich.");
        }
        return repository.schedule(id, request.effectiveDate(), request.active(), request.version(), today)
                .orElseGet(() -> conflictOrNotFound(id, today));
    }

    private HearingVenue conflictOrNotFound(UUID id, LocalDate onDate) {
        if (repository.findById(id, onDate).isEmpty()) throw notFound();
        throw new ResponseStatusException(HttpStatus.CONFLICT,
                "The hearing venue was modified. Reload it before confirming again.");
    }

    private LocalDate today() {
        return LocalDate.now(clock.withZone(BUSINESS_ZONE));
    }

    private LocalDate dateOrToday(LocalDate date) {
        return date == null ? today() : validateDate(date);
    }

    private static LocalDate validateDate(LocalDate date) {
        if (date.getYear() < 1 || date.getYear() > 9999) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Use an ISO date between years 0001 and 9999.");
        }
        return date;
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Hearing venue not found.");
    }

    public record CreateRequest(@NotBlank @Size(max = 120) String label) {
        public CreateRequest { label = label == null ? null : label.strip(); }
    }

    public record UpdateRequest(@NotBlank @Size(max = 120) String label,
            @NotNull @PositiveOrZero Long version) {
        public UpdateRequest { label = label == null ? null : label.strip(); }
    }

    public record StatusRequest(@NotNull Boolean active, @NotNull LocalDate effectiveDate,
            @NotNull @PositiveOrZero Long version) {
    }
}
