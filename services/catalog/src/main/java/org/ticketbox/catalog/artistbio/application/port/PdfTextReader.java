package org.ticketbox.catalog.artistbio.application.port;

public interface PdfTextReader {
    ExtractedPdf extract(byte[] pdf);
}
