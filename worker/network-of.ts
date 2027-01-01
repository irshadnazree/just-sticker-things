const IPV6_GROUPS = 8
const NETWORK_GROUPS = 4

const groupsOf = (part: string) => part.split(':').filter(Boolean)

/** An IPv4 address as it is, or the /64 of an IPv6 address, which one visitor usually has to themselves. */
export function networkOf(address: string): string {
  if (!address.includes(':')) {
    return address
  }
  const [start = '', end = ''] = address.split('::')
  const first = groupsOf(start)
  const last = groupsOf(end)
  const zeros = Array.from({ length: IPV6_GROUPS - first.length - last.length }, () => '0')
  return [...first, ...zeros, ...last].slice(0, NETWORK_GROUPS).join(':')
}
