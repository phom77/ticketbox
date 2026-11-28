package org.ticketbox.catalog.concert.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.util.unit.DataSize;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.catalog.classification.application.ClassificationQuery;
import org.ticketbox.catalog.classification.infrastructure.JdbcClassificationStore;
import org.ticketbox.catalog.concert.application.PosterImageService;
import org.ticketbox.catalog.concert.web.PosterImageController;
import org.ticketbox.catalog.config.PosterProperties;
import org.ticketbox.catalog.content.domain.ConcertText;
import org.ticketbox.catalog.performance.application.EventContentService;
import org.ticketbox.catalog.performance.application.EventContentService.Input;
import org.ticketbox.catalog.performance.application.PerformanceCatalog;
import org.ticketbox.catalog.performance.infrastructure.JdbcEventContentStore;
import org.ticketbox.catalog.performance.infrastructure.JdbcPerformanceStore;
import org.ticketbox.catalog.support.TestUpload;
import org.ticketbox.catalog.web.GlobalExceptionHandler;

/** A poster goes through upload, public GET and replacement against a real database. */
@Testcontainers
class PosterHttpIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    private static TransactionTemplate transaction;
    private static EventContentService content;
    private static MockMvc buyer;

    @BeforeAll
    static void setUp() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).load().migrate();
        var jdbc = new JdbcTemplate(source);
        transaction = new TransactionTemplate(new DataSourceTransactionManager(source));
        var json = new ObjectMapper().findAndRegisterModules().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        var images = new JdbcPosterImageStore(jdbc);
        var storage = new RoutingPosterStorage(
                mock(CloudinaryPosterStorage.class),
                new DatabasePosterStorage(images, new PosterProperties(DataSize.ofMegabytes(5))));
        var store = new JdbcPerformanceStore(jdbc, json);
        var classifications = new ClassificationQuery(new JdbcClassificationStore(jdbc));
        content = new EventContentService(
                store,
                new JdbcEventContentStore(jdbc, json),
                storage,
                new PerformanceCatalog(store, classifications, "*"),
                classifications);
        buyer = MockMvcBuilders.standaloneSetup(new PosterImageController(new PosterImageService(images)))
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    private static byte[] png(int tag) {
        return new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, (byte) tag};
    }

    private static <T> T tx(Supplier<T> action) {
        return transaction.execute(status -> action.get());
    }

    @Test
    void uploadedPosterIsServedPubliclyAndReplacingItRemovesTheOldImage() throws Exception {
        UUID owner = UUID.randomUUID();
        var created = tx(() -> content.create(owner, new Input("Poster show", null, null, "concerts", "vpop",
                List.of(), Map.of("en", new ConcertText("Poster show", null)), null, null, null)));

        var first = tx(() -> content.replacePoster(owner, created.id(), created.contentVersion(), null,
                new TestUpload("file", "poster.png", "image/png", png(1)))).event();
        String firstUrl = first.posterUrl();
        assertThat(firstUrl).startsWith("/api/v2/events/posters/");

        buyer.perform(get(firstUrl))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/png"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("immutable")))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("max-age=31536000")))
                .andExpect(content().bytes(png(1)));

        var second = tx(() -> content.replacePoster(owner, created.id(), first.contentVersion(), null,
                new TestUpload("file", "poster.png", "image/png", png(2)))).event();
        assertThat(second.posterUrl()).isNotEqualTo(firstUrl);

        buyer.perform(get(firstUrl)).andExpect(status().isNotFound());
        buyer.perform(get(second.posterUrl())).andExpect(status().isOk()).andExpect(content().bytes(png(2)));
    }
}
