package org.ticketbox.catalog.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.unit.DataSize;

/** Limits that apply to every poster upload, whichever storage keeps the image. */
@ConfigurationProperties(prefix = "ticketbox.poster")
public record PosterProperties(@DefaultValue("5MB") DataSize maxFileSize) {}
