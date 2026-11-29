package org.ticketbox.ticketing.web.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.method.HandlerMethod;

import java.util.UUID;

class OrganizationAccessSupportFieldTest {
    @OrganizerPermission(OrganizerPermission.Grant.EVENTS)
    public void handler() {}

    @Test
    void acceptsTheOptionalSupportFieldOfTheAccessResponse() throws Exception {
        UUID account = UUID.randomUUID();
        UUID organization = UUID.randomUUID();
        var builder = RestClient.builder();
        var identity = MockRestServiceServer.bindTo(builder).build();
        identity.expect(requestTo("http://identity/internal/split/v1/organization-access/" + organization))
                .andRespond(withSuccess("{\"accountId\":\"" + account + "\",\"organizationId\":\"" + organization
                        + "\",\"grants\":[\"MEMBERS\",\"EVENTS\",\"FINANCE\",\"ADMISSION\"],\"support\":true}",
                        MediaType.APPLICATION_JSON));
        var request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer fixture");
        request.addHeader("X-Organization-Id", organization.toString());
        request.setUserPrincipal(account::toString);

        boolean allowed = new OrganizationAccess(builder.build(), "http://identity").preHandle(request,
                new MockHttpServletResponse(), new HandlerMethod(this, getClass().getMethod("handler")));

        assertThat(allowed).isTrue();
        assertThat(request.getAttribute(OrganizationAccess.ORGANIZATION)).isEqualTo(organization);
        identity.verify();
    }
}
