-- Built-in poster storage used when Cloudinary is not configured.
CREATE TABLE poster_images (
    id UUID PRIMARY KEY,
    content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    content BYTEA NOT NULL CHECK (octet_length(content) >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
