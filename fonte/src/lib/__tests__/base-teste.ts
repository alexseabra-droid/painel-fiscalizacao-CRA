import { existsSync } from 'node:fs'
/** Base de teste: /tmp/f14.xlsx, se existir; senão, a base de referência do projeto. */
export const BASE_TESTE = existsSync('/tmp/f14.xlsx') ? '/tmp/f14.xlsx' : 'bases-referencia/Acompanhamento_10.xlsx'
