package org.ticketbox.catalog.concert.infrastructure;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.catalog.concert.application.port.PosterImageStore;

@Repository
class JdbcPosterImageStore implements PosterImageStore {
    private final JdbcTemplate jdbc;

    JdbcPosterImageStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void save(UUID id, String contentType, byte[] content) {
        jdbc.update("INSERT INTO poster_images(id,content_type,content) VALUES (?,?,?)", id, contentType, content);
    }

    @Override
    public Optional<PosterImage> find(UUID id) {
        return jdbc.query(
                        "SELECT content_type,content FROM poster_images WHERE id=?",
                        (rs, n) -> new PosterImage(rs.getString("content_type"), rs.getBytes("content")),
                        id)
                .stream()
                .findFirst();
    }

    @Override
    public void delete(UUID id) {
        jdbc.update("DELETE FROM poster_images WHERE id=?", id);
    }
}
