import type { PhoneLink } from './phone-link.ts'

declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: { PhoneLink: typeof PhoneLink }
      durableNamespaces: 'PhoneLink'
    }
  }
}
