export function listenOnly(sdp: string): string {
  return sdp.replace(/^a=sendrecv/gm, 'a=recvonly').replace(/^a=sendonly/gm, 'a=inactive');
}
