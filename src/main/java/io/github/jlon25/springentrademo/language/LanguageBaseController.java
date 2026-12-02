package io.github.jlon25.springentrademo.language;

import java.net.URI;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import io.github.jlon25.springentrademo.language.LanguageBaseRepository.Item;

@RestController
@Profile("postgres")
@RequestMapping(path = "/api/language-bases", produces = MediaType.APPLICATION_JSON_VALUE)
public class LanguageBaseController {
    private final LanguageBaseRepository repository;
    public LanguageBaseController(LanguageBaseRepository repository) { this.repository = repository; }
    @GetMapping
    public List<Item> list() { return repository.list(); }
    @GetMapping("/{id}")
    public Item get(@PathVariable UUID id) { return repository.get(id); }
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Item> create(@Valid @RequestBody CreateRequest request) {
        Item item = repository.create(request.code(), request.labels().value());
        return ResponseEntity.created(URI.create("/api/language-bases/" + item.id())).body(item);
    }
    @PutMapping(path = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Item update(@PathVariable UUID id, @Valid @RequestBody UpdateRequest request) { return repository.update(id, request.labels().value(), request.version()); }
    public record CreateRequest(@NotBlank @Pattern(regexp = "[A-Z][A-Z0-9_-]{0,63}") String code,
            @NotNull @Valid LanguageController.LabelsRequest labels) {}
    public record UpdateRequest(@NotNull @Valid LanguageController.LabelsRequest labels,
            @NotNull @PositiveOrZero Long version) {}
    @PutMapping(path = "/{id}/status", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Item status(@PathVariable UUID id, @Valid @RequestBody LanguageController.StatusRequest request) {
        return repository.status(id, request.active(), request.version());
    }
}
