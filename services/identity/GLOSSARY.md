# Identity

## Language

**Account**

A person's identity, profile and assigned role in TicketBox.

**Audience**

An account allowed to join a sale and buy tickets.

**Organizer**

A member authorized to manage concerts owned by its organization.

**Organization**

A group approved by TicketBox to operate concerts. Membership connects an account to one organization. Grants on that membership authorize member management, event management or finance.

**Staff**

An account allowed to perform admission operations.

**Organization profile**

The contacts, logo, statement details and reporting timezone an organization keeps beside its approved display name. Identity owns it and other services read it only through `identity.organization-profile.v1`.

**Support access**

Access a platform admin has to an approved organization they are not a member of: every grant, marked `support: true` in `identity.organization-access.v1`. Admins count as manager under it, and manager-only actions they take are audited with a `SUPPORT_` prefix. Member grants take precedence for an admin who is a member.

**Support session**

A record of an admin acting under support access in one organization: start and last activity. Activity extends it while it is less than 30 minutes idle, writing at most every 5 minutes. A new session starts after 30 minutes without activity. Organizers are not notified.

**Statement details**

The legal name, tax code and billing address printed on settlement statements. Members with `MEMBERS` or `FINANCE` edit them.

**Reporting timezone**

The IANA timezone in which an organization's sales reports group days. It defaults to `Asia/Ho_Chi_Minh`.
