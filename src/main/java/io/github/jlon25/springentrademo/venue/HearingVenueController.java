package io.github.jlon25.springentrademo.venue;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.DeleteMapping;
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
    private final HearingVenueRepository repository;

    public HearingVenueController(HearingVenueRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<HearingVenue> list() {
        return repository.findAll();
    }

    @GetMapping("/{id}")
    public HearingVenue get(@PathVariable UUID id) {
        return repository.findById(id).orElseThrow(HearingVenueController::notFound);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<HearingVenue> create(@Valid @RequestBody CreateRequest request) {
        HearingVenue created = repository.create(request.label());
        return ResponseEntity.created(URI.create("/api/hearing-venues/" + created.id())).body(created);
    }

    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public HearingVenue update(@PathVariable UUID id, @Valid @RequestBody UpdateRequest request) {
        return repository.update(id, request.label(), request.version()).orElseGet(() -> {
            if (repository.findById(id).isEmpty()) throw notFound();
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The hearing venue was modified. Reload it before saving again.");
        });
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id,
            @RequestParam(required = false) Long version) {
        if (version == null || version < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "A non-negative version is required.");
        }
        if (repository.delete(id, version).isEmpty()) {
            if (repository.findById(id).isEmpty()) throw notFound();
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "The hearing venue was modified. Reload it before deleting.");
        }
        return ResponseEntity.noContent().build();
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Hearing venue not found.");
    }

    public record CreateRequest(@NotBlank @Size(max = 120) String label) {
        public CreateRequest {
            label = label == null ? null : label.strip();
        }
    }

    public record UpdateRequest(@NotBlank @Size(max = 120) String label,
            @NotNull @PositiveOrZero Long version) {
        public UpdateRequest {
            label = label == null ? null : label.strip();
        }
    }
}
