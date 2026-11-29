package com.ticketbox.notifications.infrastructure.mail;

import com.ticketbox.notifications.application.BusinessSettings;
import com.ticketbox.notifications.application.port.NotificationMail;
import com.ticketbox.notifications.application.port.NotificationRepository;

import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

@Component
public class SmtpNotificationMail implements NotificationMail {
    private final JavaMailSender smtp;
    private final BusinessSettings settings;

    public SmtpNotificationMail(JavaMailSender smtp, BusinessSettings settings) {
        this.smtp = smtp;
        this.settings = settings;
    }

    public void send(NotificationRepository.Delivery delivery, String email, byte[] document)
            throws Exception {
        send(email, delivery.subject(), delivery.body(), document);
    }

    @Override
    public void sendPlain(String email, String subject, String body) throws Exception {
        send(email, subject, body, null);
    }

    private void send(String email, String subject, String body, byte[] document)
            throws Exception {
        var message = smtp.createMimeMessage();
        var mail = new MimeMessageHelper(message, document != null, "UTF-8");
        mail.setFrom(settings.senderAddress(), settings.senderName());
        mail.setTo(email);
        mail.setSubject(subject);
        mail.setText(body, false);
        if (document != null)
            mail.addAttachment(
                    "TicketBox-e-ticket.pdf",
                    new ByteArrayResource(document),
                    "application/pdf");
        smtp.send(message);
    }
}
