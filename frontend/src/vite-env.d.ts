/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Support mailbox for organization name changes (Settings). Absent or invalid hides the link. */
  readonly VITE_SUPPORT_EMAIL?: string;
  /** Help centre address shown on the admin Settings page. Absent or not http(s) shows "Not set". */
  readonly VITE_SUPPORT_URL?: string;
  /** Terms of service address shown on the admin Settings page. */
  readonly VITE_TERMS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
