import { createContext, useContext } from 'react'

/** The signed-in person: { username, role, name, guest } and a way to sign out. */
export const Session = createContext(null)
export const useSession = () => useContext(Session)
