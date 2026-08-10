/**
 * Every external service Olive depends on is reached through one of these
 * interfaces. Application code must never import a vendor SDK directly —
 * that is what keeps the project self-hostable against different providers.
 */

export interface EmailMessage {
  to: string
  subject: string
  html: string
  text?: string
}

export interface EmailResult {
  id: string
}

export interface EmailTransport {
  send(message: EmailMessage): Promise<EmailResult>
}

/** Resolved identity, however the user authenticated. */
export interface IdentityClaims {
  subject: string
  email: string
  name?: string
  groups?: string[]
}

export interface IdentityProvider {
  /** Begin authentication; returns the URL to redirect the browser to. */
  authorizeUrl(state: string): Promise<string>
  /** Exchange a provider callback for verified claims. */
  callback(params: Record<string, string>): Promise<IdentityClaims>
}

export interface ObjectStorage {
  presignUpload(
    key: string,
    contentType: string,
  ): Promise<{ url: string; fields: Record<string, string> }>
  presignDownload(key: string, expiresInSeconds: number): Promise<string>
  delete(key: string): Promise<void>
}

export interface VideoHost {
  /** Playback URL for an asset, HLS where the host supports it. */
  playbackUrl(assetKey: string): Promise<string>
}

export interface SearchIndex {
  query(term: string, limit: number): Promise<Array<{ id: string; kind: string; title: string }>>
}
