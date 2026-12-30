export function listenOnly(sdp: string): string {
  return sdp.replace(/^a=sendrecv/gm, 'a=recvonly').replace(/^a=sendonly/gm, 'a=inactive');
}

export function sendsMedia(sdp: string): boolean {
  return /^a=send(?:recv|only)/m.test(sdp);
}
