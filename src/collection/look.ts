import { createContext, useContext } from 'react'
import { styled } from './styled'

/** The app's classes (styled.ts), so that what is shared also takes what an app adds to it. */
export const Look = createContext(styled({}))
export const useLook = () => useContext(Look)
