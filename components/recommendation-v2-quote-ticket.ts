import {isHandoffTicket} from '@/lib/recommendation-v2-client-contract'
// Only the opaque, short-lived ticket is stored, never an authoritative price, plan or raw part.
const key=(uid:string)=>`computerzone-v2-quote-ticket:${uid}`
export function stashQuoteTicket(uid:string,ticket:string){if(!uid||!isHandoffTicket(ticket))throw Error('invalid ticket');sessionStorage.setItem(key(uid),ticket)}
export function readQuoteTicket(uid:string){const v=sessionStorage.getItem(key(uid));return isHandoffTicket(v)?v:null}
