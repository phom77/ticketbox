const configured = import.meta.env.VITE_SUPPORT_EMAIL?.trim();

/** The TicketBox contact address from the build environment, when it is set and well formed. */
export const supportEmail =
  configured && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(configured) ? configured : undefined;
