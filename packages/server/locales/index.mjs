import en from './en.mjs'
import zh from './zh-CN.mjs'
export const msg=key=>(/^zh/i.test(process.env.LC_ALL||process.env.LC_MESSAGES||process.env.LANG||Intl.DateTimeFormat().resolvedOptions().locale)?zh:en)[key]
