// STUB. Future: reads the linked Gmail inbox (Gmail API) to fetch verification codes during sign-ups.

export const gmailClient = {
  async getLatestVerificationCode(_fromDomain: string): Promise<string | null> {
    throw new Error('gmailClient.getLatestVerificationCode: not implemented yet')
  }
}
