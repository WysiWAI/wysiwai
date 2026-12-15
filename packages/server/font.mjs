// Accept family lists that can be copied literally into CSS or an escaped
// HTML attribute. Escapes, functions and declaration delimiters stay manual.
const identifier=/^(?:--|-?[\p{L}_])[\p{L}\p{M}\p{N}_-]*$/u
const reserved=/^(?:initial|inherit|unset|revert|revert-layer|default)$/i
const generic=/^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-(?:serif|sans-serif|monospace|rounded)|emoji|math|fangsong)$/i
export function fontList(value){
  return value.split(',').every(part=>{
    const name=part.trim()
    if(/^(["'])[\p{L}\p{N}\p{M} _.+-]+\1$/u.test(name))return true
    const words=name.split(/[ \t]+/)
    return words.every(w=>identifier.test(w)&&!reserved.test(w)&&(!generic.test(w)||words.length===1))
  })
}
