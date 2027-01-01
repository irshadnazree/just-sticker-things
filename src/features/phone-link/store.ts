import { create } from 'zustand'

import { createLink, parseStored, toStored } from './link.ts'
import type { ReceiverLink } from './link.ts'

const STORAGE_KEY = 'phone-link'

function readStored(): ReceiverLink | null {
  try {
    return parseStored(sessionStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    return null
  }
}

function store(link: ReceiverLink | null) {
  try {
    if (link) {
      sessionStorage.setItem(STORAGE_KEY, toStored(link))
    } else {
      sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    return
  }
}

interface PhoneLinkState {
  /** Lasts until it is turned off or the tab closes. `null` when off. */
  link: ReceiverLink | null
  isConnected: boolean
  isDialogOpen: boolean
  /** Opens the dialog, making a link if there is none. */
  openDialog: () => Promise<void>
  closeDialog: () => void
  turnOff: () => void
  setConnected: (isConnected: boolean) => void
}

export const usePhoneLink = create<PhoneLinkState>()((set, get) => ({
  link: readStored(),
  isConnected: false,
  isDialogOpen: false,

  async openDialog() {
    const created = get().link ?? (await createLink())
    const link = get().link ?? created
    store(link)
    set({ link, isDialogOpen: true })
  },

  closeDialog() {
    set({ isDialogOpen: false })
  },

  turnOff() {
    store(null)
    set({ link: null, isConnected: false, isDialogOpen: false })
  },

  setConnected(isConnected) {
    set({ isConnected })
  },
}))
