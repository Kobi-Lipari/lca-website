// domain/wallet/pass.ts
//
// The content of a membership card as a wallet pass (Phase 5, D4): the JSON
// of an Apple Wallet pass and of a Google Wallet generic object. Only the
// content is built here. Signing an Apple pass (a pass-type certificate and
// Apple's intermediate certificate) and saving a Google object (an issuer
// account and its service account) need keys the owner holds; the identifiers
// they name come in as arguments and nothing here reads a secret or calls out.

export interface CardFacts {
  /** The signed membership token the QR carries (the site's card QR, verified at check-in). */
  qrToken: string
  memberName: string
  /** "Active member" or the tier's words. */
  membershipLabel: string
  /** Last day of the membership, as written on the card: "Dec 31, 2027". */
  validThrough: string
  /** Optional, shown only if the member chose to show it. */
  uscfId?: string | null
}

export interface AppleIdentity {
  passTypeIdentifier: string
  teamIdentifier: string
  /** Where the pass's web service lives; omit to ship a pass that never updates. */
  webServiceURL?: string
  authenticationToken?: string
}

const ORGANIZATION = 'Louisiana Chess Association'

export function buildApplePass(facts: CardFacts, serialNumber: string, id: AppleIdentity): Record<string, unknown> {
  const secondary: Array<Record<string, string>> = [{ key: 'valid', label: 'VALID THROUGH', value: facts.validThrough }]
  if (facts.uscfId) secondary.push({ key: 'uscf', label: 'US CHESS ID', value: facts.uscfId })
  const pass: Record<string, unknown> = {
    formatVersion: 1,
    passTypeIdentifier: id.passTypeIdentifier,
    teamIdentifier: id.teamIdentifier,
    serialNumber,
    organizationName: ORGANIZATION,
    description: 'LCA membership card',
    logoText: 'LCA',
    foregroundColor: 'rgb(255, 255, 255)',
    backgroundColor: 'rgb(26, 39, 68)',
    labelColor: 'rgb(200, 169, 74)',
    barcodes: [{ format: 'PKBarcodeFormatQR', message: facts.qrToken, messageEncoding: 'iso-8859-1', altText: facts.memberName }],
    generic: {
      primaryFields: [{ key: 'member', label: 'MEMBER', value: facts.memberName }],
      secondaryFields: secondary,
      auxiliaryFields: [{ key: 'status', label: 'MEMBERSHIP', value: facts.membershipLabel }],
    },
  }
  if (id.webServiceURL && id.authenticationToken) {
    pass.webServiceURL = id.webServiceURL
    pass.authenticationToken = id.authenticationToken
  }
  return pass
}

export interface GoogleIdentity {
  /** The issuer id Google gives the account. */
  issuerId: string
  /** The class's suffix, such as "lca_membership". */
  classSuffix: string
}

export interface GoogleGenericObject {
  id: string
  classId: string
  state: 'ACTIVE'
  cardTitle: { defaultValue: { language: 'en-US'; value: string } }
  header: { defaultValue: { language: 'en-US'; value: string } }
  subheader: { defaultValue: { language: 'en-US'; value: string } }
  hexBackgroundColor: string
  barcode: { type: 'QR_CODE'; value: string; alternateText: string }
  textModulesData: Array<{ id: string; header: string; body: string }>
}

const text = (value: string) => ({ defaultValue: { language: 'en-US' as const, value } })

/** Google's ids are "<issuer>.<suffix>" and may hold only letters, digits, dots, underscores and hyphens. */
export function googleId(issuerId: string, suffix: string): string {
  const clean = suffix.replace(/[^A-Za-z0-9._-]/g, '_')
  return `${issuerId}.${clean}`
}

export function buildGoogleObject(facts: CardFacts, serialNumber: string, id: GoogleIdentity): GoogleGenericObject {
  const modules = [
    { id: 'status', header: 'MEMBERSHIP', body: facts.membershipLabel },
    { id: 'valid', header: 'VALID THROUGH', body: facts.validThrough },
  ]
  if (facts.uscfId) modules.push({ id: 'uscf', header: 'US CHESS ID', body: facts.uscfId })
  return {
    id: googleId(id.issuerId, serialNumber),
    classId: googleId(id.issuerId, id.classSuffix),
    state: 'ACTIVE',
    cardTitle: text(ORGANIZATION),
    header: text(facts.memberName),
    subheader: text(facts.membershipLabel),
    hexBackgroundColor: '#1a2744',
    barcode: { type: 'QR_CODE', value: facts.qrToken, alternateText: facts.memberName },
    textModulesData: modules,
  }
}

/** What the owner must supply before either pass can be signed or saved; shown to the owner, never to a member. */
export const WALLET_OWNER_NEEDS: readonly string[] = [
  'Apple: a Pass Type ID and its certificate, the team identifier, and Apple\'s intermediate certificate (WWDR)',
  'Google: a Wallet issuer account, its issuer id and a service account key allowed to write passes',
  'A secret for the pass web service token, if updates are wanted',
]
