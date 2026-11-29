-- The TicketBox house organization owns events the platform runs itself. Its id is fixed so seeds and
-- tooling can refer to it. The seeded organizer account is its initial manager.
INSERT INTO organizations (id, name, initial_manager_id)
SELECT '00000000-0000-0000-0000-00000000b0c5', 'TicketBox', u.id
FROM users u WHERE u.id = '00000000-0000-0000-0000-000000000001'
ON CONFLICT DO NOTHING;

INSERT INTO organization_profiles (organization_id, legal_name)
SELECT id, 'TicketBox' FROM organizations WHERE id = '00000000-0000-0000-0000-00000000b0c5'
ON CONFLICT DO NOTHING;
