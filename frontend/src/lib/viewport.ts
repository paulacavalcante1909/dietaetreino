import { useEffect, useState } from 'react'

/**
 * Quanto da parte de baixo da tela está coberta (teclado do celular, barra do Safari).
 * Barras fixas no rodapé usam isso para subir junto e nunca ficar escondidas.
 */
export function useBottomInset() {
  const [inset, setInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setInset(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)))
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return inset
}

/**
 * A parte da tela que a pessoa vê de verdade. No iPhone, abrir o teclado encolhe essa área e ainda pode
 * deslocá-la (top > 0) sem mexer na página: o que é "fixed" no topo ou no fim da tela sai de vista.
 * O que tem campo de digitar (busca, folhas, perguntas) se posiciona por aqui.
 */
export function useVisibleArea() {
  const read = () => {
    const vv = window.visualViewport
    return vv ? { top: Math.max(0, Math.round(vv.offsetTop)), height: Math.round(vv.height), keyboard: window.innerHeight - vv.height > 120 } : { top: 0, height: window.innerHeight, keyboard: false }
  }
  const [area, setArea] = useState(read)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => setArea((old) => {
      const a = read()
      return a.top === old.top && a.height === old.height && a.keyboard === old.keyboard ? old : a
    })
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])
  return area
}
