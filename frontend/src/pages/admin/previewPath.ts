/** Where the destination of "Preview" is: the organizer's buyer preview in support mode when known. */
export function previewPath(eventId: string, organizationId: string | null) {
  const id = encodeURIComponent(eventId);
  return organizationId
    ? `/organizer/events/${id}/preview?${new URLSearchParams({ organization: organizationId })}`
    : `/admin/events/${id}`;
}
