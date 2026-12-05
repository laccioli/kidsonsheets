/** Endereços de desenvolvimento e de rede local, onde http é o normal. */
function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '[::1]' ||
    !hostname.includes('.') ||
    hostname.endsWith('.local') ||
    /^127\./.test(hostname) ||
    /^10\./.test(hostname) ||
    /^192\.168\./.test(hostname) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  )
}

/**
 * Site publicado aberto por http: troca para https antes de desenhar qualquer tela, para ninguém
 * digitar senha sem criptografia. Devolve true quando está redirecionando (a aplicação não deve montar).
 * É feito na tela, e não no servidor, porque não se sabe como o proxy da hospedagem repassa o protocolo:
 * um redirecionamento no servidor com essa informação errada deixaria o site em laço.
 */
export function upgradeToHttps(): boolean {
  const { protocol, hostname, host, pathname, search, hash } = window.location
  if (protocol !== 'http:' || isLocalHost(hostname)) return false
  window.location.replace(`https://${host}${pathname}${search}${hash}`)
  return true
}
