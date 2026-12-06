import { ACADEMY } from './en/academy'
import { CORE } from './en/core'
import { MEDIA } from './en/media'
import { SHELL } from './en/shell'
import { SYSTEM } from './en/system'
import { VMS } from './en/vms'

/** Dictionnaire anglais : la chaîne française sert de clé (voir i18n.ts). */
export const EN: Record<string, string> = { ...CORE, ...SHELL, ...ACADEMY, ...MEDIA, ...SYSTEM, ...VMS }
