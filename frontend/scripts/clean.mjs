// Borra el build anterior de la raíz (assets con hash e index.html) antes de compilar.
import { rmSync } from 'node:fs'
rmSync(new URL('../../assets', import.meta.url), { recursive: true, force: true })
rmSync(new URL('../../index.html', import.meta.url), { force: true })
