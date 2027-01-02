import shared from './collection.module.css'

type Classes = Record<string, string>
/**
 * An app's own classes on top of the ones all three share. A name both sheets have gives both classes, the app's last, so an
 * app says only what is different. Asked for by name, since the class a name stands for is only known then.
 */
export const styled = (own: Classes): Classes => new Proxy({}, { get: (_, name) => (typeof name === 'string' ? [shared[name], own[name]].filter(Boolean).join(' ') || undefined : undefined) }) as Classes
