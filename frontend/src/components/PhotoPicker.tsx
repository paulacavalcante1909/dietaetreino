import { Camera, FileText, Images } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'

const isAndroid = /android/i.test(navigator.userAgent)
let show: ((input: HTMLInputElement) => void) | null = null

/**
 * Abre a escolha de foto. O iPhone já oferece câmera ou galeria; o Android recente abre só a galeria,
 * então lá o app pergunta. Câmera de trás por padrão; `data-facing="user"` no campo usa a da frente.
 */
export function openPhotoPicker(input: HTMLInputElement | null) {
  if (!input) return
  if (isAndroid && show) show(input)
  else input.click()
}

/**
 * O mesmo, sem um toque novo (ao abrir a tela): fora do Android só funciona logo depois de um toque
 * da pessoa (o navegador exige). Se não der, fica o botão.
 */
export function openPickerNow(input: HTMLInputElement | null) {
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation
  if (!isAndroid && activation?.isActive === false) return
  try {
    openPhotoPicker(input)
  } catch {
    /* sem permissão para abrir sozinho: a pessoa toca no botão */
  }
}

/** Abre a câmera direto: o campo vira "só câmera" durante o toque e volta ao que era */
function openCamera(input: HTMLInputElement) {
  const { accept, multiple } = input
  input.accept = 'image/*'
  input.multiple = false
  input.setAttribute('capture', input.dataset.facing ?? 'environment')
  input.click()
  input.removeAttribute('capture')
  input.accept = accept
  input.multiple = multiple
}

/** Monta uma vez, perto da raiz do app. */
export function PhotoPickerHost() {
  const [input, setInput] = useState<HTMLInputElement | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    show = (el) => {
      setInput(el)
      setOpen(true)
    }
    return () => {
      show = null
    }
  }, [])

  const choose = (run: (el: HTMLInputElement) => void) => {
    if (input) run(input)
    setOpen(false)
  }
  const files = input?.accept.includes('pdf')
  const tile = 'flex h-28 flex-col items-center justify-center gap-2 rounded-2xl font-bold active:scale-[0.97]'

  return (
    <Sheet open={open} onClose={() => setOpen(false)} title="Adicionar foto">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => choose(openCamera)} className={`${tile} bg-primary text-white`}>
          <Camera className="size-8" /> Câmera
        </button>
        <button type="button" onClick={() => choose((el) => el.click())} className={`${tile} bg-soft text-link`}>
          {files ? <FileText className="size-8" /> : <Images className="size-8" />} {files ? 'Foto ou PDF' : 'Galeria'}
        </button>
      </div>
    </Sheet>
  )
}
