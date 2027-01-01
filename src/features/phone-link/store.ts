import { create } from 'zustand'

import { createLink, parseFragment, toFragment } from './link.ts'
import type { PhoneLink } from './link.ts'

const STORAGE_KEY = 'phone-link'

function readStored(): PhoneLink | null {
  try {
    return parseFragment(sessionStorage.getItem(STORAGE_KEY) ?? '')
  } catch {
    return null
  }
}

function store(link: PhoneLink | null) {
  try {
    if (link) {
      sessionStorage.setItem(STORAGE_KEY, toFragment(link))
    } else {
      sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    return
  }
}

interface PhoneLinkState {
  /** Lasts until it is turned off or the tab closes. `null` when off. */
  link: PhoneLink | null
  isConnected: boolean
  isDialogOpen: boolean
  /** Opens the dialog, making a link if there is none. */
  openDialog: () => void
  closeDialog: () => void
  turnOff: () => void
  setConnected: (isConnected: boolean) => void
}

export const usePhoneLink = create<PhoneLinkState>()((set, get) => ({
  link: readStored(),
  isConnected: false,
  isDialogOpen: false,

  openDialog() {
    const link = get().link ?? createLink()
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
