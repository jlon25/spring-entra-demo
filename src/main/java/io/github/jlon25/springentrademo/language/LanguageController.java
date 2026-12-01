package io.github.jlon25.springentrademo.language;

import java.net.URI;
import java.util.List;
import java.util.UUID;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Profile("postgres")
@RequestMapping(path = "/api/languages", produces = MediaType.APPLICATION_JSON_VALUE)
public class LanguageController {
    private final LanguageRepository repository;

    public LanguageController(LanguageRepository repository) {
        this.repository = repository;
    }

    @GetMapping
    public List<Language> list() {
        return repository.findAll();
    }

    @GetMapping("/{id}")
    public Language get(@PathVariable UUID id) {
        return repository.findById(id).orElseThrow(LanguageController::notFound);
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Language> create(@Valid @RequestBody CreateRequest request) {
        Language created = repository.create(request.code(), request.languageTag(), request.labels().value());
        return ResponseEntity.created(URI.create("/api/languages/" + created.id())).body(created);
    }

    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Language update(@PathVariable UUID id, @Valid @RequestBody UpdateRequest request) {
        return repository.update(id, request.languageTag(), request.labels().value(), request.version())
                .orElseGet(() -> {
                    if (repository.findById(id).isEmpty()) throw notFound();
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "The language was modified. Reload it before saving again.");
                });
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Language not found.");
    }

    public record LabelsRequest(@NotBlank @Size(max = 160) String de,
            @NotBlank @Size(max = 160) String fr, @NotBlank @Size(max = 160) String it) {
        public LabelsRequest {
            de = de == null ? null : de.strip();
            fr = fr == null ? null : fr.strip();
            it = it == null ? null : it.strip();
        }

        Language.Labels value() {
            return new Language.Labels(de, fr, it);
        }
    }

    public record CreateRequest(@NotBlank @Pattern(regexp = "[A-Z][A-Z0-9_-]{0,31}") String code,
            @Pattern(regexp = "[a-z]{2,3}") String languageTag,
            @NotNull @Valid LabelsRequest labels) {
    }

    public record UpdateRequest(@Pattern(regexp = "[a-z]{2,3}") String languageTag,
            @NotNull @Valid LabelsRequest labels, @NotNull @PositiveOrZero Long version) {
    }
}
